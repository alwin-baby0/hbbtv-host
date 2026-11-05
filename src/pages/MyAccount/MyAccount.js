import { Lightning, Router, Utils } from '@lightningjs/sdk';
import { AuthorizationService, UserService, VODS_PER_ROW } from '../../Services';
import qrcode from 'qrcode';
import UserRecentlyWatched from './UserRecentlyWatched';
import UserFavorites from './UserFavorites';
import {
  LOCAL_STORAGE_KEYS,
  ROUTES,
  TRANSLATIONS,
  RAIL_TYPES,
  IMG_PATH,
} from '../../constants/globalConstants';
import { parseVodUserContentData } from '../../Models';
import AccountButtons from './AccountButtons';
import { clearRecentlyWatchedLocal, hideElementsAndCheckCmp, t } from '../../utils';

const states = ['AccountButtons', 'UserRecentlyWatched', 'UserFavorites'];

export default class MyAccount extends Lightning.Component {
  _contentId = 0;
  _props = {
    lastId: 0,
    lastLanguage: 0,
    deviceData: undefined,
    isLoggedIn: false,
    favoritesPage: 1,
    hasMoreFav: true,
    recentlyWPage: 1,
    hasMoreRcw: true,
  };

  constructor(context) {
    super(context);
    this.userLoginButtonsUpdate = this.userLoginButtonsUpdate.bind(this);
    window.addEventListener('userLogIn', this.userLoginButtonsUpdate);
  }

  static _template() {
    return {
      collision: true,
      Background: {
        src: Utils.asset(IMG_PATH.BACKGROUND_SEARCH_PAGE),
        y: 0,
        x: 350,
        w: 1570,
        h: 883,
        zIndex: 1,
      },
      Overlay: {
        src: Utils.asset(IMG_PATH.GRADIENT_SVG),
        zIndex: 2,
      },
      Content: {
        coliison: true,
        w: 1920,
        h: 1000,
        y: 80,
        zIndex: 3,
        clipping: true,
        QRContainer: {
          collision: true,
          Info: {
            Title: {
              text: {
                fontFace: 'Montserrat-Bold',
                fontSize: 32,
                lineHeight: 36,
                letterSpacing: 2,
              },
            },
          },
        },
      },
    };
  }

  get _Content() {
    return this.tag('Content');
  }

  get _UserFavorites() {
    return this.tag('Content.QRContainer.Favorites');
  }

  get _UserRecentlyWatched() {
    return this.tag('Content.QRContainer.RecentlyWatched');
  }

  get _AccountButtons() {
    return this.tag('Content.QRContainer.AccountButtons');
  }

  set props(props) {
    this._props = { ...this._props, ...props };
    this.$changeContent();
  }

  _firstEnable() {
    hideElementsAndCheckCmp()
  }

  _enable() {
    if (!localStorage.getItem(LOCAL_STORAGE_KEYS.LANGUAGE_CODE))
      localStorage.setItem(LOCAL_STORAGE_KEYS.LANGUAGE_CODE, 'en');
  }

  _disable() {
    AuthorizationService.clearPollingInterval();
    window.removeEventListener('userLogIn', this.userLoginButtonsUpdate);
    this._props.hasMoreFav = true;
    this._props.favoritesPage = 1;
    this._props.hasMoreRcw = true;
    this._props.recentlyWPage = 1;
  }

  async retrieveContentOnLogin() {
    const recentlyWatched = localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA)
      ? await UserService.getRecentlyWatched()
      : undefined;

    if (recentlyWatched === undefined) {
      clearRecentlyWatchedLocal();
    }

    const parsedMovies = localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA)
      ? parseVodUserContentData({
        data: {
          railTitle: t(TRANSLATIONS.CONTINUE_WATCHING),
          railType: RAIL_TYPES.CONTINUE_WATCHING,
          entry: recentlyWatched.data.recently_watched,
        },
        itemsPerRow:
          recentlyWatched.data.recently_watched && recentlyWatched.data.recently_watched.length
            ? recentlyWatched.data.recently_watched.length
            : 0,
      })
      : undefined;

    const favorites = localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA)
      ? await UserService.getFavorites()
      : undefined;

    const parsedFavorites = localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA)
      ? parseVodUserContentData({
        data: {
          railTitle: t(TRANSLATIONS.FAVORITES),
          railType: RAIL_TYPES.FAVORITES,
          entry: favorites.data.favorites,
        },
        itemsPerRow:
          favorites.data.favorites && favorites.data.favorites.length
            ? favorites.data.favorites.length < VODS_PER_ROW
              ? favorites.data.favorites.length
              : VODS_PER_ROW
            : 0,
      })
      : undefined;

    this._props = { ...this._props, recentlyWatched, parsedMovies, favorites, parsedFavorites };
  }

  async $changeContent() {
    !this._props.recentlyWatched && (await this.retrieveContentOnLogin());

    const { recentlyWatched, favorites, parsedFavorites, parsedMovies, verificationUri } =
      this._props;

    this._Content.patch({
      QRContainer: undefined,
    });

    if (!localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA)) {
      const qrCode = verificationUri;

      qrcode.toDataURL(qrCode).then((image) => {
        this._Content.patch({
          QRContainer: {
            y: 200,
            x: 100,
            w: 1310,
            h: 800,
            flex: {
              direction: 'row',
            },
            LogoutContainer: undefined,
            Info: {
              flex: {
                direction: 'column',
              },
              w: 750,
              h: 540,
              y: 100,
              Title: {
                h: 120,
                w: 700,
                text: {
                  text: t(TRANSLATIONS.SIGNUP_TITLE),
                  wordWrap: true,
                  wordWrapWidth: 600,
                  maxLines: 2,
                  maxLinesSuffix: '...',
                },
              },
              Text: {
                h: 300,
                w: 650,
                text: {
                  text: t(TRANSLATIONS.SIGNUP_DESCRIPTION),
                  fontFace: 'Montserrat-Regular',
                  fontSize: 25,
                  lineHeight: 30,
                  letterSpacing: 2,
                },
              },
            },
            QRCodeInfo: {
              x: 300,
              flex: {
                direction: 'column',
                alignItems: 'center',
              },
              QRCode: {
                w: 440,
                h: 440,
                src: image,
                zIndex: 100,
              },
              QRText: {
                flexItem: {
                  marginTop: 30,
                },
                text: {
                  text: t(TRANSLATIONS.SIGNUP_SCAN),
                  fontFace: 'Montserrat-Bold',
                  fontSize: 27,
                  lineHeight: 30,
                  letterSpacing: 2,
                },
              },
            },
          },
        });
      });
    } else {
      this._Content.patch({
        QRContainer: {
          collision: true,
          y: 100,
          x: 100,
          w: 1450,
          h: 800,
          flex: {
            direction: 'column',
          },
          Info: undefined,
          QRCodeInfo: undefined,
          LogoutContainer: {
            Title: {
              text: {
                text: t(TRANSLATIONS.MY_ACCOUNT),
                fontFace: 'Montserrat-Bold',
                fontSize: 50,
              },
            },
          },
          RecentlyWatched: {
            type: UserRecentlyWatched,
            collision: true,
            y: 100,
            w: 1450,
            h:
              !recentlyWatched?.data?.recently_watched ||
                recentlyWatched?.data?.recently_watched?.length === 0
                ? 95
                : 320,
            props: {
              items: parsedMovies,
              parentState: 'UserRecentlyWatched',
              ...((!recentlyWatched?.data?.recently_watched ||
                recentlyWatched?.data?.recently_watched?.length === 0) && {
                railTitle: t(TRANSLATIONS.NO_CONTINUE_WATCHING),
              }),
            },
          },
          Favorites: {
            type: UserFavorites,
            collision: true,
            y: 100,
            w: 1450,
            h: !favorites?.data?.favorites || favorites?.data?.favorites?.length === 0 ? 320 : 95,
            props: {
              items: parsedFavorites,
              parentState: 'UserFavorites',
              ...((!favorites?.data?.favorites || favorites?.data?.favorites?.length === 0) && {
                railTitle: t(TRANSLATIONS.NO_FAVORITES),
              }),
            },
          },
          AccountButtons: {
            zIndex: 4,
            type: AccountButtons,
            ...(favorites?.data?.favorites &&
              favorites?.data?.favorites?.length !== 0 && {
              y: 350,
            }),
            h: 80,
            props: {
              parentState: 'AccountButtons',
              items: [
                {
                  label: t(TRANSLATIONS.LOGOUT),
                  x: 0,
                  callback: () => this.logout(),
                },
                {
                  label: t(TRANSLATIONS.DELETE_ACCOUNT),
                  x: 380,
                  callback: () => {
                    this.fireAncestors('$deleteAccount', async () => {
                      this.fireAncestors('$setRequestLoaderVisibility', true);
                      const response = await UserService.deleteAccount();
                      this.fireAncestors('$setRequestLoaderVisibility', false);
                      this.fireAncestors(
                        '$deleteAccountStatus',
                        response?.data,
                        response?.data?.success === true ? () => this.logout() : undefined
                      );
                    });
                  },
                },
              ],
            },
          },
        },
      });

      !recentlyWatched?.data?.recently_watched ||
        recentlyWatched?.data?.recently_watched?.length === 0
        ? !favorites?.data?.favorites || favorites?.data?.favorites?.length === 0
          ? this._setState('AccountButtons')
          : this._setState('UserFavorites')
        : this._setState('UserRecentlyWatched');
    }
  }

  logout() {
    localStorage.removeItem(LOCAL_STORAGE_KEYS.USER_DATA);
    AuthorizationService.clearPollingInterval();
    Router.reload();
  }

  async userLoginButtonsUpdate() {
    this.$changeContent();
  }

  _getFocused() {
    if (!localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA && !Router.isNavigating())) {
      Router.focusWidget(ROUTES.MENU_WIDGET);
    }
  }

  _handleBack() {
    if (window.Didomi && window.didomiVisible) {
      return true;
    }

    Router.setHistory([]);
    Router.navigate(ROUTES.HOME);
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
      class AccountButtons extends this {
        _getFocused() {
          return this._AccountButtons;
        }

        _handleUp() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          const { recentlyWatched, favorites } = this._props;

          !recentlyWatched?.data?.recently_watched ||
            recentlyWatched?.data?.recently_watched?.length === 0
            ? !favorites?.data?.favorites || favorites?.data?.favorites?.length === 0
              ? Router.focusWidget(ROUTES.MENU_WIDGET)
              : this._setState('UserFavorites')
            : !favorites?.data?.favorites || favorites?.data?.favorites?.length === 0
              ? this._setState('UserRecentlyWatched')
              : this._setState('UserFavorites');
        }
      },

      class UserRecentlyWatched extends this {
        _getFocused() {
          return this._UserRecentlyWatched;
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

          const { favorites } = this._props;

          !favorites?.data?.favorites || favorites?.data?.favorites?.length === 0
            ? this._setState('AccountButtons')
            : this._setState('UserFavorites');
        }
      },

      class UserFavorites extends this {
        _getFocused() {
          return this._UserFavorites;
        }

        _handleUp() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          const { recentlyWatched } = this._props;

          !recentlyWatched?.data?.recently_watched ||
            recentlyWatched?.data?.recently_watched?.length === 0
            ? Router.focusWidget(ROUTES.MENU_WIDGET)
            : this._setState('UserRecentlyWatched');
        }

        _handleDown() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          this._setState('AccountButtons');
        }
      },
    ];
  }
}
