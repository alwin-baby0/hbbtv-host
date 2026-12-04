import { Lightning, Router } from '@lightningjs/sdk';
import VerticalContainer from '../../components/VerticalContainer/VerticalContainer';
import VodContentContainer from '../../components/VodContentContainer/VodContentContainer';
import Gallery from '../../components/Gallery/Gallery';
import { constructRails } from '../utils';
import { eventTrackPayload } from '../../utils/device';
import {
  EVENT_NAMES,
  ROUTES,
  VOD_PREVIEW_TYPES,
  CONTENT_TYPE,
  RAIL_TYPES,
  LOCAL_STORAGE_KEYS,
} from '../../constants/globalConstants';
import { railItemConstructor } from '../utils/railItems';
import { HERO_CAROUSEL_ENABLED } from '../utils/carouselRails';
import { hideElementsAndCheckCmp } from '../../utils/index';
import { lastFeedRefreshBoundary, msToNextFeedRefresh } from '../../utils/feedRefresh';
import { VodService } from '../../Services';
import onVodPage from './provider/onVodPage';

const states = ['VodContentContainer', 'VodContainer'];

export default class VodPreview extends Lightning.Component {
  _props = {
    vodType: undefined,
    fetchMoreStripes: async () => null,
    fetchMoreHeroStripes: async () => null,
  };
  _reloadTimeout = null;
  _feedFetchedAt = 0;
  _refreshingFeed = false;

  static _template() {
    return {
      collision: true,
      HeroSection: {
        x: 0,
        y: 150,
        w: 1920,
        h: 650,
        collision: true,
        type: Gallery,
      },
      VodContentContainer: {
        type: VodContentContainer,
        zIndex: 2,
        y: 820,
      },
      VodContainer: {
        zIndex: 2,
        x: 90,
        y: 980,
        w: 1760,
        h: 670,
        Column: {
          h: 795,
          w: 1740,
          collision: true,
          type: VerticalContainer,
        },
      },
    };
  }

  _active() {
    // A refresh boundary passed while this page was hidden -> refresh on return.
    if (this._feedFetchedAt < lastFeedRefreshBoundary()) {
      this.refreshFeed();
    }
    this._scheduleFeedRefresh();
  }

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
  // If nothing comes back, the previous content is restored.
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
      // Rebuilding the rows removed the focused elements; recompute the focus path.
      this._refocus();
      this._refreshingFeed = false;
    }
  }

  _init() {
    const languageSwitched = localStorage.getItem(LOCAL_STORAGE_KEYS.LANGUAGE_SWITCHED);
    if (languageSwitched) localStorage.removeItem(LOCAL_STORAGE_KEYS.LANGUAGE_SWITCHED)
  }

  _firstEnable() {
    hideElementsAndCheckCmp()
  }

  get _HeroSection() {
    return this.tag('HeroSection');
  }

  get _VodContainer() {
    return this.tag('VodContainer');
  }

  get _VodContentContainer() {
    return this.tag('VodContentContainer');
  }

  get _Column() {
    return this.tag('VodContainer.Column');
  }

  set props(props) {
    const { vodType } = props;

    if (vodType === VOD_PREVIEW_TYPES.MOVIES) eventTrackPayload(EVENT_NAMES.BROWSE_MOVIES, 1);
    if (vodType === VOD_PREVIEW_TYPES.SERIES) eventTrackPayload(EVENT_NAMES.BROWSE_SERIES, 2);
    if (vodType === VOD_PREVIEW_TYPES.SPORTS) eventTrackPayload(EVENT_NAMES.BROWSE_SPORTS, 3);

    if (vodType === VOD_PREVIEW_TYPES.SPORTS) {
      this._Column.patch({ y: 100 });
    } else {
      this._Column.patch({ y: 50 });
    }

    if (this._props.vodType !== vodType) {
      this._feedFetchedAt = Date.now();
      this._props = { ...this._props, ...props };
      const { content, items, sliderData } = this._props;

      if (sliderData) {
        this._HeroSection.patch({
          visible: true,
          props: {
            sliderData,
            parentState: 'Hero',
            scrollDownState: 'VodContentContainer',
            bgY: -150,
            // The hero carousel loads the next page of hero items itself (Gallery's $carouselLoadMore)
            fetchMore: () => this._props.fetchMoreHeroStripes(),
          },
        });
      } else {
        this.patch({
          HeroSection: undefined,
        });
      }

      this._VodContentContainer.props = { ...content, parentState: 'VodContentContainer' };
      this._Column.props = {
        items,
        parentState: 'VodContainer',
        page:
          this._props.vodType === VOD_PREVIEW_TYPES.MOVIES
            ? ROUTES.MOVIES
            : this._props.vodType === VOD_PREVIEW_TYPES.SERIES
              ? ROUTES.SERIES
              : ROUTES.SPORTS,
      };
      if (sliderData) {
        this._setState('Hero');
      } else {
        this._setState('VodContentContainer');
      }
    }
  }

  $handleStateHover(index, stateName = null) {
    if (stateName) {
      this._setState(stateName);
      return;
    }
    this._setState(states[index]);
  }

  calculateContentOffset(contentType) {
    switch (contentType) {
      case CONTENT_TYPE.CATEGORIES:
        return 200;
      case CONTENT_TYPE.EMPTY:
      default:
        return 80;
    }
  }

  $setStateOnScroll(nextState) {
    if (this._props.sliderData) {
      this._setState(nextState);
    } else if (!Router.isNavigating()) {
      Router.focusWidget('Menu');
    }
  }

  _handleBack() {
    if (window.Didomi && window.didomiVisible) {
      return true;
    }

    Router.setHistory([]);
    Router.navigate(ROUTES.HOME);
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

          this.patch({
            HeroSection: {
              y: 150,
            },
            VodContentContainer: {
              y: 820,
            },
            VodContainer: {
              Column: {
                y: 20,
              },
            },
          });

          this.tag('VodContainer').setSmooth('y', 1080)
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

          this._setState('VodContentContainer');
        }

        // The old hero row: more hero items once its last card is focused (the hero carousel loads
        // them in Gallery)
        async $horizontalContainerIndexChange(index) {
          if (HERO_CAROUSEL_ENABLED) return;
          if (this._HeroSection._Bullets.Items.children.length - 1 === index) {
            const newRails = await this._props.fetchMoreHeroStripes();
            if (newRails && newRails?.items?.length > 0) {
              const parsedItems = railItemConstructor(newRails.items, RAIL_TYPES.HERO, {});
              this._HeroSection._Bullets._appendItems(parsedItems);
            }
          }
        }
      },
      class VodContentContainer extends this {
        _getFocused() {
          return this._VodContentContainer;
        }

        _active() {
          this._VodContainer.patch({
            y: this.calculateContentOffset(this._VodContentContainer.contentType),
            h: 1920,
            Column: {
              y: 20,
            },
          });
          this._props.vodType === VOD_PREVIEW_TYPES.SPORTS &&
            this._VodContentContainer.patch({
              y: 0,
            });
        }

        $enter() {
          this.fireAncestors('$setNavbarVisibility', true);

          if (this._Column.Items.children.length > 0) {
            this._Column.Items.children[this._Column._focusedIndex]._unfocus();
          }
          if (this._VodContentContainer.contentType === CONTENT_TYPE.EMPTY) {
            this._setState('VodContentContainer');
          }

          this.patch({
            HeroSection: {
              y: -980,
            },
            VodContentContainer: {
              y: 0,
            },
            VodContainer: {
              h: 1920,
              Column: {
                y: 20,
              },
            },
          });
          this._VodContainer.setSmooth('y', this.calculateContentOffset(this._VodContentContainer.contentType))
        }

        _enable() {
          this.fireAncestors('$setNavbarVisibility', true);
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

        _handleUp() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          if (this._props.sliderData) {
            this._setState('Hero');
          } else if (!Router.isNavigating()) {
            Router.focusWidget(ROUTES.MENU_WIDGET);
          }
        }

        _handleDown() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          if (this._Column.Items.children.length > 0) {
            this._setState('VodContainer');
          }
        }
      },
      class VodContainer extends this {
        $enter() {
          this.correctContainerSize();

          this._HeroSection.patch({
            props: {
              bgY: 0,
            },
          });
        }

        $exit() {
          this._HeroSection.patch({
            props: {
              bgY: -150,
            },
          });
        }

        correctContainerSize() {
          if (this._Column._focusedIndex === 0) {
            this.patch({
              VodContentContainer: {
                y: 0,
              },
              VodContainer: {
                y: this.calculateContentOffset(this._VodContentContainer.contentType),
                h: 1920,
                Column: {
                  y: 20,
                },
              },
            });

            this.fireAncestors('$setNavbarVisibility', true);
          }
          if (this._Column._focusedIndex >= 1) {
            this.patch({
              VodContentContainer: {
                y: -700,
              },
              VodContainer: {
                y: 0,
                h: 1080,
                Column: {
                  y: 150,
                },
              },
            });

            this.fireAncestors('$setNavbarVisibility', false);
          }
        }

        _enable() {
          this.correctContainerSize();
        }

        _getFocused() {
          return this._Column;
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

        _handleUp() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          if (
            this._VodContentContainer.contentType === CONTENT_TYPE.EMPTY &&
            !Router.isNavigating()
          ) {
            Router.focusWidget(ROUTES.MENU_WIDGET);
          } else {
            this._setState('VodContentContainer');
          }
        }

        async $verticalContainerIndexChange(index) {
          const { fetchMoreStripes } = this._props;

          this.correctContainerSize();
          // More rows only when focus is within 2 rows of the last loaded one (the service also skips
          // the request while one is running or when all rows are loaded)
          const nearEnd = index >= this._Column.Items.children.length - 2;
          if (fetchMoreStripes && nearEnd) {
            const newStripes = await fetchMoreStripes(index);
            if (newStripes) {
              const rails = constructRails(newStripes, ROUTES.VOD).reduce((acc, rail) => {
                acc.push(rail);
                return acc;
              }, []);
              rails && this._Column._appendItems(rails);
            }
          }
        }
      },
    ];
  }
}
