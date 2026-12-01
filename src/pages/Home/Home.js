import { Lightning, Registry, Router } from '@lightningjs/sdk';
import { constructRails } from '../utils';
import VerticalContainer from '../../components/VerticalContainer/VerticalContainer';
import Gallery from '../../components/Gallery/Gallery';
import { HomePageService } from '../../Services';
import { railItemConstructor } from '../utils/railItems';
import { HERO_CAROUSEL_ENABLED } from '../utils/carouselRails';
import { ROUTES, RAIL_TYPES, LOCAL_STORAGE_KEYS } from '../../constants/globalConstants';
import { hideElements, hideElementsAndCheckCmp } from '../../utils';
import { lastFeedRefreshBoundary, msToNextFeedRefresh } from '../../utils/feedRefresh';
import home from './provider/home';

export default class Home extends Lightning.Component {
  _props = {
    sliderData: null,
    railData: [],
  };
  _reloadTimeout = null;
  _feedFetchedAt = 0;
  _refreshingFeed = false;

  static _template() {
    return {
      Background: {},
      HeroSection: {
        x: 0,
        w: 1920,
        h: 650,
        collision: true,
        type: Gallery,
      },
      Wrapper: {
        x: 80,
        y: 980,
        h: 1080,
        w: 1700,
        Column: {
          h: 1080,
          w: 1700,
          collision: true,
          type: VerticalContainer,
        },
      },
    };
  }

  get _HeroSection() {
    return this.tag('HeroSection');
  }

  get _Column() {
    return this.tag('Column');
  }

  get _Wrapper() {
    return this.tag('Wrapper');
  }

  _active() {
    if (this._getState() === 'Items') {
      setTimeout(() => {
        this.fireAncestors('$setNavbarVisibility', false);
      });
    }

    // A refresh boundary passed while Home was hidden -> refresh on return.
    if (this._feedFetchedAt < lastFeedRefreshBoundary()) {
      this.refreshFeed();
    }
    this._scheduleFeedRefresh();

    Router.setHistory([]);
  }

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
  // If nothing comes back, the previous content is restored.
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
      if (this._props.sliderData) this._setState('Hero');
      // Rebuilding the rows removed the focused elements; recompute the focus path.
      this._refocus();
      this._refreshingFeed = false;
    }
  }

  /**
   * @param {{ sliderData: GalleryItem | null; railData: SimpleRailItem[]; }} props
   */
  set props(props) {
    this._feedFetchedAt = Date.now();
    this._props = { ...this._props, ...props };
    const { sliderData, railData } = this._props;

    const rails = constructRails(railData, ROUTES.HOME);
    this._Column.props = { items: rails, parentState: 'Items', page: ROUTES.HOME };

    if (sliderData) {
      this._HeroSection.patch({
        visible: true,
        props: {
          sliderData,
          parentState: 'Hero',
          scrollDownState: 'Items',
          bgY: -150,
          // The hero carousel loads the next page of hero items itself (Gallery's $carouselLoadMore)
          fetchMore: () => HomePageService.fetchMoreItemsForHeroSection(),
        },
      });
    } else {
      this._setState('Items');
      this.patch({
        HeroSection: undefined,
      });
    }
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

  _firstActive() {
    this._setState('Hero');
  }

  _handleBack(e) {
    if (window.Didomi && window.didomiVisible) {
      return true;
    }

    if (Router.isNavigating()) {
      return;
    }
    e.preventDefault();

    this.fireAncestors('$appClose');
  }

  _handleHover() {
    if (!Router.isNavigating()) {
      Router.focusPage();
    }
  }

  $setStateOnScroll(nextState) {
    this._setState(nextState);
  }

  $handleStateHover(index, stateName = null) {
    if (stateName) {
      this._setState(stateName);
      return;
    }
    this._setState(states[index]);
  }

  static _states() {
    return [
      class Hero extends this {
        _getFocused() {
          this.fireAncestors('$setNavbarVisibility', true);
          return this._HeroSection;
        }

        $enter() {
          this.fireAncestors('$setNavbarVisibility', true);

          this._Wrapper.patch({
            Column: {
              y: 0,
            },
          });
          this._Wrapper.setSmooth('y', 980)

          this._HeroSection.patch({
            y: 150,
          });
        }

        _handleBack(e) {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          if (Router.isNavigating()) {
            return;
          }
          e.preventDefault();
          this.fireAncestors('$appClose');
        }

        _handleUp() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          if (!Router.isNavigating()) {
            Router.focusWidget(ROUTES.MENU_WIDGET);
          }
        }

        _handleDown() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          this._setState('Items');
        }

        // The old hero row: more hero items once its last card is focused (the hero carousel loads
        // them in Gallery)
        async $horizontalContainerIndexChange(index) {
          if (HERO_CAROUSEL_ENABLED) return;
          if (this._HeroSection._Bullets.Items.children.length - 1 === index) {
            const newRails = await HomePageService.fetchMoreItemsForHeroSection();
            if (newRails && newRails?.items?.length > 0) {
              const parsedItems = railItemConstructor(newRails.items, RAIL_TYPES.HERO, {});
              this._HeroSection._Bullets._appendItems(parsedItems);
            }
          }
        }
      },

      class Items extends this {
        $enter() {
          this.fireAncestors('$setNavbarVisibility', false);

          this.patch({
            HeroSection: {
              y: -980,
            },
            Wrapper: {
              Column: {
                y: 20,
              },
            },
          });

          this._Wrapper.setSmooth('y', 0)

          this._HeroSection.patch({
            props: {
              bgY: 0,
            },
          });
        }

        $exit() {
          this.fireAncestors('$setNavbarVisibility', true);
          this.patch({
            HeroSection: {
              y: 0,
            },
            Wrapper: {
              y: 900,
              Column: {
                y: 0,
              },
            },
          });

          this._HeroSection.patch({
            props: {
              bgY: -150,
            },
          });
        }

        _getFocused() {
          return this._Column;
        }

        _handleUp() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          this._setState('Hero');
        }

        _handleBack(e) {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          if (Router.isNavigating()) {
            return;
          }
          e.preventDefault();
          this._setState('Hero');
        }

        async $verticalContainerIndexChange(index) {
          if (index > 0) {
            this.patch({
              HeroSection: {
                visible: false,
              },
              Wrapper: {
                y: 0,
                Column: {
                  y: 20,
                },
              },
            });
          } else {
            this.patch({
              HeroSection: {
                visible: true,
                y: 1080,
              },
              Wrapper: {
                y: 0,
                Column: {
                  y: 20,
                },
              },
            });
          }

          if (
            HomePageService.hasMore &&
            !HomePageService.loading &&
            index >= this._Column.Items.children.length - 2
          ) {
            const newStripes = await HomePageService.fetchMoreStripes();
            if (!newStripes) {
              return;
            }
            const rails = constructRails(newStripes, ROUTES.HOME);
            this._Column._appendItems(rails);
          }
        }
      },
    ];
  }
}
