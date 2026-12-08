import { Lightning, Router } from '@lightningjs/sdk';
import { constructRails } from '../utils';
import { HomePageService } from '../../Services';
import { railItemConstructor } from '../utils/railItems';
import { HERO_CAROUSEL_ENABLED } from '../utils/carouselRails';
import { HERO_BG_Y, heroSection, navbarSpacer, railSections, selectRailItem } from '../utils/pageSections';
import { ROUTES, RAIL_TYPES, LOCAL_STORAGE_KEYS } from '../../constants/globalConstants';
import { hideElements, hideElementsAndCheckCmp } from '../../utils';
import { lastFeedRefreshBoundary, msToNextFeedRefresh } from '../../utils/feedRefresh';
import PageScroller from '../../components/PageScroller/PageScroller';
import home from './provider/home';

// Home is one page scroller: the hero, then the rails (and banner rows), stacked. Up / Down moves
// between them and slides the page so the focused one sits at the same line, a slice of the one
// above still visible (see PageScroller / PageLayout; the sections in pages/utils/pageSections).

// Rails start 80 px from the left edge, as before
const RAIL_X = 80;

// The page sections for a list of rails
const homeRails = (railData) => railSections(constructRails(railData, ROUTES.HOME), RAIL_X);

export default class Home extends Lightning.Component {
  _props = {
    sliderData: null,
    railData: [],
  };
  _reloadTimeout = null;
  _feedFetchedAt = 0;
  _refreshingFeed = false;
  _hasHero = false;

  static _template() {
    return {
      // The mouse looks inside the page (Lightning only searches through elements with collision set)
      collision: 2,
      Scroller: { type: PageScroller },
    };
  }

  get _Scroller() {
    return this.tag('Scroller');
  }

  // The hero's Gallery (null when the feed has no hero)
  get _HeroSection() {
    return this._hasHero ? this._Scroller.tag('Sections').children[0]?.gallery : null;
  }

  // Back on Home: the navbar follows the focused section, and the feed refreshes if a refresh time
  // passed while Home was hidden
  _active() {
    if (!this._heroFocused()) {
      setTimeout(() => this.fireAncestors('$setNavbarVisibility', false));
    }

    // A refresh boundary passed while Home was hidden -> refresh on return.
    if (this._feedFetchedAt < lastFeedRefreshBoundary()) {
      this.refreshFeed();
    }
    this._scheduleFeedRefresh();

    Router.setHistory([]);
  }

  // Leaving Home: no refresh timer while it's hidden
  _inactive() {
    clearTimeout(this._reloadTimeout);
    this._reloadTimeout = null;
  }

  // Refreshes at the next boundary while Home stays visible, then reschedules.
  // +1500ms buffer so the refresh lands safely after the boundary, even if the timer fires slightly early.
  _scheduleFeedRefresh() {
    clearTimeout(this._reloadTimeout);
    const msToNext = msToNextFeedRefresh();
    if (msToNext === null) return; // automatic refresh disabled

    this._reloadTimeout = setTimeout(() => {
      this.refreshFeed();
      this._scheduleFeedRefresh();
    }, msToNext + 1500);
  }

  // Refetches the feed in place (no location.reload): clears the service cache and the provider's
  // early-return guard, then re-runs the route's data provider, which sets this.props.
  // If nothing comes back, the previous content is restored. The page starts again at the top.
  async refreshFeed() {
    if (this._refreshingFeed) return;
    this._refreshingFeed = true;
    const previousProps = this._props;

    try {
      HomePageService.resetData();
      this._props = { ...this._props, sliderData: null, railData: [] };
      await home(this);
      if (!HomePageService.heroSectionItems && !HomePageService.stripes.length) {
        throw new Error('empty feed');
      }
    } catch (error) {
      console.warn('Feed refresh failed, keeping previous content:', error?.message);
      this.props = previousProps;
    } finally {
      this._refocus();
      this._refreshingFeed = false;
    }
  }

  /**
   * The feed: the hero (sliderData) and the rails (railData). Builds the page's sections and starts
   * at the top (the hero, or the first rail without one).
   * @param {{ sliderData: GalleryItem | null; railData: SimpleRailItem[]; }} props
   */
  set props(props) {
    this._feedFetchedAt = Date.now();
    this._props = { ...this._props, ...props };
    const { sliderData, railData } = this._props;

    this._hasHero = !!sliderData;
    const sections = [...(sliderData ? [heroSection()] : [navbarSpacer()]), ...homeRails(railData)];

    this._Scroller.setup({
      sections,
      keysBlocked: () => !!(window.Didomi && window.didomiVisible),
      onFocus: (index, section, result) => this._sectionFocused(result),
      loadMore: () => this._loadMoreRails(),
      hasMore: () => HomePageService.hasMore,
    });

    if (sliderData) {
      this._HeroSection.props = {
        sliderData,
        parentState: 'Hero',
        scrollDownState: 'Items',
        bgY: HERO_BG_Y,
        // The hero carousel loads the next page of hero items itself (Gallery's $carouselLoadMore)
        fetchMore: () => HomePageService.fetchMoreItemsForHeroSection(),
      };
    }
    this.fireAncestors('$setNavbarVisibility', this._heroFocused());
    this._refocus();
  }

  // Focus moved to another section: the navbar shows only while the first section (the hero) has focus
  _sectionFocused(result) {
    this.fireAncestors('$setNavbarVisibility', result.first);
  }

  // Near the last rail: the next stripes as page sections (once at a time, only while more exist)
  async _loadMoreRails() {
    // (the scroller asks once at a time; the service's loading flag is shared with its other requests,
    // e.g. the hero's next page, so it isn't checked here)
    if (!HomePageService.hasMore) return null;
    const newStripes = await HomePageService.fetchMoreStripes();
    return newStripes ? homeRails(newStripes) : null;
  }

  // True while the first section (the hero, if there is one) has focus
  _heroFocused() {
    return this._Scroller.isFirstSection(this._Scroller.focusIndex);
  }

  _disable() {
    this.fireAncestors('$unpunchHole');
  }

  _init() {
    const languageSwitched = localStorage.getItem(LOCAL_STORAGE_KEYS.LANGUAGE_SWITCHED);
    if (languageSwitched) {
      localStorage.removeItem(LOCAL_STORAGE_KEYS.LANGUAGE_SWITCHED);
      hideElements()
    } else {
      hideElementsAndCheckCmp()
    }

    Router.setHistory([]);
  }

  // Keys go to the scroller (Up / Down) and through it to the focused section
  _getFocused() {
    return this._Scroller;
  }

  // Up from the first section (the scroller didn't take it): the navbar
  _handleUp() {
    if (window.Didomi && window.didomiVisible) return true;
    if (!Router.isNavigating()) Router.focusWidget(ROUTES.MENU_WIDGET);
    return true;
  }

  // Back: from a rail to the hero; on the hero, the exit dialog
  _handleBack(e) {
    if (window.Didomi && window.didomiVisible) {
      return true;
    }

    if (Router.isNavigating()) {
      return;
    }
    e.preventDefault();

    if (!this._heroFocused()) {
      this._Scroller.focusSection(this._Scroller.firstIndex);
      return true;
    }
    this.fireAncestors('$appClose');
  }

  // The mouse over Home: Home takes the page's focus back from the navbar
  _handleHover() {
    if (!Router.isNavigating()) {
      Router.focusPage();
    }
  }

  // The hero's mouse wheel (Gallery sends its scrollDownState, 'Items'): down to the first rail
  $setStateOnScroll(nextState) {
    if (nextState === 'Items' && this._heroFocused()) this._Scroller._handleDown();
  }

  // The mouse over the hero's cards (Gallery sends its parentState, 'Hero'): focus the hero
  $handleStateHover(index, stateName = null) {
    if (stateName === 'Hero' && this._hasHero) this._Scroller.focusSection(this._Scroller.firstIndex);
  }

  // Enter or click on a rail's card: the card's action, with the request loader while it runs
  $railItemSelected(rail, item, index) {
    selectRailItem(this, rail, item, index);
  }

  // The old hero row (HERO_CAROUSEL_ENABLED off): more hero items once its last card is focused
  async $horizontalContainerIndexChange(index) {
    if (HERO_CAROUSEL_ENABLED) return;
    const gallery = this._HeroSection;
    if (!gallery) return;
    if (gallery._Bullets.Items.children.length - 1 === index) {
      const newRails = await HomePageService.fetchMoreItemsForHeroSection();
      if (newRails && newRails?.items?.length > 0) {
        const parsedItems = railItemConstructor(newRails.items, RAIL_TYPES.HERO, {});
        gallery._Bullets._appendItems(parsedItems);
      }
    }
  }
}
