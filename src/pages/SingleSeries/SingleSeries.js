import { Colors, Lightning, Router, Utils } from '@lightningjs/sdk';
import colors from '../../../reskin/colors.json';
import VerticalContainer from '../../components/VerticalContainer/VerticalContainer';
import GalleryItem from '../../components/GalleryItem/GalleryItem';
import { DetailService, LoggingService, UserService } from '../../Services';
import BackBtn from '../../components/BackButton/BackBtn';
import { eventTrackPayload, getDeviceType } from '../../utils/device';
import {
  API_METHODS,
  API_URLS,
  EVENT_NAMES,
  IMG_PATH,
  LOCAL_STORAGE_KEYS,
  LOG_LEVEL,
  RAIL_TYPES,
  ROUTES,
  TRANSLATIONS,
  VIDEO_TYPES,
  VOD_PREVIEW_TYPES,
} from '../../constants/globalConstants';
import CategoryPicker from '../../components/CategoryPicker/CategoryPicker';
import { constructRails } from '../utils';
import { Metrics } from '@firebolt-js/sdk';
import { hideElementsAndCheckCmp } from '../../utils';
import { t } from '../../utils';
import { V2 } from '../../Services/utils';
import { parseSeasonData } from '../../Models';
import { railItemConstructor } from '../utils/railItems';

const states = ['HeroSection', 'BackButton', 'Items'];

// px the episode rows' clip reaches left of the rows (the focused card grows past its left edge)
const CLIP_MARGIN = 30;

export default class SingleSeries extends Lightning.Component {
  _props = {};

  constructor(context) {
    super(context);
    this.switchSeason = this.switchSeason.bind(this);
    this._onSwitchSeason = (event) => this.switchSeason(event.detail.seasonId);
  }

  static _template() {
    return {
      h: 1080,
      w: 1920,
      BackButton: {
        type: BackBtn,
        collision: true,
        texture: Lightning.Tools.getSvgTexture(Utils.asset(IMG_PATH.BACK_BTN), 80, 80),
        x: 85,
        y: 20,
        zIndex: 100,
        props: {
          parentState: 'BackButton',
        },
      },
      Background: {
        w: 1920,
        h: 1080,
        rect: true,
        color: Colors(colors.pageBackground).get(),
      },
      SeriesWrapper: {
        h: 883,
        w: 1570,
        HeroSection: {
          collision: true,
          h: 1080,
          type: GalleryItem,
        },
      },
      SeasonsBar: {
        type: CategoryPicker,
        props: {
          x: 110,
          y: 810,
        },
        zIndex: 2,
      },
      // The clip starts CLIP_MARGIN left of the rows (the column moves right by as much, so the rows stay
      // at x 110): the focused card's zoom and border on the left aren't cut
      Wrapper: {
        collision: true,
        x: 110 - CLIP_MARGIN,
        y: 915,
        h: 600,
        w: 1770 + CLIP_MARGIN,
        clipping: true,
        Column: {
          collision: true,
          x: CLIP_MARGIN,
          h: 600,
          w: 1770,
          type: VerticalContainer,
        },
      },
    };
  }

  set props(props) {
    this._props = { ...this._props, ...props };
    if (this._HeroSection?._Info) this._HeroSection._Info.y = 120
  }

  async addToFavorite() {
    try {
      const { favorited, seriesId } = this._props;
      if (favorited) {
        await UserService.removeFromFavorites(seriesId);
      } else {
        await UserService.addToFavorites(seriesId, VOD_PREVIEW_TYPES.SERIES);
      }

      this._props.favorited = !this._props.favorited;

      const { favorited: newFavorited } = this._props;

      this._HeroSection._FavoriteButton.patch({
        props: {
          buttonIcon: Utils.asset(newFavorited ? IMG_PATH.FAVORITE_FILL : IMG_PATH.FAVORITE),
          buttonLabel: '',
          width: 100,
          height: 78,
          parentState: 'HeroSection',
        },
      });
    } catch (e) {
      const deviceType = getDeviceType();
      deviceType === 'metrological' &&
        Metrics.error(
          Metrics.ErrorType.MEDIA,
          '400',
          'Failed to update favorite status of VOD',
          true
        );
      LoggingService.postLog(LOG_LEVEL.ERROR, e?.response?.status, e?.response);
    }
  }

  _firstEnable() {
    hideElementsAndCheckCmp();
  }

  async _active() {
    const {
      galleryItem,
      favorited,
      firstEpisodeVideoId,
      firstEpisodeUrl,
      firstEpisodeTitle,
      firstEpisodeEpisodeNumber,
      firstEpisodeSeasonNumber,
      firstEpisodeSeasonId,
      isDeeplinkEpisode,
      position,
      seriesId,
      lastPlayedId,
      lastPlayedUrl,
      lastPlayedTitle,
      lastPlayedEpisodeNumber,
      lastPlayedSeasonNumber,
      lastPlayedSeasonId,
      lastPlayedEpisodeDuration,
      ssai,
      ssaiLastEp,
      episodeTitle,
      seasonTitle,
      seasonNumber,
      seriesTitle,
    } = this._props;
    const { id, badgeText } = galleryItem;

    eventTrackPayload(EVENT_NAMES.VIEW_SERIE, id, seriesId);
    this._HeroSection.patch({
      props: {
        galleryItem: galleryItem,
        height: 1080,
        firstEpisodeVideoId: firstEpisodeVideoId,
        firstEpisodeUrl: firstEpisodeUrl,
        firstEpisodeTitle: firstEpisodeTitle,
        firstEpisodeEpisodeNumber,
        firstEpisodeSeasonNumber,
        firstEpisodeSeasonId,
        isDeeplinkEpisode: isDeeplinkEpisode,
        seriesId: seriesId,
        ssai,
        parentState: 'HeroSection',
        badgeText,
        episodeTitle,
        seasonTitle,
        seasonNumber,
        seriesTitle,
      },
      Info: {
        GalleryButton: {
          props: {
            width: 465,
            height: 78,
            buttonLabel: `${t(TRANSLATIONS.WATCH_FIRST_EPISODE)?.toUpperCase()}${(seasonNumber || firstEpisodeSeasonNumber) ? ` S${seasonNumber || firstEpisodeSeasonNumber}` : ''
              }${(seasonNumber ? '1' : firstEpisodeEpisodeNumber) ? ` E${seasonNumber ? '1' : firstEpisodeEpisodeNumber}` : ''
              }`,
          },
        },
      },
    });

    const isValidPosition =
      position !== undefined && position !== null && !isNaN(position) && position > 0;

    if (localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA)) {
      if (isValidPosition) {
        this._HeroSection._Info.patch(
          {
            AuthorizedButtons: {
              flex: { direction: 'row' },
              w: 1000,
              ContinueWatching: {
                alpha: 1,
                flexItem: {
                  marginRight: 15,
                  marginLeft: 35,
                },
                props: {
                  buttonIcon: Utils.asset(IMG_PATH.PLAY_BTN),
                  buttonLabel: `${t(TRANSLATIONS.CONTINUE_WATCHING)?.toUpperCase()}${lastPlayedSeasonNumber && lastPlayedEpisodeNumber
                      ? ` S${lastPlayedSeasonNumber} E${lastPlayedEpisodeNumber}`
                      : ''
                    }`,
                  width: 520,
                  height: 78,
                  position,
                  duration: lastPlayedEpisodeDuration,
                  callback: () => {
                    // this._HeroSection._Info.visible = false;
                    this._HeroSection._Spinner.visible = true;
                    this._HeroSection._Spinner
                      .animation({
                        duration: 2, // animation duration in seconds
                        repeat: -1, // repeat indefinitely
                        actions: [
                          { p: 'rotation', v: { 0: 0, 1: 10 * Math.PI } }, // rotate 360 degrees
                        ],
                      })
                      .start();

                    const hash = Router.getActiveHash()
                    DetailService.getAdCues(lastPlayedId, seriesId, lastPlayedUrl).then(
                      ({ data: result }) => {
                        if (hash === Router.getActiveHash()) {
                          Router.navigate(ROUTES.PLAYER, {
                            videoUrl: result?.entry[0]?.files?.url ?? lastPlayedUrl,
                            duration: lastPlayedEpisodeDuration,
                            videoType: VIDEO_TYPES.SERIES,
                            seriesID: seriesId,
                            videoId: lastPlayedId,
                            episodeNumber: lastPlayedEpisodeNumber,
                            seasonNumber: lastPlayedSeasonNumber,
                            seasonId: lastPlayedSeasonId,
                            continueTime: position,
                            episodeTitle: lastPlayedTitle,
                            ssai: result?.entry[0]?.extensions?.ssai ?? ssaiLastEp,
                          });
                        }
                      }
                    );
                  },
                },
              },
              FavoriteButton: {
                y: 0,
                x: 0,
                flexItem: {
                  marginTop: 10,
                },
                alpha: 1,
                props: {
                  enabled: true,
                  buttonIcon: Utils.asset(favorited ? IMG_PATH.FAVORITE_FILL : IMG_PATH.FAVORITE),
                  buttonLabel: '',
                  width: 100,
                  height: 78,
                  callback: () => {
                    this.addToFavorite();
                  },
                },
              },
            },
          },
          true
        );
      } else {
        this._HeroSection._Info.patch(
          {
            AuthorizedButtons: {
              flex: undefined,
              ContinueWatching: {
                alpha: 0,
                w: 0,
                flexItem: {
                  marginRight: 0,
                },
              },
              FavoriteButton: {
                y: 10,
                x: 35,
                flexItem: {
                  marginTop: 10,
                },
                alpha: 1,
                props: {
                  buttonIcon: Utils.asset(favorited ? IMG_PATH.FAVORITE_FILL : IMG_PATH.FAVORITE),
                  buttonLabel: '',
                  width: 100,
                  height: 78,
                  callback: () => {
                    this.addToFavorite();
                  },
                },
              },
            },
          },
          true
        );
      }
    }

    this._setState('HeroSection');

    // Season tabs: one listener, only while this page is shown. _active runs again after the player,
    // and a new page is made for every visit; a listener left behind kept the page alive and ran its
    // season switch on every later tab press.
    window.removeEventListener('switchS', this._onSwitchSeason);
    window.addEventListener('switchS', this._onSwitchSeason);
  }

  _inactive() {
    window.removeEventListener('switchS', this._onSwitchSeason);
  }


  get _HeroSection() {
    return this.tag('HeroSection');
  }

  get _Column() {
    return this.tag('Column');
  }

  get _BackButton() {
    return this.tag('BackButton');
  }

  get _SeasonsBar() {
    return this.tag('SeasonsBar');
  }

  _handleBack(e) {
    localStorage.removeItem(LOCAL_STORAGE_KEYS.EPISODE_ID_DETAIL);

    if (window.Didomi && window.didomiVisible) {
      return;
    }

    if (Router.isNavigating()) {
      return;
    }
    e.preventDefault();

    const routerHistory = Router.getHistory().filter(
      (history) => history.hash != ROUTES.SPLASH && history.hash != ROUTES.CMP
    );

    if (routerHistory.length) {
      Router.back();
    } else {
      Router.navigate(ROUTES.HOME);
    }

    this._setState('HeroSection');
  }

  $handleStateHover(index, stateName = null) {
    if (stateName) {
      this._setState(stateName);
      return;
    }
    this._setState(states[index]);
  }

  switchSeason(seasonId) {
    let targetSeason = this._props.allSeasons.find((season) => season?.seasonId === seasonId);
    this._Column.props = {
      items: [...constructRails(targetSeason), ...this._props.playlistVODS],
      parentState: 'Items',
    };
  }

  /**
   * A carousel episode row asks for its season's next page (it does so only while the season has
   * more, loadMoreThreshold episodes before the last loaded one). Same request as
   * $horizontalContainerIndexChange makes for HorizontalContainer rows.
   */
  async $railLoadMore(rail) {
    const { seasonId, seriesId, page = 1 } = rail.meta || {};
    if (!seasonId) return;

    const nextPage = page + 1;
    const season = await DetailService._request({
      url: `/${API_URLS.GET_SEASON}`,
      apiVersion: V2,
      method: API_METHODS.GET,
      params: {
        _: new Date().getTime(),
        season_id: seasonId,
        page: nextPage,
      },
      headers: {
        'X-API-Live-Key': process.env.APP_LIVE_KEY,
      },
    })
      .then((data) => parseSeasonData(data, seriesId, seasonId))
      .catch(() => undefined);

    rail.meta.page = nextPage;
    rail.appendItems(season?.items || [], { hasMore: !!season?.hasMore });
  }

  static _states() {
    return [
      class HeroSection extends this {
        _getFocused() {
          this.patch({
            SeriesWrapper: {
              y: 0,
            },
            BackButton: {
              y: 20,
            },
            SeasonsBar: {
              y: 810,
            },
            Wrapper: {
              y: 915,
              h: 600,
            },
          });
          return this._HeroSection;
        }

        _handleDown() {
          if (window.Didomi && window.didomiVisible) {
            return;
          }

          this._setState('SeasonBar');
        }

        _handleUp() {
          if (window.Didomi && window.didomiVisible) {
            return;
          }

          this._setState('BackButton');
        }
      },

      class BackButton extends this {
        _getFocused() {
          return this._BackButton;
        }
        _handleDown() {
          if (window.Didomi && window.didomiVisible) {
            return;
          }

          this._setState('HeroSection');
        }
      },

      class SeasonBar extends this {
        _getFocused() {
          return this._SeasonsBar;
        }
        _handleUp() {
          if (window.Didomi && window.didomiVisible) {
            return;
          }

          this._setState('HeroSection');
        }
        _handleDown() {
          if (window.Didomi && window.didomiVisible) {
            return;
          }

          if (this._Column.Items.children.length > 0) {
            this._setState('Items');
          } else {
            return false;
          }
        }
      },

      class Items extends this {
        _getFocused() {
          return this._Column;
        }

        $enter() {
          this.$verticalContainerIndexChange();
        }

        $verticalContainerIndexChange(index) {
          if (index > 0 && index !== undefined) {
            this.patch({
              SeriesWrapper: {
                y: -800,
              },
              SeasonsBar: {
                y: -200,
              },
              Wrapper: {
                y: 0,
                h: 1080,
                Column: {
                  h: 1080,
                },
              },
            });
          } else {
            this.patch({
              BackButton: {
                y: -180,
              },
              SeriesWrapper: {
                y: -390,
              },
              SeasonsBar: {
                y: 420,
              },
              Wrapper: {
                y: 500,
                h: 1080,
                Column: {
                  h: 1080,
                },
              },
            });
          }
        }

        async $horizontalContainerIndexChange(index, position, page, seasonId, seriesId) {
          // Only for an episode row that is a HorizontalContainer (CAROUSEL_ENABLED off); carousel
          // episode rows load more through $railLoadMore
          const episodeRow = this._Column.Items.children[0];
          if (!episodeRow?.Items) return;
          if (index === episodeRow.Items.children.length - 1) {
            const timestamp = new Date().getTime();

            const newRails = await DetailService._request({
              url: `/${API_URLS.GET_SEASON}`,
              apiVersion: V2,
              method: API_METHODS.GET,
              params: {
                _: timestamp,
                season_id: seasonId,
                page,
              },
              headers: {
                'X-API-Live-Key': process.env.APP_LIVE_KEY,
              },
            }).then((data) => parseSeasonData(data, seriesId, seasonId));

            if (newRails?.items) {
              const railItems = railItemConstructor(newRails.items, RAIL_TYPES.EPISODE);

              this._Column.Items.children[0]._appendItems(railItems);
            }
          }
        }

        _handleUp() {
          if (window.Didomi && window.didomiVisible) {
            return;
          }

          this._setState('SeasonBar');
        }
      },
    ];
  }
}
