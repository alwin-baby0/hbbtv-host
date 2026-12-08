// The EPG grid's logic without Lightning: where cards and rows go, which rows and programmes need
// an element (the window), where focus goes on each key and where the grid scrolls to. EpgGrid only
// draws what this says.
//
// Coordinates: x counts from `origin`, a time fixed when the grid is made (not the loaded data's
// start, so new data starting earlier doesn't move any card); y = row × rowHeight. The view shows
// x in [scrollX, scrollX + viewWidth) and y in [scrollY, scrollY + viewHeight).
//
// Data comes through two functions: rowCount() and programmes(row) (sorted array, or null while not
// loaded). Rows without programmes (not loaded, failed, or empty) are skipped by Up / Down.

import { indexAt, nearestIndex, rangeOverlapping } from './programmes.js';

const HOUR = 60 * 60 * 1000;

const DEFAULTS = {
  pxPerHour: 650, // 10.83 px per minute (500 until 7 Dec 2026)
  rowHeight: 105,
  cardGap: 10, // a card is drawn 10 px narrower than its time slot: the same gap as between rows (user)
  viewWidth: 1615,
  viewHeight: 360,
  bufferRows: 2, // rows with an element above and below the visible ones
  bufferMs: HOUR, // time with elements left and right of the visible time
  nowX: 750, // where "now" sits when the grid opens or a wide live programme recentres
  marginLeft: 50, // a programme scrolled in from the left starts this far in
  marginFirst: 10, // … or this far for a row's first programme
  marginRight: 20, // a programme scrolled in from the right ends this far in
  nowMargin: 50, // a wide live programme keeps "now" at least this far from the edges
  topOffset: 50, // a row scrolled in from the top sits this far down (not row 0)
  bottomOffset: 170, // a row scrolled in from the bottom: its bottom this far above the view's
  verticalFocus: 'live', // 'live' | 'time' (spec D2)
  // 'edge': the rows scroll only when focus would leave the view (today's rule); 'fixed': from the 2nd
  // row on, every Up / Down scrolls one row and focus stays on the 2nd row
  verticalScroll: 'edge',
};

export default class GridWindow {
  /**
   * @param {object} options
   * @param {() => number} options.rowCount
   * @param {(row: number) => object[]|null} options.programmes
   * @param {() => number} [options.now]
   * @param {number} [options.origin] time (ms) at x 0; default: the start of the current hour
   */
  constructor({ rowCount, programmes, now = () => Date.now(), origin, ...settings }) {
    this.rowCount = rowCount;
    this.programmesOf = programmes;
    this.now = now;
    this.settings = { ...DEFAULTS, ...settings };
    this.origin = origin ?? Math.floor(now() / HOUR) * HOUR;

    this.scrollX = this.xOf(now()) - this.settings.nowX;
    this.scrollY = 0;
    this.focus = null; // { row, index, id }
    this.anchor = now(); // 'time' mode: the time Up / Down look for
    // 'live' mode: the remembered position Up / Down look for from a programme that isn't live (the
    // middle of the visible part of the card last focused by Left / Right, the mouse or entering)
    this.column = null;
  }

  // ---------------------------------------------------------------- layout

  /** x of a time, in whole pixels (exact comparisons at the view's edges, crisp text) */
  xOf(time) {
    return Math.round(((time - this.origin) / HOUR) * this.settings.pxPerHour);
  }

  timeAt(x) {
    return this.origin + (x / this.settings.pxPerHour) * HOUR;
  }

  rowY(row) {
    return row * this.settings.rowHeight;
  }

  /** A programme's card: x and the drawn width (its time slot minus the gap) */
  card(programme) {
    const x = this.xOf(programme.start);
    const slot = this.xOf(programme.end) - x;
    return { x, w: Math.max(0, slot - this.settings.cardGap), slot };
  }

  /** How many row slots the grid needs: the most rows ever partly visible, plus the buffers */
  get slotCount() {
    const { viewHeight, rowHeight, bufferRows } = this.settings;
    return Math.ceil(viewHeight / rowHeight) + 1 + 2 * bufferRows;
  }

  // ---------------------------------------------------------------- window

  /** Rows at least partly on screen: [first, last] (last < first when there are no rows) */
  visibleRows() {
    const { rowHeight, viewHeight } = this.settings;
    const last = Math.min(
      this.rowCount() - 1,
      Math.floor((this.scrollY + viewHeight - 1) / rowHeight)
    );
    const first = Math.max(0, Math.floor(this.scrollY / rowHeight));
    return [first, last];
  }

  /** Rows that get an element: the visible ones plus bufferRows on each side */
  windowRows() {
    const [first, last] = this.visibleRows();
    const { bufferRows } = this.settings;
    return [Math.max(0, first - bufferRows), Math.min(this.rowCount() - 1, last + bufferRows)];
  }

  /** The time that gets elements: the visible time plus bufferMs on each side */
  windowTime() {
    const { viewWidth, bufferMs } = this.settings;
    return [this.timeAt(this.scrollX) - bufferMs, this.timeAt(this.scrollX + viewWidth) + bufferMs];
  }

  /** A row's programmes in the window time: indexes [first, end), or null while not loaded */
  windowProgrammes(row) {
    const items = this.programmesOf(row);
    if (!items) return null;
    const [from, to] = this.windowTime();
    return rangeOverlapping(items, from, to);
  }

  // ---------------------------------------------------------------- keys

  /**
   * Into the grid (from the categories): the first row with programmes, on its live programme
   * ('time' mode: on air now). Not moved if no row has programmes yet.
   */
  enter() {
    this.anchor = this.now();
    const row = this._rowWithProgrammes(0, 1);
    if (row < 0) return this._result(false);
    const result = this._focusRow(row, this._indexFor(row, { time: this.now() }));
    this._remember(this.focusedProgramme());
    return result;
  }

  /**
   * Back into the grid (from the categories): where focus was, if that programme is still there (no
   * scroll, nothing to draw); otherwise as enter(). Focus is kept while the grid isn't focused.
   */
  resume() {
    if (!this.focus) return this.enter();
    const items = this.programmesOf(this.focus.row);
    if (!items || !items.length) return this.enter();
    const current = items[this.focus.index];
    if (current && current.id === this.focus.id && current.start === this.focus.start) {
      return this._result(true);
    }
    const byId = items.findIndex((p) => p.id === this.focus.id);
    return this._focusRow(this.focus.row, byId >= 0 ? byId : nearestIndex(items, this.focus.start));
  }

  /**
   * The mouse: focus on a programme (a hovered or clicked card) without scrolling, as the carousel's
   * hover. Sets the 'time' anchor like Left / Right.
   */
  pointAt(row, index) {
    const programme = this.programmesOf(row)?.[index];
    if (!programme) return this._result(false);
    const before = this._windowKey();
    this.focus = { row, index, id: programme.id, start: programme.start };
    const now = this.now();
    this.anchor =
      programme.start <= now && now < programme.end
        ? now
        : Math.max(programme.start, this.timeAt(this.scrollX));
    this._remember(programme);
    return this._result(true, before);
  }

  /** The mouse on a row's logo: that row's programme by the verticalFocus mode, without scrolling */
  pointAtRow(row) {
    if (!this.programmesOf(row)?.length) return this._result(false);
    const index = this._indexFor(row, { from: this.focusedProgramme() });
    return this.pointAt(row, index);
  }

  /** True if some row has programmes, so enter() can land */
  hasProgrammes() {
    return this._rowWithProgrammes(0, 1) >= 0;
  }

  right() {
    return this._step(1);
  }

  left() {
    return this._step(-1);
  }

  down() {
    return this._vertical(1);
  }

  /** Up from the first row with programmes: { exit: 'up' } (the page focuses the categories) */
  up() {
    return this._vertical(-1);
  }

  /**
   * After new data for the focused row (refetched programmes): keeps focus on the same programme if
   * it is still there, otherwise on the one on air at the old programme's start.
   */
  refreshFocus() {
    if (!this.focus) return this._result(false);
    const items = this.programmesOf(this.focus.row);
    if (!items || !items.length) return this._result(false);
    const current = items[this.focus.index];
    if (current && current.id === this.focus.id) return this._result(false);
    const byId = items.findIndex((p) => p.id === this.focus.id);
    const index = byId >= 0 ? byId : nearestIndex(items, this.focus.start);
    return this._focusRow(this.focus.row, index);
  }

  /** The focused programme, or null */
  focusedProgramme() {
    if (!this.focus) return null;
    return this.programmesOf(this.focus.row)?.[this.focus.index] || null;
  }

  // ---------------------------------------------------------------- moves

  _step(direction) {
    if (!this.focus) return this._result(false);
    const items = this.programmesOf(this.focus.row);
    const index = this.focus.index + direction;
    if (!items || index < 0 || index >= items.length) return this._result(false);
    const result = this._focusRow(this.focus.row, index);
    // 'time' mode: Left / Right set the time Up / Down look for
    const programme = items[index];
    const now = this.now();
    if (programme.start <= now && now < programme.end) this.anchor = now;
    else this.anchor = Math.max(programme.start, this.timeAt(this.scrollX));
    this._remember(programme);
    return result;
  }

  _vertical(direction) {
    if (!this.focus) return this._result(false);
    const row = this._rowWithProgrammes(this.focus.row + direction, direction);
    if (row < 0)
      return direction < 0 ? { ...this._result(false), exit: 'up' } : this._result(false);
    const from = this.focusedProgramme();
    const index = this._indexFor(row, { from });
    const programme = this.programmesOf(row)[index];
    // Up / Down never scroll sideways, unless the card has no part in view (the row has nothing
    // there): then it is scrolled in as Left / Right would, and its position is remembered
    const scrollIn = !this._inView(programme);
    const result = this._focusRow(row, index, { scrollX: scrollIn });
    if (scrollIn) this._remember(programme);
    // A live programme focused this way also sets the anchor to now
    const now = this.now();
    if (this.settings.verticalFocus === 'live' && programme.start <= now && now < programme.end) {
      this.anchor = now;
    }
    return result;
  }

  // The nearest row from `start` in `direction` that has programmes, or -1
  _rowWithProgrammes(start, direction) {
    const count = this.rowCount();
    for (let row = start; row >= 0 && row < count; row += direction) {
      if (this.programmesOf(row)?.length) return row;
    }
    return -1;
  }

  // Which programme of a row to land on, by the verticalFocus mode
  _indexFor(row, { from, time }) {
    const items = this.programmesOf(row);
    const now = this.now();
    if (this.settings.verticalFocus === 'time') {
      const at = time ?? this.anchor;
      const index = indexAt(items, at);
      return index >= 0 ? index : nearestIndex(items, at);
    }
    // 'live': from a live programme (or into the grid) the programme on air now, or the one nearest
    // to now; from any other programme the one at the remembered position (or nearest to it)
    if (time != null) return nearestIndex(items, time);
    if (!from || (from.start <= now && now < from.end)) return nearestIndex(items, now);
    return nearestIndex(items, this._columnTime());
  }

  // True if some part of the programme's card is in view
  _inView(programme) {
    const { x, w } = this.card(programme);
    return x < this.scrollX + this.settings.viewWidth && x + w > this.scrollX;
  }

  // 'live' mode: remember the position of a newly focused programme for Up / Down (now for a live one)
  _remember(programme) {
    if (!programme) return;
    const now = this.now();
    if (programme.start <= now && now < programme.end) {
      this.column = now;
      return;
    }
    const { x, w } = this.card(programme);
    const left = Math.max(x, this.scrollX);
    const right = Math.min(x + w, this.scrollX + this.settings.viewWidth);
    this.column = this.timeAt((left + right) / 2);
  }

  // The remembered position, kept inside the view (now if none yet)
  _columnTime() {
    const time = this.column ?? this.now();
    const left = this.timeAt(this.scrollX);
    const right = this.timeAt(this.scrollX + this.settings.viewWidth);
    return Math.min(Math.max(time, left), right);
  }

  _focusRow(row, index, { scrollX = true } = {}) {
    const before = this._windowKey();
    const items = this.programmesOf(row);
    const programme = items[index];
    this.focus = { row, index, id: programme.id, start: programme.start };
    if (scrollX) this._scrollToCard(programme, index);
    this._scrollToRow(row);
    return this._result(true, before);
  }

  // Today's horizontal rules (HorizontalContainer._reCalibrateScroll)
  _scrollToCard(programme, index) {
    const { viewWidth, nowMargin, nowX, marginLeft, marginFirst, marginRight } = this.settings;
    const { x, slot } = this.card(programme);
    const now = this.now();

    // A live programme wider than the view: keep "now" in view, recentre it only near an edge
    if (slot > viewWidth && programme.start <= now && now < programme.end) {
      const nowOnScreen = this.xOf(now) - this.scrollX;
      if (nowOnScreen < nowMargin || nowOnScreen > viewWidth - nowMargin) {
        this.scrollX = this.xOf(now) - nowX;
      }
      return;
    }
    if (x < this.scrollX) {
      this.scrollX = x - (index === 0 ? marginFirst : marginLeft);
    } else if (x + slot > this.scrollX + viewWidth) {
      this.scrollX = x + slot - viewWidth + marginRight;
    }
  }

  // 'fixed': the focused row on the 2nd row of the view (the first row: at the top). 'edge': today's
  // vertical rule (VerticalContainer._reCalibrateScroll with the Live page's offset)
  _scrollToRow(row) {
    const { rowHeight, viewHeight, topOffset, bottomOffset, verticalScroll } = this.settings;
    if (verticalScroll === 'fixed') {
      this.scrollY = Math.max(0, this.rowY(row) - this.rowY(1));
      return;
    }
    const top = this.rowY(row);
    if (top < this.scrollY) {
      this.scrollY = Math.max(0, top - (row !== 0 ? topOffset : 0));
    } else if (top + rowHeight > this.scrollY + viewHeight) {
      this.scrollY = top + rowHeight - viewHeight + bottomOffset;
    }
  }

  _windowKey() {
    const [first, last] = this.windowRows();
    return { first, last, scrollX: this.scrollX, scrollY: this.scrollY };
  }

  _result(moved, before = this._windowKey()) {
    const after = this._windowKey();
    return {
      moved,
      focus: this.focus && { ...this.focus },
      scrollX: this.scrollX,
      scrollY: this.scrollY,
      scrolledX: after.scrollX !== before.scrollX,
      scrolledY: after.scrollY !== before.scrollY,
      rowsChanged: after.first !== before.first || after.last !== before.last,
    };
  }
}
