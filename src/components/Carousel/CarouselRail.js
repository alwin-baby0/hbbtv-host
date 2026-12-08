import { Lightning } from '@lightningjs/sdk';
import Carousel from './Carousel.js';
import { animate } from '../../utils/appUtils';

const TITLE_HEIGHT = 60;
// How long the rail takes to dim or light up (unfocusedAlpha)
const DIM = { duration: 0.2 };

/**
 * A rail for a page's column of rails: an optional title above a Carousel.
 *
 * props: { railTitle, meta, items, hasMore, ...Carousel settings }. `meta` is any rail information the
 * page needs back in the signals (e.g. { stripeId } or { seasonId }); it is available as `rail.meta`.
 *
 * Rail interface for the column (what a vertical container needs from any rail):
 *   focusIndex, focusOn(index), focusedItem, focusedCard, focusNearestTo(card), isBanner,
 *   h (fixed: title + card height)
 *
 * Signals (via fireAncestors), each with the rail itself first:
 *   $railFocusChanged(rail, item, index), $railItemSelected(rail, item, index),
 *   $railLoadMore(rail, loadedCount) – answer with rail.appendItems(items, { hasMore }),
 *   $railHovered(rail, item, index) – a card of this rail was hovered (the page can focus the rail)
 */
export default class CarouselRail extends Lightning.Component {
  meta = {};
  // Part of the rail interface: a vertical container skips banner rails; a carousel rail never is one
  isBanner = false;

  static _template() {
    return {
      collision: 2,
      Title: {
        visible: false,
        text: { text: '', fontSize: 36, textColor: 0xffffffff },
      },
      Carousel: { type: Carousel },
    };
  }

  get _Carousel() {
    return this.tag('Carousel');
  }

  /**
   * Layout options, so the rail can match an app's other rails:
   * - titleStyle: patched onto the Title element (position, text settings)
   * - titleHeight: space for the title above the cards (default 60)
   * - contentX: x of the first card
   * - contentTop: space above the cards when the rail has no title (default 0)
   * - railHeight: total height (default: title space + card height)
   * - unfocusedAlpha: alpha of the rail (title and cards) while it doesn't have focus (default 1)
   */
  set props({
    railTitle = '',
    meta = {},
    titleStyle = {},
    titleHeight = TITLE_HEIGHT,
    contentX = 0,
    contentTop = 0,
    railHeight,
    unfocusedAlpha = 1,
    ...carouselProps
  } = {}) {
    this.meta = meta;
    this._unfocusedAlpha = unfocusedAlpha;
    this.alpha = this.attached && this.hasFocus() ? 1 : unfocusedAlpha;
    const contentY = railTitle ? titleHeight : contentTop;
    this.patch({
      Title: { ...titleStyle, visible: !!railTitle, text: { ...titleStyle.text, text: railTitle } },
      Carousel: { x: contentX, y: contentY },
    });
    this._Carousel.props = carouselProps;
    this.patch({
      w: contentX + this._Carousel.w,
      h: railHeight ?? contentY + this._Carousel.cardHeight,
    });
  }

  // Rail interface

  get focusIndex() {
    return this._Carousel.focusIndex;
  }

  focusOn(index) {
    this._Carousel.focusOn(index);
  }

  get focusedItem() {
    const { items, focusIndex } = this._Carousel;
    return focusIndex >= 0 ? items[focusIndex] : undefined;
  }

  /** The focused card component (the app's own card when cardConfig is used, not its RailCard). */
  get focusedCard() {
    const card = this._Carousel._getFocused();
    return card?._child || card;
  }

  /**
   * Focuses the visible card nearest to a card of another row (moving up or down keeps the
   * position). The second argument (a container's own search function) isn't needed here.
   */
  focusNearestTo(card) {
    if (!card) return;
    const [x] = card.core.getAbsoluteCoords(0, 0);
    this._Carousel.focusNearestX(x + card.finalW / 2);
  }

  // Data

  appendItems(items, options) {
    this._Carousel.appendItems(items, options);
  }

  get items() {
    return this._Carousel.items;
  }

  get hasMore() {
    return this._Carousel.hasMore;
  }

  get isInfinite() {
    return this._Carousel.isInfinite;
  }

  get elementCount() {
    return this._Carousel.elementCount;
  }

  // Carousel signals → rail signals

  $carouselFocusChanged(item, index) {
    this.fireAncestors('$railFocusChanged', this, item, index);
  }

  $carouselItemSelected(item, index) {
    this.fireAncestors('$railItemSelected', this, item, index);
  }

  $carouselHovered(item, index) {
    this.fireAncestors('$railHovered', this, item, index);
  }

  $carouselLoadMore(loadedCount) {
    this.fireAncestors('$railLoadMore', this, loadedCount);
  }

  _getFocused() {
    return this._Carousel;
  }

  // Dimmed while unfocused (unfocusedAlpha), title and cards together: one alpha on the rail, which
  // Lightning applies to everything in it as it draws (no texture redrawn); fades in DIM, at once
  // with animations off
  _focus() {
    if (this._unfocusedAlpha !== 1) animate(this, 'alpha', 1, DIM);
  }

  _unfocus() {
    if (this._unfocusedAlpha !== 1) animate(this, 'alpha', this._unfocusedAlpha, DIM);
  }
}
