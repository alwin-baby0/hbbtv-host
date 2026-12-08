import Lightning from '@lightningjs/sdk/src/Lightning';
import { Router, Utils } from '@lightningjs/sdk';
import { getRouteNavbarIndex } from '../../../../utils/routesIndex';
import {
  IMG_PATH,
  ROUTES,
  TRANSLATIONS,
  LOCAL_STORAGE_KEYS,
  VOD_PREVIEW_TYPES,
} from '../../../../constants/globalConstants';
import SidebarItem from './SidebarItem';
import { t } from '../../../../utils';
import HorizontalContainer from '../../../HorizontalContainer/HorizontalContainer';

export default class SidebarItems extends Lightning.Component {
  _selectedMenuItem = 0;
  _sidebarLength = 0;
  _index = 0;
  _newIndex = 0;
  _menuItemRoutes = [];
  _visibleSport = false;

  static _template() {
    return {
      NavWrapper: {
        w: 1840,
        h: 70,
        Logo: {
          w: 800 / 3.4,
          h: 215 / 3.4,
          y: 10,
          src: Utils.asset(IMG_PATH.LOGO),
        },
        Column: {
          type: HorizontalContainer,
          collision: true,
          x: 300,
          h: 70,
          style: { itemSpacing: 0 },
          props: {
            disableScroll: true,
          },
        },
      },
    };
  }

  get _Column() {
    return this.tag('Column');
  }

  // The menu item of the page on screen
  _currentIndex() {
    const visibleSport = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.SETTINGS)).navigation
      .showSports;
    const activeHash = Router.getActiveHash();

    if (activeHash.includes('filterPage') && activeHash.includes('movie')) {
      return getRouteNavbarIndex('filterPage/movie', visibleSport);
    } else if (activeHash.includes('filterPage') && activeHash.includes('series')) {
      return getRouteNavbarIndex('filterPage/series', visibleSport);
    }
    return getRouteNavbarIndex(activeHash, visibleSport);
  }

  // After every route change (App): mark the page's item, and focus it if the menu has focus
  async _updateFocus() {
    const newIndex = this._currentIndex();
    if (newIndex !== this._index) {
      this._setSelected(newIndex);
      this._index = newIndex;
    }
    if (this.hasFocus() && !this._hovering) this._focusItem(newIndex);
  }

  // Focus comes to the menu (Up from a page): on the page's own item, not on the one focus was on
  // the last time the menu had it (moved to with Left / Right and left without choosing it). The
  // mouse focuses the menu after picking its item (SidebarItem._handleHover), so the hovered item
  // stays. While the router changes page its hash is still the old page's (e.g. the account item
  // chosen while logged out: focus stays in the menu); _updateFocus focuses the new page's item once
  // the route has changed.
  _focus() {
    if (this._hovering || Router.isNavigating()) return;
    this._focusItem(this._currentIndex());
  }

  _focusItem(index) {
    if (!this._Column.Items.children.length || this._Column.focusIndex === index) return;
    this._Column.focusOn(index);
    this._refocus();
  }

  async _active() {
    const settings = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.SETTINGS));
    this._visibleSport = settings.navigation.showSports;

    // setTimeout is used to give time for url hash to change before asign the right one
    setTimeout(() => {
      this._index = getRouteNavbarIndex(Router.getActiveHash(), this._visibleSport);
      this._setSelected(this._index);
    });

    const menuItems = [
      { id: 0, label: t(TRANSLATIONS.HOME), route: ROUTES.HOME, icon: '' },
      {
        id: 1,
        label: t(TRANSLATIONS.MOVIES),
        route: `${ROUTES.VOD}/${VOD_PREVIEW_TYPES.MOVIES}`,
        icon: '',
      },
      {
        id: 2,
        label: t(TRANSLATIONS.SERIES),
        route: `${ROUTES.VOD}/${VOD_PREVIEW_TYPES.SERIES}`,
        icon: '',
      },
    ];
    this._visibleSport
      ? menuItems.push(
        ...[
          {
            id: 3,
            label: t(TRANSLATIONS.SPORT),
            route: `${ROUTES.VOD}/${VOD_PREVIEW_TYPES.SPORTS}`,
            icon: '',
          },
          { id: 4, label: t(TRANSLATIONS.LIVE_TV), route: ROUTES.LIVE, icon: '' },
          { id: 5, label: 'search', route: ROUTES.SEARCH, icon: IMG_PATH.NAVBAR_SEARCH },
          { id: 6, label: 'user', route: ROUTES.ACC, icon: IMG_PATH.NAVBAR_USER },
          {
            id: 7,
            label: 'settings',
            route: ROUTES.SETTINGS,
            icon: IMG_PATH.NAVBAR_SETTINGS,
          },
          { id: 8, label: 'terms', route: ROUTES.HELP, icon: IMG_PATH.NAVBAR_INFO },
        ]
      )
      : menuItems.push(
        ...[
          { id: 3, label: t(TRANSLATIONS.LIVE_TV), route: ROUTES.LIVE, icon: '' },
          { id: 4, label: 'search', route: ROUTES.SEARCH, icon: IMG_PATH.NAVBAR_SEARCH },
          { id: 5, label: 'user', route: ROUTES.ACC, icon: IMG_PATH.NAVBAR_USER },
          {
            id: 6,
            label: 'settings',
            route: ROUTES.SETTINGS,
            icon: IMG_PATH.NAVBAR_SETTINGS,
          },
          { id: 7, label: 'terms', route: ROUTES.HELP, icon: IMG_PATH.NAVBAR_INFO },
        ]
      );

    this._menuItemRoutes = menuItems.map((item) => item.route);

    this._sidebarLength = menuItems.length;

    this._Column.patch({
      props: {
        items: menuItems.map((item) => {
          return {
            type: SidebarItem,
            collision: true,
            flexItem: {
              // marginLeft: 5,
              // marginRight: 5,
            },
            w: this._visibleSport ? (item.id < 5 ? 220 : 50) : item.id < 4 ? 220 : 50,
            h: 60,
            props: {
              selected: false,
              index: item.id,
              data: item,
              extraItemSpacing: item.route === ROUTES.LIVE ? (this._visibleSport ? 70 : 280) : 20,
            },
          };
        }),
      },
    });
  }

  _setSelected(index) {
    this._Column.Items.children.forEach((item, i) => {
      item.patch({
        props: {
          selected: i === index,
        },
      });
    });
  }

  $menuHovering(hovering) {
    this._hovering = hovering;
  }

  $changePage(index) {
    const route = this._menuItemRoutes[index];
    this._setSelected(index);
    this._index = index;

    if (route) {
      Router.navigate(route);
    }
  }

  _getFocused() {
    return this._Column;
  }

  _handleHover() {
    if (!Router.isNavigating()) {
      Router.focusWidget(ROUTES.MENU_WIDGET);
    }
    this._Column._focus();
  }

  _handleUnhover() {
    if (!Router.isNavigating()) {
      Router.focusPage();
    }
  }
}
