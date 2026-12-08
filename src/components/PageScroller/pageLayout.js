// A page's vertical layout and scroll, without Lightning.
//
// Home and the VOD pages are one stack of "sections": the hero, the category buttons, the rails and
// banners. Every section has a known height, so every position is a simple sum: nothing is measured
// on screen.
//
// Where the page scrolls when a section gets focus:
// - normally, the focused section's top sits at `peek` px from the top of the screen, so the bottom
//   `peek` px of the section above stay visible (a slice of the hero's cards, or of the rail above)
// - if a banner is right below the focused section, the page scrolls a bit further when needed so the
//   whole banner is on screen
// - the last focusable section "settles": if it's already fully on screen the page doesn't move;
//   otherwise it scrolls just enough for its bottom to reach the bottom of the screen. Only once the
//   page can't load more (hasMore): until then the last loaded section scrolls like any other, and
//   the rows that load next fill the space below it
// - the first focusable section sits at the page's top (scroll 0; a page that starts with a spacer,
//   e.g. no hero, keeps its first section below the navbar), unless a banner right below it needs a
//   little more to be shown in full
// - the scroll never goes above the page's top
//
// To save drawing and memory, only sections near focus are drawn: the ones within `drawAround` of the
// focused section, plus any that are still on screen.

const DEFAULTS = {
  viewHeight: 1080, // screen height, px
  peek: 90, // px of the section above the focused one left visible
  gap: 0, // px between two sections
  drawAround: 2, // sections drawn above and below the focused one
  loadAhead: 2, // more sections are asked for when focus is this close to the last one
  hasMore: () => false, // true while more sections can still be loaded below the last one
};

/**
 * @typedef {object} Section
 * @property {number} height px
 * @property {boolean} [focusable] default true (banners: false)
 * @property {string} [kind] 'hero' | 'categories' | 'rail' | 'banner' (only 'banner' changes the rule)
 */

export default class PageLayout {
  /**
   * Creates the layout for a list of sections and focuses the first focusable one.
   * @param {object} options
   * @param {Section[]} [options.sections]
   * @param {number} [options.viewHeight]
   * @param {number} [options.peek]
   * @param {number} [options.gap]
   * @param {number} [options.drawAround]
   * @param {number} [options.loadAhead]
   * @param {() => boolean} [options.hasMore]
   */
  constructor({ sections = [], ...settings } = {}) {
    this.settings = { ...DEFAULTS, ...settings };
    this.sections = []; // the sections, top to bottom
    this.ys = []; // the top of each section, in page pixels
    this.totalHeight = 0; // height of the whole stack
    this.focusIndex = -1; // the focused section (-1: none)
    this.scrollY = 0; // how far the page is scrolled up
    this.setSections(sections);
  }

  // ---------------------------------------------------------------- sections

  /**
   * Replaces all sections, e.g. when Home refreshes its feed. Focus stays on the same position in the
   * list (or the last one, if the new list is shorter); with keepFocus false it starts at the top.
   */
  setSections(sections, { keepFocus = true } = {}) {
    this.sections = sections.slice();
    this._layout();
    const wanted = keepFocus && this.focusIndex >= 0 ? this.focusIndex : 0;
    this.focusIndex = this._focusableNear(Math.min(wanted, this.sections.length - 1));
    return this._apply();
  }

  /**
   * Adds sections at the bottom (load more). The sections above keep their positions and the page
   * doesn't move now: the next key press scrolls by the usual rule (otherwise new rows arriving could
   * shift the page while the user isn't pressing anything).
   */
  append(sections) {
    for (const section of sections) {
      this.ys.push(this.totalHeight + (this.sections.length ? this.settings.gap : 0));
      this.sections.push(section);
      this.totalHeight = this.ys[this.ys.length - 1] + section.height;
    }
    // An empty page that just got its first sections: focus the first one
    if (this.focusIndex < 0) {
      this.focusIndex = this._focusableNear(0);
      return this._apply();
    }
    return this._result(false, this.scrollY, this._drawn());
  }

  // Works out the top of every section: each one starts where the one above ends (plus the gap)
  _layout() {
    const { gap } = this.settings;
    this.ys = [];
    let y = 0;
    this.sections.forEach((section, i) => {
      if (i > 0) y += gap;
      this.ys.push(y);
      y += section.height;
    });
    this.totalHeight = y;
  }

  /** The top of a section, in page pixels */
  yOf(index) {
    return this.ys[index];
  }

  // ---------------------------------------------------------------- focus

  /** Focus the next focusable section below (Down). At the end nothing moves (moved: false). */
  down() {
    return this._moveTo(this._nextFocusable(this.focusIndex, 1));
  }

  /**
   * Focus the next focusable section above (Up). At the top nothing moves (moved: false), so the page
   * can send focus to the navbar.
   */
  up() {
    return this._moveTo(this._nextFocusable(this.focusIndex, -1));
  }

  /**
   * Focus a section by its position: the mouse hovered it, Back to the top, or a saved position.
   * Banners and positions outside the list are ignored. With keepScroll the page stays where it is
   * (the mouse: moving the page would slide another section under the pointer, which would then take
   * focus, and so on); the next key scrolls by the usual rule.
   */
  focus(index, { keepScroll = false } = {}) {
    if (index < 0 || index >= this.sections.length || this.sections[index].focusable === false) {
      return this._result(false, this.scrollY, this._drawn());
    }
    return this._moveTo(index, { keepScroll });
  }

  // Moves focus to a section and scrolls for it (unless keepScroll); nothing happens for -1 or the
  // same section
  _moveTo(index, { keepScroll = false } = {}) {
    if (index < 0 || index === this.focusIndex) return this._result(false, this.scrollY, this._drawn());
    this.focusIndex = index;
    if (keepScroll) return this._result(true, this.scrollY, this._drawn());
    return this._apply();
  }

  // The next section that can take focus, going down (step 1) or up (step -1); -1 if there's none
  _nextFocusable(from, step) {
    for (let i = from + step; i >= 0 && i < this.sections.length; i += step) {
      if (this.sections[i].focusable !== false) return i;
    }
    return -1;
  }

  // The section itself if it can take focus, else the nearest one below it, else the nearest above
  _focusableNear(index) {
    if (index < 0 || !this.sections.length) return -1;
    if (this.sections[index].focusable !== false) return index;
    const below = this._nextFocusable(index, 1);
    return below >= 0 ? below : this._nextFocusable(index, -1);
  }

  // The first section that can take focus (always shown with the page at its top)
  _firstFocusable() {
    return this._nextFocusable(-1, 1);
  }

  /** True if the section is the first one that can take focus (pages show the navbar there) */
  isFirst(index) {
    return index >= 0 && index === this._firstFocusable();
  }

  // The last section that can take focus (the one that "settles" instead of going to the peek line)
  _lastFocusable() {
    return this._nextFocusable(this.sections.length, -1);
  }

  // ---------------------------------------------------------------- scroll

  /**
   * How far the page scrolls when a section is focused (the rules at the top of this file). `from` is
   * the current scroll: the last section only moves the page if it isn't fully on screen already.
   */
  scrollFor(index, from = this.scrollY) {
    if (index < 0) return 0;
    const { peek, viewHeight } = this.settings;
    const top = this.ys[index];

    const first = index === this._firstFocusable();

    // The last section settles: stay if it's fully on screen, else bring its bottom to the screen's
    // bottom (but never past the peek line)
    if (!first && index === this._lastFocusable() && !this.settings.hasMore()) {
      const bottom = top + this.sections[index].height;
      const onScreen = top >= from && bottom <= from + viewHeight;
      if (onScreen) return from;
      return Math.max(0, Math.min(top - peek, bottom - viewHeight));
    }

    // The first section: the page at its top; any other: its top at the peek line
    let scroll = first ? 0 : top - peek;

    // A banner right below is shown in full: scroll further if its bottom would be off screen
    const next = this.sections[index + 1];
    if (next && next.kind === 'banner') {
      scroll = Math.max(scroll, this.ys[index + 1] + next.height - viewHeight);
    }
    return Math.max(0, scroll);
  }

  // Scrolls for the focused section and reports what changed
  _apply() {
    const before = this.scrollY;
    this.scrollY = this.scrollFor(this.focusIndex);
    return this._result(true, before, this._drawn());
  }

  // ---------------------------------------------------------------- drawing and loading

  // The range of sections to draw, [first, last]: the focused one and drawAround on each side, widened
  // to include any section that is still (partly) on screen
  _drawn() {
    if (!this.sections.length) return [0, -1];
    const { drawAround, viewHeight } = this.settings;
    const focus = Math.max(this.focusIndex, 0);
    let first = Math.max(0, focus - drawAround);
    let last = Math.min(this.sections.length - 1, focus + drawAround);
    while (first > 0 && this.ys[first - 1] + this.sections[first - 1].height > this.scrollY) first--;
    while (last < this.sections.length - 1 && this.ys[last + 1] < this.scrollY + viewHeight) last++;
    return [first, last];
  }

  /** The range of sections that should be drawn now, [first, last] */
  drawnRange() {
    return this._drawn();
  }

  /** True when focus is close enough to the last section that the page should load more */
  nearEnd() {
    return this.focusIndex >= this.sections.length - 1 - this.settings.loadAhead;
  }

  // What a move did, for the component: did focus move, the new scroll, did the page scroll, what to
  // draw, and whether to load more
  _result(moved, scrollBefore, drawn) {
    return {
      moved,
      index: this.focusIndex,
      scrollY: this.scrollY,
      scrolled: this.scrollY !== scrollBefore,
      drawn,
      nearEnd: this.nearEnd(),
      first: this.isFirst(this.focusIndex),
    };
  }
}
