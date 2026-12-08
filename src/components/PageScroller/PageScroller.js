// One vertical scroller for a whole page (Home, the VOD pages).
//
// The page's sections (hero, category buttons, rails, banners) are stacked in one layer, `Sections`.
// Up / Down moves focus to the next section that can take focus and slides that one layer so the
// section lands where PageLayout says (the peek line, a banner below shown in full, the last section
// settling). Left / Right and Enter are handled by the focused section itself.
//
// Kept cheap on purpose:
// - one element moves per key (the Sections layer), with one transition
// - every position comes from known heights: no stage.update(), nothing measured on screen
// - only sections near focus are drawn (PageLayout.drawnRange); only the sections entering or leaving
//   that range change their visibility
// - Up / Down (and the wheel) closer than KEY_DELAYS_MS.VERTICAL to the last accepted one are dropped
//   (globalConstants); Left / Right are delayed by the carousels themselves (Carousel keyDelay)
//
// A page describes its sections as { kind, height, focusable?, template }, where template is what
// childList.a() takes (e.g. a carousel row), and calls scroller.setup({ sections, onFocus, loadMore }).
import { Lightning } from '@lightningjs/sdk';
import PageLayout from './pageLayout.js';
import { KEY_DELAYS_MS } from '../../constants/globalConstants';
import { animate } from '../../utils/appUtils';

const DEFAULTS = {
  slideDuration: 0.2, // s, how long the Sections layer takes to slide to its new position
  keysBlocked: () => false, // true while keys and the mouse must do nothing (e.g. the consent dialog)
  onFocus: null, // (index, section, result) called after focus moved to another section
  loadMore: null, // async () => more sections ([] when a batch had none), null when none were asked for
  hasMore: () => false, // true while loadMore can still bring more sections
};

export default class PageScroller extends Lightning.Component {
  static _template() {
    return {
      w: 1920,
      h: 1080,
      // collision 2: the mouse looks inside the scroller and its layer for the sections' own hover
      // targets (Lightning only searches through elements that have collision set)
      collision: 2,
      // Sized to its content (_addElements): a layer with no size counts as off screen once it moves
      // up, and Lightning then skips it (and everything in it) when looking for what's under the mouse
      Sections: { w: 1920, collision: 2 },
    };
  }

  // Starting values, before the page calls setup()
  _construct() {
    this._settings = { ...DEFAULTS };
    this._layout = null; // the PageLayout: positions, focus and scroll
    this._drawn = [0, -1]; // the sections drawn now, [first, last]
    this._loading = false; // a loadMore() is running
    this._lastVerticalAt = -Infinity; // when the last Up / Down was accepted (key delay)
    this._buildCount = 0; // counts setup() / replace(): rows that load for an earlier page are dropped
    this._animated = false; // the first placement jumps into place instead of sliding
  }

  /**
   * Builds the page: creates every section's element, places it, and focuses the first section.
   * Layout settings (peek, gap, viewHeight, drawAround, loadAhead) go to PageLayout; the rest
   * (slideDuration, onFocus, loadMore, hasMore, keysBlocked) are used here.
   * @param {object} options
   * @param {Array<{kind, height, focusable?, template}>} options.sections
   */
  setup({ sections = [], peek, gap, viewHeight, drawAround, loadAhead, ...settings }) {
    this._settings = { ...DEFAULTS, ...settings };
    this._newBuild();
    const layoutSettings = Object.fromEntries(
      Object.entries({ peek, gap, viewHeight, drawAround, loadAhead }).filter(
        ([, v]) => v !== undefined
      )
    );
    // More sections can come while a load is running too (the page's hasMore turns false as soon as
    // its last rows are asked for, before they arrive)
    const hasMore = () => this._loading || this._settings.hasMore();
    this._layout = new PageLayout({ ...layoutSettings, hasMore, sections: [] });
    this._animated = false;
    this._sectionsLayer.childList.clear();
    this._drawn = [0, -1];
    const result = this._layout.setSections(sections.map(toLayoutSection), { keepFocus: false });
    this._addElements(sections, 0);
    this._show(result);
  }

  /** Adds sections at the bottom (load more). The page doesn't move until the next key. */
  append(sections) {
    if (!this._layout || !sections || !sections.length) return;
    const from = this._layout.sections.length;
    const result = this._layout.append(sections.map(toLayoutSection));
    this._addElements(sections, from);
    this._updateDrawn(result.drawn);
  }

  /** Replaces every section (e.g. Home's feed refresh). Focus stays on the same position. */
  replace(sections) {
    if (!this._layout) return this.setup({ ...this._settings, sections });
    this._newBuild();
    this._sectionsLayer.childList.clear();
    this._drawn = [0, -1];
    const result = this._layout.setSections(sections.map(toLayoutSection));
    this._addElements(sections, 0);
    this._show(result);
    this._refocus();
  }

  /**
   * Focuses a section by its position (Back to the top, a saved position).
   * animate false jumps there instead of sliding; keepScroll leaves the page where it is (the mouse).
   * Like a key, it tells the page (onFocus). Returns false if focus didn't move.
   */
  focusSection(index, { animate = true, keepScroll = false } = {}) {
    if (!this._layout) return false;
    const result = this._layout.focus(index, { keepScroll });
    if (!result.moved) return false;
    if (!animate) this._animated = false;
    this._show(result);
    this._afterFocus(result);
    return true;
  }

  /** The position of the focused section (-1 before setup) */
  get focusIndex() {
    return this._layout ? this._layout.focusIndex : -1;
  }

  /** The focused section's element */
  get focusedSection() {
    return this._sectionsLayer.children[this.focusIndex] || null;
  }

  /** True if the section is the first one that can take focus (the top of the page) */
  isFirstSection(index) {
    return this._layout ? this._layout.isFirst(index) : false;
  }

  /** The position of the first section that can take focus (-1 if none) */
  get firstIndex() {
    return this._layout ? this._layout._firstFocusable() : -1;
  }

  /** How many sections the page has */
  get sectionCount() {
    return this._layout ? this._layout.sections.length : 0;
  }

  // ---------------------------------------------------------------- elements

  // Creates the elements for new sections and puts each one at its place once (the layout already
  // knows them). They start hidden; _updateDrawn shows the ones near focus.
  _addElements(sections, from) {
    sections.forEach((section, i) => {
      const element = this._sectionsLayer.childList.a(section.template);
      element.patch({ y: this._layout.yOf(from + i), visible: false });
    });
    this._sectionsLayer.h = this._layout.totalHeight;
  }

  // Shows the sections in [first, last] and hides the rest, touching only the ones that enter or
  // leave the range (not every section on every key)
  _updateDrawn([first, last]) {
    const [oldFirst, oldLast] = this._drawn;
    const children = this._sectionsLayer.children;
    for (let i = oldFirst; i <= oldLast; i++) {
      if ((i < first || i > last) && children[i]) children[i].visible = false;
    }
    for (let i = first; i <= last; i++) {
      if ((i < oldFirst || i > oldLast) && children[i]) children[i].visible = true;
    }
    this._drawn = [first, last];
  }

  // Applies a move on screen: which sections are drawn, and where the Sections layer goes (it slides
  // if the page scrolled; the very first placement jumps)
  _show(result) {
    this._updateDrawn(result.drawn);
    const y = -this._layout.scrollY;
    if (!this._animated) {
      this._sectionsLayer.y = y;
      this._animated = true;
    } else if (result.scrolled) {
      animate(this._sectionsLayer, 'y', y, { duration: this._settings.slideDuration });
    }
  }

  // ---------------------------------------------------------------- keys

  // Lightning asks which child has focus: the focused section
  _getFocused() {
    return this.focusedSection || this;
  }

  // Down: the next section below
  _handleDown() {
    return this._move('down');
  }

  // Up: the next section above (from the first section the key goes on to the page: the navbar)
  _handleUp() {
    return this._move('up');
  }

  // Moves focus up or down. Returns true when the key was handled here (also when it's blocked or
  // dropped by the key delay), false to let the page handle it (Up from the first section).
  _move(direction) {
    if (!this._layout) return false;
    if (this._settings.keysBlocked()) return true;
    const now = Date.now();
    if (now - this._lastVerticalAt < KEY_DELAYS_MS.VERTICAL) return true;
    const result = this._layout[direction]();
    if (!result.moved) return false;
    this._lastVerticalAt = now;
    this._show(result);
    this._afterFocus(result);
    return true;
  }

  // After focus moved: give Lightning's focus to the new section, tell the page, and load more rows
  // when close to the end
  _afterFocus(result) {
    this._refocus();
    const { onFocus } = this._settings;
    if (onFocus) onFocus(result.index, this._layout.sections[result.index], result);
    if (result.nearEnd) this._loadMore();
  }

  // A new page (setup / replace): a loadMore still running belongs to the old one
  _newBuild() {
    this._buildCount++;
    this._loading = false;
  }

  // Asks the page for more sections (once at a time) and adds what comes back at the bottom. If the
  // page was rebuilt meanwhile (e.g. Movies -> Series while rows were loading), the rows are dropped.
  // Focus still near the end once they're in (Down held while rows loaded): asks for the next ones
  // at once, without waiting for another key. Stops when the page asked for nothing (null).
  async _loadMore() {
    const { loadMore } = this._settings;
    if (!loadMore || this._loading) return;
    const build = this._buildCount;
    this._loading = true;
    let more = null;
    try {
      more = await loadMore();
      if (build === this._buildCount && more && more.length) this.append(more);
    } finally {
      if (build === this._buildCount) this._loading = false;
    }
    if (build !== this._buildCount || !more) return;
    if (this._settings.hasMore() && this._layout.nearEnd()) this._loadMore();
  }

  // ---------------------------------------------------------------- mouse

  // The position of the section an element belongs to: walks up to the Sections layer's direct child
  _sectionIndexOf(element) {
    const layer = this._sectionsLayer;
    let current = element;
    while (current && current.parent !== layer) current = current.parent;
    return current ? layer.children.indexOf(current) : -1;
  }

  // The mouse is over a section: focus it without moving the page. Moving it would slide the next
  // section under the pointer, which would take focus and move the page again, racing to the end.
  // The one exception is the first section (e.g. the hero's slice at the top): the page goes back to
  // the top, and the pointer can't land on anything above it.
  _hoverSection(element) {
    if (!this._layout || this._settings.keysBlocked()) return;
    const index = this._sectionIndexOf(element);
    if (index < 0 || index === this.focusIndex) return;
    const isFirst = this._layout.isFirst(index);
    const result = this._layout.focus(index, { keepScroll: !isFirst });
    if (!result.moved) return;
    this._show(result);
    this._afterFocus(result);
  }

  // A carousel row reports that the mouse is over one of its cards
  $railHovered(rail) {
    this._hoverSection(rail);
  }

  // Any other section (hero, category buttons) reports the mouse with this event
  $sectionHovered(element) {
    this._hoverSection(element);
  }

  // The mouse wheel moves like Up / Down, with the same key delay
  _handleScroll(event) {
    if (!event || !event.deltaY) return false;
    return this._move(event.deltaY > 0 ? 'down' : 'up');
  }

  // The layer that holds every section
  get _sectionsLayer() {
    return this.tag('Sections');
  }
}

// What PageLayout needs from a section: its kind, height and whether it can take focus (banners can't)
const toLayoutSection = ({ kind, height, focusable }) => ({
  kind,
  height,
  focusable: focusable !== false && kind !== 'banner',
});
