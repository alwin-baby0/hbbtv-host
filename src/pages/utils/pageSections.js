// The sections Home and the VOD pages build their page scroller from (see PageScroller): the hero,
// a spacer for pages without one, and rails (carousel rows and banner rows). Both pages use the same
// hero and the same rails, so they're built here once.
import { Lightning, Router } from '@lightningjs/sdk';
import Gallery from '../../components/Gallery/Gallery';
import BannerRow from '../../components/BannerRow/BannerRow';

// The hero: wedotv's Gallery at y 150 (under the navbar). The section ends just below the hero's row
// of cards, so the slice left visible above the next section shows those cards.
const HERO_Y = 150;
export const HERO_SECTION_HEIGHT = 950;
// The hero's background starts at the top of the screen (the Gallery sits 150 lower)
export const HERO_BG_Y = -HERO_Y;
// Space kept for the navbar when a page has no hero
const NAVBAR_SPACE = 150;
// Rails are 1760 wide. The width must be set: the carousel decides which cards to draw from its own
// size (VerticalContainer's flex column used to give rows their width)
const RAIL_W = 1760;
// A banner row's height (BannerRow: a 260 px image in a 320 px row)
const BANNER_HEIGHT = 320;
// Extra height a row template gets when it isn't a carousel row (the HorizontalContainer fallback):
// the title space, as the carousel rows have
const FALLBACK_EXTRA_HEIGHT = 95;

// The hero section: holds the Gallery and hands it focus
export class HeroSection extends Lightning.Component {
  static _template() {
    return {
      w: 1920,
      h: HERO_SECTION_HEIGHT,
      // The Gallery's own zIndex values (its full-screen gradient, its card row) stay inside this
      // section, so the sections below are drawn on top of it
      forceZIndexContext: true,
      // The mouse looks inside this section for the Gallery (Lightning only searches through
      // elements with collision set; 2: searched, but not a target itself)
      collision: 2,
      // h 800 (the Gallery's own height): its box, the mouse's target for the hero, covers its card
      // row, which is what shows in the slice above the next section
      Gallery: { type: Gallery, y: HERO_Y, w: 1920, h: 800, collision: true },
    };
  }

  /** The Gallery, for the page to set its props */
  get gallery() {
    return this.tag('Gallery');
  }

  // Keys go to the Gallery (its hero carousel, buttons)
  _getFocused() {
    return this.tag('Gallery');
  }

  // The mouse over the Gallery (Lightning calls this on the component that owns the hovered element):
  // the scroller focuses the hero, e.g. from the slice of its cards left visible above the next section
  _handleHover() {
    if (!Router.isNavigating()) Router.focusPage();
    this.fireAncestors('$sectionHovered', this);
  }
}

/** The hero as a page section */
export const heroSection = () => ({ kind: 'hero', height: HERO_SECTION_HEIGHT, template: { type: HeroSection } });

/** Empty space at the top of a page without a hero, so its first section sits below the navbar */
export const navbarSpacer = () => ({ kind: 'spacer', height: NAVBAR_SPACE, focusable: false, template: {} });

/**
 * A page section for one row template from constructRails: carousel rows know their height
 * (railHeight); banner rows are 320 high and can't take focus.
 * @param {object} template
 * @param {number} x the rails' left edge on this page
 */
export const railSection = (template, x) => {
  if (template.type === BannerRow) {
    return { kind: 'banner', height: BANNER_HEIGHT, template: { ...template, x, w: RAIL_W, h: BANNER_HEIGHT } };
  }
  const height = template.props?.railHeight ?? (template.h || 0) + FALLBACK_EXTRA_HEIGHT;
  return { kind: 'rail', height, template: { ...template, x, w: RAIL_W, h: height } };
};

/** Page sections for row templates from constructRails (chunked rails come as nested lists) */
export const railSections = (templates, x) => [templates].flat(2).filter(Boolean).map((t) => railSection(t, x));

/**
 * Enter or click on a rail's card: the card's action (as VerticalContainer did), with the request
 * loader while an async action runs. Pages call this from their $railItemSelected.
 * @param {object} page the page component (keeps the "already loading" flag)
 */
export const selectRailItem = (page, rail, item, index) => {
  if (window.Didomi && window.didomiVisible) return;
  if (page._railItemLoading) return;
  const result = rail.meta?.select?.(item, index);
  if (typeof result?.then !== 'function') return;
  page._railItemLoading = true;
  page.fireAncestors('$setRequestLoaderVisibility', true);
  Promise.resolve(result).finally(() => {
    page._railItemLoading = false;
    page.fireAncestors('$setRequestLoaderVisibility', false);
  });
};
