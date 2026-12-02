import { Lightning } from '@lightningjs/sdk';
import { constructRails } from '../utils';
import { useCarousel } from '../utils/carouselRails';
import HorizontalContainer from '../../components/HorizontalContainer/HorizontalContainer';

const isDidomiVisible = () => !!(window.Didomi && window.didomiVisible);

/**
 * One row of the user's own content on My Account (Continue Watching, Favorites), as the page's
 * `UserRecentlyWatched` / `UserFavorites` state focuses it.
 *
 * With items the row is a carousel row (constructRails gives a CarouselRail). Without items (only the
 * "no ..." title) or with the carousel off it is a HorizontalContainer, as before.
 *
 * props: { items: the parsed rail (parseVodUserContentData) or undefined, parentState, railTitle }
 */
export default class UserContentRow extends Lightning.Component {
  _props = {};
  _isCarousel = false;

  static _template() {
    return {
      collision: true,
    };
  }

  get _Row() {
    return this.tag('Row');
  }

  set props(props) {
    this._props = { ...this._props, ...props };
    const { items: rail, parentState, railTitle } = this._props;

    this._isCarousel = !!rail && useCarousel(rail);
    // A new row each time: the row's type can change (carousel / HorizontalContainer)
    this.patch({ Row: undefined });

    if (this._isCarousel) {
      this.patch({ Row: constructRails(rail)[0] });
      return;
    }

    const isEmpty = !rail || !rail.length;
    this.patch({
      Row: {
        collision: true,
        type: HorizontalContainer,
        w: 1450,
        h: isEmpty ? 95 : 320,
        props: {
          items: constructRails(rail),
          parentState,
          railTitle,
          h: isEmpty ? 320 : 0,
        },
      },
    });
  }

  // While the consent dialog is open no key reaches the carousel row (the old row and cards ignored
  // them; the page's own Up / Down / Back do the same)
  _captureKey() {
    return this._isCarousel && isDidomiVisible();
  }

  $handleStateHover() {
    this.fireAncestors(
      '$handleStateHover',
      this.parent.children.indexOf(this),
      this._props.parentState
    );
  }

  // A card of the carousel row was hovered: the page moves its focus to this row
  $railHovered() {
    this.$handleStateHover();
  }

  // Enter or click on a card of the carousel row: what the old card did (its callback, see
  // constructCarouselRail)
  $railItemSelected(rail, item, index) {
    if (isDidomiVisible()) return;
    rail.meta?.select?.(item, index);
  }

  _getFocused() {
    return this._Row;
  }
}
