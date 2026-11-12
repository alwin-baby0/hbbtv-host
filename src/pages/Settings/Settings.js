import { Colors, Lightning, Router, Utils } from '@lightningjs/sdk';
import VerticalContainer from '../../components/VerticalContainer/VerticalContainer';
import LanguageButton from '../../components/Buttons/LanguageButton/LanguageButton';
// import { CMPService } from '../../Services';
import { ROUTES, TRANSLATIONS, IMG_PATH, LOCAL_STORAGE_KEYS } from '../../constants/globalConstants';
import HorizontalContainer from '../../components/HorizontalContainer/HorizontalContainer';
import Button from '../../components/Button/Button';
import SimpleButton from '../../components/Buttons/SimpleButton/SimpleButton';
import { hideElementsAndCheckCmp, t } from '../../utils';

// Delete account sits below the Cookie Preferences button (CMPContainer y 350 + divider with its
// margins 64 + button 95 + gap 30), or in the cookie section's place when Didomi isn't loaded
const DELETE_ACCOUNT_Y_BELOW_CMP = 539;
const DELETE_ACCOUNT_Y_WITHOUT_CMP = 350;

export default class Settings extends Lightning.Component {
  static _template() {
    return {
      Background: {
        src: Utils.asset(IMG_PATH.BACKGROUND_SUPPORT_PAGES),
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
        w: 1310,
        h: 920,
        x: 80,
        y: 175,
        zIndex: 3,
        LanguagesContainer: {
          Title: {
            text: {
              text: t(TRANSLATIONS.LANGUAGES),
              fontFace: 'Montserrat-Bold',
            },
          },
          Divider: {
            y: 20,
            x: 550,
            h: 4,
            w: 1210,
            rect: true,
            color: Colors('#ffffff').alpha(0.5).get(),
          },
          LanguagesRowContainer: {
            type: HorizontalContainer,
            y: 50,
            x: 550,
            collision: true,
            h: 300,
            w: 1050,
          },
        },
        CMPContainer: {
          visible: !!window.Didomi,
          y: 350,
          Title: {
            text: {
              text: t(TRANSLATIONS.COOKIE_PREFERENCES),
              fontFace: 'Montserrat-Bold',
            },
          },
          CMPData: {
            x: 550,
            w: 1210,
            h: 920,
            Divider: {
              h: 4,
              w: 1210,
              rect: true,
              color: Colors('#ffffff').alpha(0.5).get(),
              flexItem: {
                marginTop: 30,
                marginBottom: 30,
              },
            },
          },
        },
      },
      Version: {
        x: 100,
        y: 980,
        w: 230,
        h: 100,
        zIndex: 3,
        Text: {
          h: 35,
          text: {
            text: 'VERSION: ' + process.env.APP_VERSION,
            textAlign: 'left',
            fontFace: 'Montserrat-Medium',
            fontSize: 30,
            lineHeight: 35,
            letterSpacing: 1.2,
            wordWrap: false,
            textOverflow: 'ellipsis',
          },
        },
      },
    };
  }

  get _Version() {
    return this.tag('Version');
  }

  get _LanguagesRowContainer() {
    return this.tag('Content.LanguagesContainer.LanguagesRowContainer');
  }

  get _Content() {
    return this.tag('Content');
  }

  get _DeleteAccountButton() {
    return this.tag('Content.DeleteAccountButton');
  }

  _arrangeLngBtns(languages) {
    const itemsPerCol = 4;
    const cols = [];

    const languageCode = localStorage.getItem(LOCAL_STORAGE_KEYS.LANGUAGE_CODE);
    let selectedLanguageIndex = 0

    const langArray = Object.entries(languages).map(([key, value], index) => {
      const isSelecetedLang = key === languageCode
      if (isSelecetedLang) selectedLanguageIndex = index

      return ({
        key,
        value,
        isSelecetedLang,
      })
    });

    for (let i = 0; i < langArray.length; i += itemsPerCol) {
      let hasSelectedLanguage = false
      if (selectedLanguageIndex >= i && selectedLanguageIndex < i + itemsPerCol) hasSelectedLanguage = true
      cols.push({ items: langArray.slice(i, i + itemsPerCol), hasSelectedLanguage });
    }

    return cols;
  }

  $handleStateHover(index, stateName = null) {
    if (stateName) {
      this._setState(stateName);
      return;
    }
    this._setState(states[index]);
  }

  set props(props) {
    this._props = { ...this._props, ...props };

    // const cmpTitle = CMPService.cmpData?.title;
    // const cmpDescription = CMPService.cmpData?.description;

    const languages = this._props.languagesData;
    const cols = this._arrangeLngBtns(languages);
    let languageFocusIndexForHorizontalContainer = 0

    this._LanguagesRowContainer.props = {
      parentState: 'Languages',
      items: cols.map((col, index) => {
        if (col.hasSelectedLanguage) languageFocusIndexForHorizontalContainer = index
        let languageFocusIndexForVerticalContainer
        return ({
          type: VerticalContainer,
          collision: true,
          h: 500,
          w: 300,
          flexItem: {
            marginRight: 20,
          },
          props: {
            parentState: 'Languages',
            disableScroll: true,
            hasSelectedLanguage: col.hasSelectedLanguage,
            items: col.items.map((item, index) => {
              if (col.hasSelectedLanguage && item.isSelecetedLang) languageFocusIndexForVerticalContainer = index
              return ({
                type: LanguageButton,
                collision: true,
                props: {
                  languageInfo: item.value,
                  languageIndex: index,
                  languageCode: item.key,
                  isSelecetedLang: item.isSelecetedLang,
                },
                w: 300,
                h: 65,
              })
            }),
            customLanguageIndex: languageFocusIndexForVerticalContainer !== undefined ? languageFocusIndexForVerticalContainer : 0,
          },
        })
      }
      ),
    };
    this._LanguagesRowContainer._focusedIndex = languageFocusIndexForHorizontalContainer

    this._Content.patch({
      CMPContainer: {
        visible: !!window.Didomi,
        collision: !!window.Didomi,
        CMPData: {
          collision: true,
          flex: { direction: 'column' },
          w: 1210,
          h: 920,
          // Title: {
          //   w: 1000,
          //   h: 50,
          //   text: {
          //     text: cmpTitle,
          //     fontSize: 40,
          //     fontFace: 'Montserrat-Bold',
          //     lineHeight: 50,
          //     textAlign: 'left',
          //   },
          // },
          // Description: {
          //   w: 1200,
          //   h: 100,
          //   y: 30,
          //   flexItem: {
          //     marginBottom: 20,
          //   },
          //   text: {
          //     text: cmpDescription,
          //     fontSize: 24,
          //     fontFace: 'Montserrat-Regular',
          //     lineHeight: 30,
          //     textAlign: 'left',
          //   },
          // },
          ConsentChangeButton: {
            type: Button,
            props: {
              height: 95,
              buttonLabel: t(TRANSLATIONS.COOKIE_PREFERENCES),
              autoWidth: true,
              textProps: { fontSize: 25 },
              callback: async () => {
                if (!window.Didomi) return
                await window.Didomi.notice.show();
                this.fireAncestors('$didomiVisible', true);
                this.fireAncestors('$settingsDidomi', true);
              },
            },
          },
        },
      },
    });

    // Only exists for a logged-in user; props are set on every visit, so this follows the login state
    this._Content.patch({ DeleteAccountButton: undefined });
    if (localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA)) {
      this._Content.patch({
        DeleteAccountButton: {
          type: SimpleButton,
          collision: true,
          x: 550,
          y: window.Didomi ? DELETE_ACCOUNT_Y_BELOW_CMP : DELETE_ACCOUNT_Y_WITHOUT_CMP,
          props: {
            parentState: 'Account',
            label: t(TRANSLATIONS.DELETE_ACCOUNT),
            fontSize: 28,
            height: 50,
            callback: () => this.fireAncestors('$requestAccountDeletion'),
          },
        },
      });
    }

    // Props can arrive on a page with no state yet (after a reload, before _active runs) or in the
    // Account state while the button is gone (logged out): both would leave nothing focused
    const state = this._getState();
    if (!state) {
      this._setState('Languages');
    } else if (state === 'Account') {
      if (this._DeleteAccountButton) {
        this._refocus();
      } else {
        this._setState(window.Didomi ? 'CMP' : 'Languages');
      }
    }
  }

  _firstEnable() {
    hideElementsAndCheckCmp()
  }

  _active() {
    this._setState('Languages');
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
      class Languages extends this {
        _getFocused() {
          return this._LanguagesRowContainer;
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
          if (window.Didomi) {
            this._setState('CMP');
          } else if (this._DeleteAccountButton) {
            this._setState('Account');
          }
        }
      },

      class CMP extends this {
        _getFocused() {
          return this.tag('ConsentChangeButton');
        }

        _handleUp() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          this._setState('Languages');
        }

        _handleDown() {
          if (this._DeleteAccountButton) {
            this._setState('Account');
          }
        }
      },

      class Account extends this {
        _getFocused() {
          return this._DeleteAccountButton;
        }

        _handleUp() {
          if (window.Didomi && window.didomiVisible) {
            return true;
          }

          this._setState(window.Didomi ? 'CMP' : 'Languages');
        }
      },
    ];
  }
}
