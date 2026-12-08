import { Lightning, Router } from '@lightningjs/sdk';
import VodContentContainer from '../../components/VodContentContainer/VodContentContainer';
import { constructRails } from '../utils';
import { eventTrackPayload } from '../../utils/device';
import {
  EVENT_NAMES,
  ROUTES,
  VOD_PREVIEW_TYPES,
  RAIL_TYPES,
  LOCAL_STORAGE_KEYS,
} from '../../constants/globalConstants';
import { railItemConstructor } from '../utils/railItems';
import {
  HERO_CAROUSEL_ENABLED,
  constructCategoryRail,
  useCategoryCards,
} from '../utils/carouselRails';
import {
  HERO_BG_Y,
  heroSection,
  navbarSpacer,
  railSection,
  railSections,
  selectRailItem,
} from '../utils/pageSections';
import { hideElementsAndCheckCmp } from '../../utils/index';
import { lastFeedRefreshBoundary, msToNextFeedRefresh } from '../../utils/feedRefresh';
import { VodService } from '../../Services';
import PageScroller from '../../components/PageScroller/PageScroller';
import onVodPage from './provider/onVodPage';

// Movies, Series and Sports (one page, by vodType) as one page scroller: the hero, the category
// buttons (genres), then the rails. Up / Down moves between them and slides the page so the focused
// one sits at the same line, a slice of the one above still visible (see PageScroller / PageLayout).

// Rails start 90 px from the left edge, as before
const RAIL_X = 90;
// The category buttons: VodContentContainer draws them 150 px down; the section starts at the buttons
// (75 high) and keeps some space below
const CATEGORIES_CONTENT_Y = -150;
const CATEGORIES_SECTION_HEIGHT = 130;

// The category buttons as a page section: VodContentContainer, moved up so the section starts at them
class CategoriesSection extends Lightning.Component {
  static _template() {
    return {
      w: 1920,
      h: CATEGORIES_SECTION_HEIGHT,
      // The mouse looks inside for the buttons (they report it with $handleStateHover)
      collision: 2,
      Content: { type: VodContentContainer, y: CATEGORIES_CONTENT_Y, collision: 2 },
    };
  }

  /** The VodContentContainer, for the page to set its props */
  get content() {
    return this.tag('Content');
  }

  // Keys go to the buttons
  _getFocused() {
    return this.tag('Content');
  }
}

// The page sections for a list of rail templates
const vodRails = (templates) => railSections(templates, RAIL_X);

export default class VodPreview extends Lightning.Component {
  _props = {
    vodType: undefined,
    fetchMoreStripes: async () => null,
    hasMoreStripes: () => false,
    fetchMoreHeroStripes: async () => null,
  };
  _reloadTimeout = null;
  _feedFetchedAt = 0;
  _refreshingFeed = false;
  _hasHero = false;
  _categoriesIndex = -1; // the category buttons' section (-1: the page has none)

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

  // Back on the page: the feed refreshes if a refresh time passed while it was hidden
  _active() {
    // A refresh boundary passed while this page was hidden -> refresh on return.
    if (this._feedFetchedAt < lastFeedRefreshBoundary()) {
      this.refreshFeed();
    }
    this._scheduleFeedRefresh();
  }

  // Leaving the page: no refresh timer while it's hidden
  _inactive() {
    clearTimeout(this._reloadTimeout);
    this._reloadTimeout = null;
  }

  // Refreshes at the next boundary while the page stays visible, then reschedules.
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

  // Refetches the feed in place (no location.reload): clears the service cache for all vod types and
  // the props' vodType guard, then re-runs the route's data provider, which sets this.props.
  // If nothing comes back, the previous content is restored. The page starts again at the top.
  async refreshFeed() {
    if (this._refreshingFeed) return;
    this._refreshingFeed = true;
    const previousProps = this._props;

    try {
      VodService.clearAllData();
      this._props = { ...this._props, vodType: undefined };
      await onVodPage(this, this.params);
      if (!VodService.heroSectionItems && !VodService.vodStripes.length) {
        throw new Error('empty feed');
      }
    } catch (error) {
      console.warn('Feed refresh failed, keeping previous content:', error?.message);
      this._props = { ...this._props, vodType: undefined };
      this.props = previousProps;
    } finally {
      this._refocus();
      this._refreshingFeed = false;
    }
  }

  _init() {
    const languageSwitched = localStorage.getItem(LOCAL_STORAGE_KEYS.LANGUAGE_SWITCHED);
    if (languageSwitched) localStorage.removeItem(LOCAL_STORAGE_KEYS.LANGUAGE_SWITCHED);
  }

  _firstEnable() {
    hideElementsAndCheckCmp();
  }

  /**
   * The feed for a vod type: the hero (sliderData), the category buttons (content) and the rails
   * (items). The page is rebuilt (and starts at the top) only when the vod type changes.
   */
  set props(props) {
    const { vodType } = props;

    if (vodType === VOD_PREVIEW_TYPES.MOVIES) eventTrackPayload(EVENT_NAMES.BROWSE_MOVIES, 1);
    if (vodType === VOD_PREVIEW_TYPES.SERIES) eventTrackPayload(EVENT_NAMES.BROWSE_SERIES, 2);
    if (vodType === VOD_PREVIEW_TYPES.SPORTS) eventTrackPayload(EVENT_NAMES.BROWSE_SPORTS, 3);

    if (this._props.vodType === vodType) return;

    this._feedFetchedAt = Date.now();
    this._props = { ...this._props, ...props };
    const { content, items, sliderData, categoryRail } = this._props;

    this._hasHero = !!sliderData;
    // The categories: a row of category cards (CATEGORY_CARDS_ENABLED), else the category buttons
    const categoryCards = useCategoryCards(categoryRail);
    const categoryButtons = !categoryCards && !!content?.items?.length;
    const hasCategories = categoryCards || categoryButtons;
    let categoriesSection = [];
    if (categoryCards)
      categoriesSection = [railSection(constructCategoryRail(categoryRail, 0), RAIL_X)];
    else if (categoryButtons) {
      categoriesSection = [
        {
          kind: 'categories',
          height: CATEGORIES_SECTION_HEIGHT,
          template: { type: CategoriesSection },
        },
      ];
    }
    const sections = [
      sliderData ? heroSection() : navbarSpacer(),
      ...categoriesSection,
      ...vodRails(items),
    ];
    this._categoriesIndex = hasCategories ? 1 : -1;

    this._Scroller.setup({
      sections,
      keysBlocked: () => !!(window.Didomi && window.didomiVisible),
      onFocus: (index, section, result) => this._sectionFocused(result),
      loadMore: () => this._loadMoreRails(),
      hasMore: () => this._props.hasMoreStripes(),
    });

    if (sliderData) {
      this._HeroSection.props = {
        sliderData,
        parentState: 'Hero',
        scrollDownState: 'VodContentContainer',
        bgY: HERO_BG_Y,
        // The hero carousel loads the next page of hero items itself (Gallery's $carouselLoadMore)
        fetchMore: () => this._props.fetchMoreHeroStripes(),
      };
    }
    if (categoryButtons) {
      this._Scroller.tag('Sections').children[1].content.props = {
        ...content,
        parentState: 'VodContentContainer',
      };
    }
    this.fireAncestors('$setNavbarVisibility', this._firstFocused());
    this._refocus();
  }

  // Focus moved to another section: the navbar shows only while the first section has focus
  _sectionFocused(result) {
    this.fireAncestors('$setNavbarVisibility', result.first);
  }

  // Near the last rail: the next stripes as page sections (the service asks once at a time and stops
  // when all rows are loaded)
  async _loadMoreRails() {
    const newStripes = await this._props.fetchMoreStripes();
    return newStripes ? vodRails(constructRails(newStripes, ROUTES.VOD)) : null;
  }

  // True while the first section (the hero, or the category buttons without a hero) has focus
  _firstFocused() {
    return this._Scroller.isFirstSection(this._Scroller.focusIndex);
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

  // Back: from any section to the first one; on the first one, Home
  _handleBack(e) {
    if (window.Didomi && window.didomiVisible) {
      return true;
    }

    if (!this._firstFocused()) {
      if (Router.isNavigating()) return;
      e?.preventDefault?.();
      this._Scroller.focusSection(this._Scroller.firstIndex);
      return true;
    }
    Router.setHistory([]);
    Router.navigate(ROUTES.HOME);
  }

  // The mouse over the hero ('Hero') or the category buttons ('VodContentContainer'): focus that
  // section. The page doesn't move for the buttons (the scroller's rule for the mouse), unless they're
  // the first section.
  $handleStateHover(index, stateName = null) {
    if (stateName === 'Hero' && this._hasHero) {
      this._Scroller.focusSection(this._Scroller.firstIndex);
    } else if (stateName === 'VodContentContainer' && this._categoriesIndex >= 0) {
      const keepScroll = !this._Scroller.isFirstSection(this._categoriesIndex);
      this._Scroller.focusSection(this._categoriesIndex, { keepScroll });
    }
  }

  // The hero's mouse wheel (Gallery sends its scrollDownState): down to the next section
  $setStateOnScroll() {
    if (this._firstFocused()) this._Scroller._handleDown();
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
      const newRails = await this._props.fetchMoreHeroStripes();
      if (newRails && newRails?.items?.length > 0) {
        const parsedItems = railItemConstructor(newRails.items, RAIL_TYPES.HERO, {});
        gallery._Bullets._appendItems(parsedItems);
      }
    }
  }
}
