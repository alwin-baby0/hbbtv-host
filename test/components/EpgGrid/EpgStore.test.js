import EpgStore, { listIdFor } from 'src/components/EpgGrid/EpgStore.js';

const H = 60 * 60 * 1000;
const MIN = 60 * 1000;
const NOW = 100 * H;

// A fake server: channels 1…total (genre "even": the even ones), programmes answered by hand
const makeApi = ({ total = 45 } = {}) => {
  const all = Array.from({ length: total }, (_, i) => ({
    id: i + 1,
    title: `Ch ${i + 1}`,
    images: [{ logo: `logo${i + 1}` }],
    files: [{ url: `stream${i + 1}` }],
  }));
  const calls = { channels: [], programmes: [] };
  const pending = new Map(); // channel id -> [{ resolve, reject }]

  const api = {
    fetchChannels(params) {
      calls.channels.push(params);
      if (params.channel_id) {
        return Promise.resolve({
          entry: all.find((c) => String(c.id) === String(params.channel_id)),
        });
      }
      const list = params.exclude
        ? all.filter((c) => String(c.id) !== String(params.exclude))
        : params.tags === 'even'
        ? all.filter((c) => c.id % 2 === 0)
        : all;
      const start = (params.page - 1) * params.limit;
      const items = list.slice(start, start + params.limit);
      return Promise.resolve({ entry: { items, has_more: start + params.limit < list.length } });
    },
    fetchProgrammes(id) {
      calls.programmes.push(id);
      return new Promise((resolve, reject) => {
        if (!pending.has(id)) pending.set(id, []);
        pending.get(id).push({ resolve, reject });
      });
    },
  };

  // Answers the oldest open request for a channel: programmes [from, to) in 1 h steps (hours)
  const answer = (id, { from = 99, to = 102 } = {}) => {
    const items = [];
    for (let h = from; h < to; h++) {
      items.push({
        id: `${id}-${h}`,
        title: `P${h}`,
        description: '',
        start_timestamp: { ms: h * H },
        end_timestamp: { ms: (h + 1) * H },
      });
    }
    pending
      .get(id)
      .shift()
      .resolve({ entry: { channel_id: id, items } });
  };
  const fail = (id) => pending.get(id).shift().reject(new Error('500'));
  const open = () => [...pending.entries()].filter(([, list]) => list.length).map(([id]) => id);

  return { api, calls, answer, fail, open };
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

let server;
let frames;
let clock;
let store;

const runFrame = () => {
  const due = frames.splice(0);
  due.forEach((fn) => fn());
};
const runFrames = () => {
  while (frames.length) runFrame();
};

beforeEach(() => {
  server = makeApi();
  frames = [];
  clock = NOW;
  store = new EpgStore({
    api: server.api,
    schedule: (fn) => frames.push(fn),
    now: () => clock,
  });
});

describe('openList', () => {
  it('All: first page of 20, more to come', async () => {
    const id = await store.openList();
    expect(id).toBe('all');
    expect(server.calls.channels).toEqual([{ page: 1, limit: 20 }]);
    expect(store.channels().map((c) => c.id)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(store.channels()[0]).toEqual({ id: 1, title: 'Ch 1', icon: 'logo1', url: 'stream1' });
    expect(store.hasMoreChannels()).toBe(true);
  });

  it('a genre: the genre tag on the request', async () => {
    expect(await store.openList({ genre: 'even' })).toBe('genre:even');
    expect(server.calls.channels).toEqual([{ tags: 'even', page: 1, limit: 20 }]);
    expect(store.channels()[0].id).toBe(2);
  });

  it('a channel from Home: that channel first, then the others page by page (exclude)', async () => {
    expect(await store.openList({ channelId: '7' })).toBe('channel:7');
    expect(server.calls.channels).toEqual([
      { channel_id: '7' },
      { exclude: '7', page: 1, limit: 20 },
    ]);
    const ids = store.channels().map((c) => c.id);
    expect(ids[0]).toBe(7);
    expect(ids).toHaveLength(21);
    expect(ids.filter((x) => x === 7)).toHaveLength(1);
    expect(store.hasMoreChannels()).toBe(true);
  });

  it('a channel from Home: the next pages keep the exclude, until all channels are in', async () => {
    await store.openList({ channelId: '7' });
    store.ensureRows(15, 18); // near the end of the 21 channels
    await flush();
    expect(server.calls.channels[2]).toEqual({ exclude: '7', page: 2, limit: 20 });
    store.ensureRows(35, 38);
    await flush();
    expect(server.calls.channels[3]).toEqual({ exclude: '7', page: 3, limit: 20 });
    const ids = store.channels().map((c) => c.id);
    expect(ids).toHaveLength(45);
    expect(new Set(ids).size).toBe(45);
    expect(store.hasMoreChannels()).toBe(false);
  });

  it('tells listeners the list changed', async () => {
    const changes = [];
    store.onChange((change) => changes.push(change));
    await store.openList();
    runFrames();
    expect(changes).toEqual([{ programmes: [], lists: ['all'] }]);
  });

  it('listIdFor names lists by how the page was opened', () => {
    expect(listIdFor()).toBe('all');
    expect(listIdFor({ genre: 'news' })).toBe('genre:news');
    expect(listIdFor({ channelId: 3, genre: 'news' })).toBe('channel:3');
  });
});

describe('ensureRows: order and limits', () => {
  beforeEach(async () => {
    await store.openList();
  });

  it('requests the visible rows first, at most 4 at a time', async () => {
    store.ensureRows(0, 3);
    await flush();
    expect(server.calls.programmes).toEqual([1, 2, 3, 4]);
    expect(store.status(1)).toBe('loading');
    expect(store.status(5)).toBe('queued');
  });

  it('keeps blocks of 10 requested within 10 rows ahead: rows 0-19 for a window of 0-3', async () => {
    store.ensureRows(0, 3);
    for (let i = 0; i < 25; i++) {
      await flush();
      server.open().forEach((id) => server.answer(id));
    }
    expect(server.calls.programmes).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  it('a later window moves its rows to the front of the queue', async () => {
    store.ensureRows(0, 3);
    await flush();
    store.ensureRows(15, 18);
    [1, 2, 3, 4].forEach((id) => server.answer(id));
    await flush();
    expect(server.calls.programmes.slice(4, 8)).toEqual([16, 17, 18, 19]);
  });

  it('never requests a channel twice', async () => {
    store.ensureRows(0, 3);
    store.ensureRows(0, 3);
    store.ensureRows(1, 2);
    await flush();
    server.open().forEach((id) => server.answer(id));
    await flush();
    store.ensureRows(0, 3);
    await flush();
    const counts = {};
    server.calls.programmes.forEach((id) => (counts[id] = (counts[id] || 0) + 1));
    expect(Object.values(counts).every((n) => n === 1)).toBe(true);
  });

  it('loads the next page of channels when the window is within 10 rows of the end, then its blocks', async () => {
    store.ensureRows(8, 11);
    await flush();
    expect(server.calls.channels).toEqual([
      { page: 1, limit: 20 },
      { page: 2, limit: 20 },
    ]);
    expect(store.channels()).toHaveLength(40);
    // With the new page in, rows 20-29 are now within reach and get queued
    expect(store.status(21)).toBe('queued');
    expect(store.status(31)).toBe('idle');
  });

  it('does not load the next page while the window is far from the end', async () => {
    store.ensureRows(0, 3);
    await flush();
    expect(server.calls.channels).toHaveLength(1);
  });
});

describe('answers and frames', () => {
  beforeEach(async () => {
    await store.openList();
    runFrames();
  });

  it('parses one answer per frame and tells listeners per frame', async () => {
    const changes = [];
    store.onChange((change) => changes.push(change));
    store.ensureRows(0, 3);
    await flush();
    [1, 2, 3].forEach((id) => server.answer(id));
    await flush();
    expect(store.programmes(1)).toBe(null);

    runFrame();
    expect(store.programmes(1)).toHaveLength(3);
    expect(store.programmes(2)).toBe(null);
    expect(changes).toEqual([{ programmes: [1], lists: [] }]);

    runFrame();
    runFrame();
    expect(changes.map((c) => c.programmes)).toEqual([[1], [2], [3]]);
    expect(frames).toHaveLength(0);
  });

  it('keeps the time range global and only wider', async () => {
    store.ensureRows(0, 1);
    await flush();
    server.answer(1, { from: 98, to: 101 });
    server.answer(2, { from: 99, to: 105 });
    await flush();
    runFrames();
    expect(store.timeRange()).toEqual({ start: 98 * H, end: 105 * H });
  });

  it('gives the live programme from the cache', async () => {
    store.ensureRows(0, 0);
    await flush();
    server.answer(1);
    await flush();
    runFrames();
    clock = 100.5 * H;
    expect(store.liveProgramme(1).id).toBe('1-100');
    expect(store.indexAt(1, 99.5 * H)).toBe(0);
    expect(store.liveProgramme(2)).toBe(null);
  });
});

describe('cache, staleness and failures', () => {
  // Answers every open request (channel 1 with `range`) until none is left, so slots are free
  const drain = async (range) => {
    for (let open = server.open(); open.length; open = server.open()) {
      open.forEach((id) => server.answer(id, id === 1 ? range : undefined));
      await flush();
    }
    runFrames();
  };
  const loadRow0 = async (range) => {
    store.ensureRows(0, 0);
    await flush();
    await drain(range);
  };

  beforeEach(async () => {
    await store.openList();
  });

  it('reuses programmes across lists and visits', async () => {
    await loadRow0();
    await store.openList({ channelId: 1 });
    store.ensureRows(0, 0);
    await flush();
    expect(server.calls.programmes.filter((id) => id === 1)).toHaveLength(1);
  });

  it('refetches at the 2-hour refresh, keeping the old programmes until the new ones arrive', async () => {
    await loadRow0({ from: 99, to: 110 });
    clock += 119 * MIN;
    store.ensureRows(0, 0);
    await flush();
    expect(server.calls.programmes.filter((id) => id === 1)).toHaveLength(1);

    clock += 2 * MIN;
    store.ensureRows(0, 0);
    await flush();
    expect(server.calls.programmes.filter((id) => id === 1)).toHaveLength(2);
    expect(store.programmes(1)).toHaveLength(11);

    server.answer(1, { from: 101, to: 104 });
    await flush();
    runFrames();
    expect(store.programmes(1)).toHaveLength(3);
  });

  it('the refresh is for all channels together, however recently each was fetched', async () => {
    store.ensureRows(0, 1);
    await flush();
    server.answer(1, { from: 99, to: 110 });
    await flush();
    clock += 90 * MIN; // channel 2 answered 1.5 h after channel 1
    server.answer(2, { from: 99, to: 110 });
    await flush();
    await drain({ from: 99, to: 110 });

    clock += 29 * MIN; // 1 h 59 min after the start
    store.ensureRows(0, 1);
    await flush();
    expect(server.calls.programmes.filter((id) => id === 2)).toHaveLength(1);

    clock += 2 * MIN; // past the 2-hour mark: both again
    store.ensureRows(0, 1);
    await flush();
    expect(server.calls.programmes.filter((id) => id === 1)).toHaveLength(2);
    expect(server.calls.programmes.filter((id) => id === 2)).toHaveLength(2);
  });

  it('refetches once the programmes have run out since they were fetched', async () => {
    await loadRow0({ from: 99, to: 101 }); // ends at 101 h, fetched at 100 h
    clock = 101 * H;
    store.ensureRows(0, 0);
    await flush();
    expect(server.calls.programmes.filter((id) => id === 1)).toHaveLength(2);
  });

  it('does not keep refetching a channel whose programmes had already run out', async () => {
    await loadRow0({ from: 90, to: 95 }); // already over when fetched
    clock += 5 * MIN;
    store.ensureRows(0, 0);
    await flush();
    expect(server.calls.programmes.filter((id) => id === 1)).toHaveLength(1);
  });

  it('retries a failed channel only after 30 s', async () => {
    store.ensureRows(0, 0);
    await flush();
    server.fail(1);
    await flush();
    await drain();
    expect(store.status(1)).toBe('failed');

    clock += 10 * 1000;
    store.ensureRows(0, 0);
    await flush();
    expect(server.calls.programmes.filter((id) => id === 1)).toHaveLength(1);

    clock += 20 * 1000;
    store.ensureRows(0, 0);
    await flush();
    expect(server.calls.programmes.filter((id) => id === 1)).toHaveLength(2);
  });

  it('markAllStale: loaded channels refetch when their rows are in view', async () => {
    await loadRow0();
    store.markAllStale();
    store.ensureRows(0, 0);
    await flush();
    expect(server.calls.programmes.filter((id) => id === 1)).toHaveLength(2);
  });
});
