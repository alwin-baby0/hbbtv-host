// Channels and their programmes for the EPG grid: what is loaded, what to fetch next, and when data
// is stale. Plain JS, no Lightning. It never draws; the grid asks it for data (`ensureRows`, getters)
// and is told what changed (`onChange`).
//
// The API is passed in, so the app's request pipeline (and tests' fakes) can be used:
//   api.fetchChannels(params)    params as the `channels` endpoint takes them
//                                ({ tags, exclude, channel_id, page, limit }); resolves to the answer's data
//   api.fetchProgrammes(channelId)  the `getEPG` answer's data for one channel
//
// One store lives for the whole app session, so programmes are fetched once per channel and reused by
// every channel list (All, genres, a channel opened from Home) and by later visits to the page, until
// they are stale.

import { indexAt, liveProgramme, parseChannels, parseProgrammes } from './programmes.js';

const DEFAULTS = {
  /** Channels whose programmes are requested together, ahead of the window */
  blockSize: 10,
  /** How close (in rows) the window may come to the last requested row before the next block */
  lookAheadRows: 10,
  /** Programme requests running at the same time */
  maxConcurrent: 4,
  /** Channels per page of a list */
  pageSize: 20,
  /**
   * Every this often (counted from the store's start) all programmes go stale together; each row is
   * fetched again when it is next in the window
   */
  refreshEveryMs: 2 * 60 * 60 * 1000,
  /** A failed request is tried again after this, when its row is in the window */
  retryAfterMs: 30 * 1000,
};

const defaultSchedule = (fn) =>
  typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : setTimeout(fn, 16);

/** Id of the list for a way of opening the page */
export const listIdFor = ({ genre, channelId } = {}) =>
  channelId ? `channel:${channelId}` : genre ? `genre:${genre}` : 'all';

export default class EpgStore {
  /**
   * @param {object} options
   * @param {{ fetchChannels: Function, fetchProgrammes: Function }} options.api
   * @param {(fn: Function) => void} [options.schedule] runs fn on the next frame (requestAnimationFrame)
   * @param {() => number} [options.now] current time in ms
   */
  constructor({ api, schedule = defaultSchedule, now = () => Date.now(), ...settings }) {
    this.api = api;
    this.schedule = schedule;
    this.now = now;
    this.settings = { ...DEFAULTS, ...settings };

    this._channels = new Map(); // id -> { id, title, icon, url }
    this._programmes = new Map(); // id -> { items, status, fetchedAt, lastEnd, failedAt }
    this._lists = new Map(); // listId -> list
    this._currentListId = null;
    this._window = null; // last { firstRow, lastRow } asked by ensureRows

    this._queue = []; // channel ids waiting for a programme request, in priority order
    this._active = 0; // programme requests running
    this._answers = []; // { id, data } received, parsed one per frame
    this._frameScheduled = false;
    this._changed = { programmes: new Set(), lists: new Set() };
    this._listeners = new Set();

    this._timeRange = { start: Infinity, end: -Infinity };
    this._startedAt = this.now();
  }

  // ---------------------------------------------------------------- lists

  /**
   * Opens a channel list and fetches its first channels (again on every call: the list is current,
   * the programmes come from the cache). Resolves to the list id once its first channels are in.
   * @param {{ genre?: string, channelId?: string|number }} [options] nothing: all channels
   */
  async openList(options = {}) {
    const { genre, channelId } = options;
    const listId = listIdFor(options);
    const list = {
      id: listId,
      genre,
      channelId,
      ids: [],
      page: 1,
      hasMore: false,
      loading: true,
      failedAt: null,
      requestedUpTo: 0,
    };
    this._lists.set(listId, list);
    this._currentListId = listId;
    this._window = null;

    try {
      if (channelId) {
        // That channel first, then all the others page by page (`exclude` with paging: the API
        // answers one page at a time, so a single request would leave out the rest)
        const [chosen, others] = await Promise.all([
          this.api.fetchChannels({ channel_id: channelId }),
          this.api.fetchChannels(this._pageParams(list)),
        ]);
        const first = parseChannels(chosen).channels;
        const rest = parseChannels(others);
        this._addChannels(list, [...first, ...rest.channels]);
        list.hasMore = rest.hasMore;
        list.page = 2;
      } else {
        const answer = parseChannels(await this.api.fetchChannels(this._pageParams(list)));
        this._addChannels(list, answer.channels);
        list.hasMore = answer.hasMore;
        list.page = 2;
      }
    } catch (error) {
      list.failedAt = this.now();
      throw error;
    } finally {
      list.loading = false;
    }

    this._markListChanged(list);
    return listId;
  }

  get currentListId() {
    return this._currentListId;
  }

  /** The channels of a list (the current one by default), in order */
  channels(listId = this._currentListId) {
    const list = this._lists.get(listId);
    return list ? list.ids.map((id) => this._channels.get(id)) : [];
  }

  channel(channelId) {
    return this._channels.get(channelId) || null;
  }

  /** True while more channels of the list may be loaded */
  hasMoreChannels(listId = this._currentListId) {
    return !!this._lists.get(listId)?.hasMore;
  }

  _pageParams(list) {
    return {
      ...(list.genre && { tags: list.genre }),
      ...(list.channelId && { exclude: list.channelId }),
      page: list.page,
      limit: this.settings.pageSize,
    };
  }

  _addChannels(list, channels) {
    for (const channel of channels) {
      if (channel.id == null || list.ids.includes(channel.id)) continue;
      this._channels.set(channel.id, channel);
      list.ids.push(channel.id);
    }
  }

  async _loadNextPage(list) {
    list.loading = true;
    try {
      const answer = parseChannels(await this.api.fetchChannels(this._pageParams(list)));
      if (this._lists.get(list.id) !== list) return; // the list was opened again meanwhile
      // A page starting with a channel already shown: the server repeats itself, stop there
      if (!answer.channels.length || list.ids.includes(answer.channels[0].id)) {
        list.hasMore = false;
      } else {
        this._addChannels(list, answer.channels);
        list.hasMore = answer.hasMore;
        list.page++;
      }
      list.failedAt = null;
      this._markListChanged(list);
    } catch (error) {
      list.failedAt = this.now();
    } finally {
      list.loading = false;
    }
    // New rows may need their programmes: run the last window again
    if (this._window && list.id === this._currentListId) {
      this.ensureRows(this._window.firstRow, this._window.lastRow);
    }
  }

  // ---------------------------------------------------------------- loading programmes

  /**
   * The grid's window is rows firstRow…lastRow of the current list: loads what they need and what is
   * coming (blocks of `blockSize` channels kept `lookAheadRows` ahead, the next page of channels),
   * rows on screen first. Call it whenever the window changes; repeated calls are cheap.
   */
  ensureRows(firstRow, lastRow) {
    const list = this._lists.get(this._currentListId);
    if (!list) return;
    const { blockSize, lookAheadRows } = this.settings;
    const ids = list.ids;
    firstRow = Math.max(0, firstRow);
    lastRow = Math.min(ids.length - 1, lastRow);
    this._window = { firstRow, lastRow };

    // Rows in the window: requested first, in row order
    const urgent = [];
    for (let row = firstRow; row <= lastRow; row++) {
      if (this._needsFetch(ids[row])) urgent.push(ids[row]);
    }

    // Blocks ahead of the window
    const ahead = [];
    while (list.requestedUpTo < ids.length && lastRow + lookAheadRows >= list.requestedUpTo) {
      const end = Math.min(list.requestedUpTo + blockSize, ids.length);
      for (let row = list.requestedUpTo; row < end; row++) {
        if (this._needsFetch(ids[row])) ahead.push(ids[row]);
      }
      list.requestedUpTo = end;
    }

    if (urgent.length || ahead.length) {
      const urgentSet = new Set(urgent);
      const rest = this._queue.filter((id) => !urgentSet.has(id));
      for (const id of ahead) if (!urgentSet.has(id) && !rest.includes(id)) rest.push(id);
      for (const id of [...urgent, ...ahead]) this._entry(id).status = 'queued';
      this._queue = [...urgent, ...rest];
    }

    // The next page of channels, as soon as the window is that close to the end of the list
    if (
      list.hasMore &&
      !list.loading &&
      lastRow + lookAheadRows >= ids.length - 1 &&
      (list.failedAt == null || this.now() - list.failedAt >= this.settings.retryAfterMs)
    ) {
      this._loadNextPage(list);
    }

    this._pump();
  }

  /** Marks every channel's programmes stale now (besides the 2-hour refresh); rows refetch in view */
  markAllStale() {
    for (const entry of this._programmes.values()) {
      if (entry.status === 'loaded') entry.fetchedAt = -Infinity;
    }
    for (const list of this._lists.values()) list.requestedUpTo = 0;
  }

  _entry(id) {
    let entry = this._programmes.get(id);
    if (!entry) {
      entry = { items: null, status: 'idle', fetchedAt: null, lastEnd: null, failedAt: null };
      this._programmes.set(id, entry);
    }
    return entry;
  }

  _needsFetch(id) {
    if (id == null) return false;
    const entry = this._entry(id);
    switch (entry.status) {
      case 'idle':
        return true;
      case 'queued': // already waiting: may be moved forward
        return true;
      case 'loading':
        return false;
      case 'failed':
        return this.now() - entry.failedAt >= this.settings.retryAfterMs;
      case 'loaded':
        return this._isStale(entry);
      default:
        return false;
    }
  }

  // Stale: fetched before the latest refresh mark (every refreshEveryMs from the store's start, so all
  // channels together), or its programmes have run out since they were fetched (if they had already
  // run out when fetched, only the refresh counts, so a channel without data isn't fetched on every call)
  _isStale(entry) {
    const now = this.now();
    const every = this.settings.refreshEveryMs;
    const lastMark = this._startedAt + Math.floor((now - this._startedAt) / every) * every;
    if (entry.fetchedAt < lastMark) return true;
    return entry.lastEnd > entry.fetchedAt && now >= entry.lastEnd;
  }

  _pump() {
    while (this._active < this.settings.maxConcurrent && this._queue.length) {
      const id = this._queue.shift();
      const entry = this._entry(id);
      if (entry.status !== 'queued') continue;
      entry.status = 'loading';
      this._active++;
      Promise.resolve()
        .then(() => this.api.fetchProgrammes(id))
        .then(
          (data) => {
            this._answers.push({ id, data });
            this._requestFrame();
          },
          () => {
            entry.status = 'failed';
            entry.failedAt = this.now();
            this._changed.programmes.add(id);
            this._requestFrame();
          }
        )
        .finally(() => {
          this._active--;
          this._pump();
        });
    }
  }

  // ---------------------------------------------------------------- one answer per frame

  _requestFrame() {
    if (this._frameScheduled) return;
    this._frameScheduled = true;
    this.schedule(() => this._frame());
  }

  // Parses one answer (so a block arriving together doesn't block keys), then tells the listeners
  // what changed since the last frame
  _frame() {
    this._frameScheduled = false;
    const answer = this._answers.shift();
    if (answer) this._applyAnswer(answer);

    const { programmes, lists } = this._changed;
    if (programmes.size || lists.size) {
      const change = { programmes: [...programmes], lists: [...lists] };
      programmes.clear();
      lists.clear();
      for (const listener of this._listeners) listener(change);
    }

    if (this._answers.length) this._requestFrame();
  }

  _applyAnswer({ id, data }) {
    const entry = this._entry(id);
    let items;
    try {
      items = parseProgrammes(data);
    } catch (error) {
      entry.status = 'failed';
      entry.failedAt = this.now();
      this._changed.programmes.add(id);
      return;
    }
    entry.items = items;
    entry.status = 'loaded';
    entry.fetchedAt = this.now();
    entry.failedAt = null;
    entry.lastEnd = items.length ? items[items.length - 1].end : -Infinity;
    if (items.length) {
      // Global, and only ever wider, like today's page
      this._timeRange.start = Math.min(this._timeRange.start, items[0].start);
      this._timeRange.end = Math.max(this._timeRange.end, entry.lastEnd);
    }
    this._changed.programmes.add(id);
  }

  _markListChanged(list) {
    this._changed.lists.add(list.id);
    this._requestFrame();
  }

  // ---------------------------------------------------------------- reading

  /**
   * Called once per frame at most, with { programmes: channelIds, lists: listIds } that changed.
   * @returns {() => void} unsubscribe
   */
  onChange(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  /** A channel's programmes (sorted by start), or null while none are loaded. Stale data stays until replaced. */
  programmes(channelId) {
    return this._programmes.get(channelId)?.items || null;
  }

  /** 'idle' | 'queued' | 'loading' | 'loaded' | 'failed' */
  status(channelId) {
    return this._programmes.get(channelId)?.status || 'idle';
  }

  /** The programme on air on a channel now (from the loaded data, no request), or null */
  liveProgramme(channelId, at = this.now()) {
    const items = this.programmes(channelId);
    return items ? liveProgramme(items, at) : null;
  }

  /** Index of the programme on air at a time, or -1 */
  indexAt(channelId, time) {
    const items = this.programmes(channelId);
    return items ? indexAt(items, time) : -1;
  }

  /** Earliest start and latest end over all loaded programmes ({ start: Infinity, end: -Infinity } before any) */
  timeRange() {
    return { ...this._timeRange };
  }
}
