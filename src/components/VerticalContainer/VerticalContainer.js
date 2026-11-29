import Lightning from '@lightningjs/sdk/src/Lightning';
import { getClosestElementIndex } from '../../utils/focus';
import { CARD_SIZES, CARD_TYPES, ROUTES } from '../../constants/globalConstants';
import { Router } from '@lightningjs/sdk';

export default class VerticalContainer extends Lightning.Component {
  _props = {
    items: [],
    carryRowPosition: true,
    enableScroll: true,
  };
  _focusedIndex = -1;
  _scrollPosition = 0;

  static _template() {
    return {
      Items: {
        w: (w) => w,
        zIndex: 2,
        flex: {
          direction: 'column',
        },
        visible: true,
      },
    };
  }

  get Items() {
    return this.tag('Items');
  }

  get _focusedIndex() {
    return this._focusedIndex;
  }

  set _focusedIndex(val) {
    this._focusedIndex = val;
  }

  /**
   * @param {{ items: any[]; carryRowPosition: boolean; }} props
   */
  set props(props) {
    let { items, railTitle, seasonIndex, episodeIndex, ...rest } = props;
    this._props = { ...this._props, ...rest };

    if (railTitle && railTitle !== '') {
      const { h } = rest;
      this.patch({
        h: h + 95,
        Title: {
          x: 9,
          y: 10,
          h: 55,
          text: {
            text: railTitle,
            fontFace: 'Montserrat-Bold',
            fontSize: 32,
            lineHeight: 39,
          },
        },
      });
    } else {
      this.patch({
        ...(this.ref === 'Channels' && { h: 360 }),
        Title: undefined,
        ...(this._props.h && { h: this._props.h }),
      });
    }

    if (items !== this._props.items) {
      items &&
        items[0]?.type?.name === 'HorizontalContainer' &&
        (items = items.map((item) => {
          return {
            ...item,
            props: {
              ...item.props,
              parentState: this._props.parentState,
            },
          };
        }));
      this._props = { ...this._props, items };

      this._focusedIndex = -1;
      this.Items.y = 0;
      this.Items.visible = true;

      this.Items.childList.clear();
      if (items?.length > 0) {
        this.Items.childList.a(items);

        this.stage.update();
      }

      this._focusedIndex = items && items.length > 0 ? 0 : -1;
      this._scrollPosition = 0;
    }

    if ((!items || !items.length) && this.ref !== 'EPGData') {
      this.patch({
        h: 95,
        Items: { h: 0, visible: false },
      });
    }

    if (seasonIndex) {
      this._focusedIndex = 0;
      if (episodeIndex && episodeIndex !== -1) {
        // Opened on an episode. HorizontalContainer: set its index directly, as before; carousel
        // rows go through the rail interface.
        const row = this.Items.children[this._focusedIndex];
        if (row._setFocusedIndex) row._focusedIndex = episodeIndex;
        else row.focusOn(episodeIndex);
      }
    }

    if (props.hasSelectedLanguage && props.customLanguageIndex !== undefined) {
      this._focusedIndex = props.customLanguageIndex
    }
  }

  _getFocused() {
    this.fireAncestors('$verticalContainerIndexChange', this._focusedIndex);
    return this.Items?.children?.[this._focusedIndex];
  }

  throttle(func, limit) {
    let inThrottle;
    return function () {
      const args = arguments;
      const context = this;
      if (!inThrottle) {
        func.apply(context, args);
        inThrottle = true;
        setTimeout(() => (inThrottle = false), limit);
      }
    };
  }

  handleDownEPG = this.throttle(() => {
    const { items } = this._props;

    if (this._focusedIndex < items.length - 1) {
      this._handleCarryFocus(this._focusedIndex, this._focusedIndex + 1);
      this._reCalibrateScroll(this._focusedIndex, this._focusedIndex + 1);
      this._focusedIndex += 1;
      this.fireAncestors('$verticalContainerIndexChange', this._focusedIndex);
    } else {
      return false;
    }
    return true;
  }, 250);

  _handleScroll(event) {
    if (window.Didomi && window.didomiVisible) {
      return true;
    }

    if (this.hasFocus()) {
      if (event.deltaY > 0) {
        const { items } = this._props;
        if (items && items[0]?.channelId) {
          return this.handleDownEPG();
        } else {
          return this.handleDown();
        }
      } else if (event.deltaY < 0) {
        if (this._focusedIndex === 0) {
          this.fireAncestors('$setStateOnScroll', 'Hero');
        } else {
          return this.handleUp();
        }
      }
    }
  }

  _handleBack() {
    const heroRoutes = [ROUTES.HOME, `${ROUTES.VOD}/:vodType`]
    if (heroRoutes.includes(Router.getActiveRoute())) {
      this._focusedIndex = 0;
      this._scrollPosition = 0;
      this.Items.y = this._scrollPosition
      this.fireAncestors('$verticalContainerIndexChange', this._focusedIndex);
    }

    return false
  }

  _handleDown() {
    if (window.Didomi && window.didomiVisible) {
      return true;
    }

    const { items } = this._props;
    if (items && items[0]?.channelId) {
      return this.handleDownEPG();
    } else {
      return this.handleDown();
    }
  }

  handleDown() {
    if (this._focusedIndex < this.Items.children.length - 1) {
      if (this.Items.children[this._focusedIndex + 1].isBanner) {
        this._handleCarryFocus(this._focusedIndex, this._focusedIndex + 2);
        this._reCalibrateScroll(
          this._focusedIndex,
          this._focusedIndex + 2,
          CARD_SIZES.BANNER.height
        );
        this._focusedIndex += 2;
        this.fireAncestors('$verticalContainerIndexChange', this._focusedIndex);
      } else {
        this._handleCarryFocus(this._focusedIndex, this._focusedIndex + 1);
        this._reCalibrateScroll(this._focusedIndex, this._focusedIndex + 1);
        this._focusedIndex += 1;
        this.fireAncestors('$verticalContainerIndexChange', this._focusedIndex, this.ref);
      }
    } else {
      return false;
    }
    return true;
  }

  handleUpEPG = this.throttle(() => {
    const { items } = this._props;

    if (this._focusedIndex > 0) {
      this._handleCarryFocus(this._focusedIndex, this._focusedIndex - 1);
      this._reCalibrateScroll(this._focusedIndex, this._focusedIndex - 1);
      this._focusedIndex -= 1;
      this.fireAncestors('$verticalContainerIndexChange', this._focusedIndex);
    } else {
      return false;
    }
    return true;
  }, 250);

  handleUp() {
    if (this._focusedIndex > 0) {
      if (this.Items.children[this._focusedIndex - 1].isBanner) {
        this._handleCarryFocus(this._focusedIndex, this._focusedIndex - 2);
        this._reCalibrateScroll(
          this._focusedIndex,
          this._focusedIndex - 2,
          CARD_SIZES.BANNER.height
        );
        this._focusedIndex -= 2;
        this.fireAncestors('$verticalContainerIndexChange', this._focusedIndex);
      } else {
        this._handleCarryFocus(this._focusedIndex, this._focusedIndex - 1);
        this._reCalibrateScroll(this._focusedIndex, this._focusedIndex - 1);
        this._focusedIndex -= 1;
        this.fireAncestors('$verticalContainerIndexChange', this._focusedIndex);
      }
    } else {
      return false;
    }
    return true;
  }

  _handleUp() {
    if (window.Didomi && window.didomiVisible) {
      return true;
    }

    const { items } = this._props;
    if (items && items[0]?.channelId) {
      if (this._focusedIndex > 0) return this.handleUpEPG();
      else {
        this.fireAncestors('$verticalContainerIndexChange', this._focusedIndex);
        return false;
      }
    } else {
      return this.handleUp();
    }
  }

  _appendItems(items) {
    items?.forEach((item) => {
      this._props.items.push(item);
      this.Items.childList.a(item);
    });

    this.stage.update();
  }

  _removeLastItems(count) {
    const { items } = this._props;

    if (items.length >= count) {
      // Remove last `count` items from _props.items
      this._props.items.splice(-count, count);

      // Remove last `count` items from the visual container
      for (let i = 0; i < count; i++) {
        this.Items.childList.removeAt(this.Items.children.length - 1);
      }

      this.stage.update();
    }
  }

  _clear() {
    this._props.items = [];
    this.Items.childList.clear();
    this._focusedIndex = 0;
    this._scrollPosition = 0;
    this.Items.y = 0;
    this.stage.update();
  }

  _reCalibrateScroll(oldIndex, newIndex) {
    const { enableScroll } = this._props;
    if (!enableScroll) return;

    this.stage.update();

    const currentFocus = this.Items.children[newIndex];

    if (!currentFocus) {
      return;
    }

    const containerHeight = this.finalH;
    const elementY = currentFocus.finalY;
    const elementH = currentFocus.finalH;

    if (elementY < -this._scrollPosition) {
      // paddingOffset is used to offset first item in each
      // column from the start of the container in EPG-s
      const paddingOffset = newIndex !== 0 ? -50 : 0;
      this._scrollPosition = -elementY - paddingOffset;
    } else if (elementY + elementH > containerHeight - this._scrollPosition) {
      const offset =
        this._props.page === ROUTES.HOME ? 120 : this._props.page === ROUTES.LIVE ? 170 : 20;
      this._scrollPosition = -(elementY + elementH - containerHeight + offset);
    }
    // this.Items.setSmooth('y', this._scrollPosition, {
    //   // delay: 0.025,
    //   duration: 0.3,
    //   timingFunction: 'cubic-bezier(0.25, 0.25, 0.25, 0.25)',
    // })
    this.Items.smooth = { y: this._scrollPosition };

    this.Items.children[oldIndex]?._unfocus();
    this.Items.children[newIndex]?._focus();
  }

  $handleItemHover(index) {
    const oldIndex = this._focusedIndex;
    const newIndex = index;

    if (this.parent.parent.type && this.parent.parent.type.name === 'HorizontalContainer') {
      this.fireAncestors('$handleItemHover', this.parent.children.indexOf(this));
    }

    if (this._focusedIndex !== index) {
      this.Items.children[this._focusedIndex]?._unfocus();
      this._focusedIndex = index;
    }
    if (index === 0) {
      this._scrollPosition = 0;
      this.Items.patch({ y: 0 });
    }
    this.fireAncestors('$verticalContainerIndexChange', index);
    this._reCalibrateScroll(oldIndex, newIndex);
    this.fireAncestors(
      '$handleStateHover',
      this.parent.children.indexOf(this),
      this._props.parentState
    );
  }

  // A card of a carousel rail was hovered: same as a hovered HorizontalContainer row. A carousel
  // rail's cards are (un)focused through the focus path, not by _focus/_unfocus calls on the rail,
  // so the path is updated now (otherwise the previous row's card stays focused until a key press).
  $railHovered(rail) {
    const index = this.Items.children.indexOf(rail);
    if (index < 0) return;
    this.$handleItemHover(index);
    this._refocus();
  }

  // Enter or click on a card of a carousel rail: does what the old card did (its callback, see
  // constructCarouselRail), except while the consent dialog is open, like the old cards
  // A callback that returns a request (episode cards: the ad cues before the player) shows the app's
  // request loader until it's done, and further presses are ignored meanwhile, like LandscapeRailItem.
  $railItemSelected(rail, item, index) {
    if (window.Didomi && window.didomiVisible) return;
    if (this._railItemLoading) return;
    const result = rail.meta?.select?.(item, index);
    if (typeof result?.then !== 'function') return;
    this._railItemLoading = true;
    this.fireAncestors('$setRequestLoaderVisibility', true);
    Promise.resolve(result).finally(() => {
      this._railItemLoading = false;
      this.fireAncestors('$setRequestLoaderVisibility', false);
    });
  }

  /**
   * carry the focus to next container
   * @param {number} oldIndex
   * @param {number} newIndex
   */
  _handleCarryFocus(oldIndex, newIndex, closestElementFunction = getClosestElementIndex) {
    if (this._props.carryRowPosition && this.Items.children.length > 1) {
      const nextRow = this.Items.children[newIndex];
      // Rows that aren't rails (no rail interface) keep their own focus
      if (typeof nextRow?.focusNearestTo === 'function') {
        const previousRow = this.Items.children[oldIndex];
        nextRow.focusNearestTo(previousRow?.focusedCard, closestElementFunction);
      }
    }
  }

  _unfocus() {
    if (this._focusedIndex >= 0 && this._focusedIndex < this.Items.children.length) {
      this.Items.children[this._focusedIndex]?._unfocus();
    }
  }
}
