import { Lightning } from '@lightningjs/sdk';
import { FocusCard } from '../Carousel/index.js';

const RADIUS = 6;

/**
 * wedotv's poster card (PosterRailItem): only the image, filling the card. wedotv doesn't show the
 * title on this card, so neither does this one.
 *
 * Portrait or landscape comes from the size the card is created with (see carouselRails.js), so one
 * component covers both. Reads `item.image`.
 *
 * The image is set directly on a plain element (no Image component) and scaled to the card's size,
 * not cropped, with the rounded-corner shader on it, as wedotv does. (The shader finds the corners
 * from the texture coordinates, so it only works on an image that spans the whole card; with wedotv's
 * CDN images, which come in the card's shape, nothing is stretched.) No `rtt`, to save its texture
 * memory and drawing pass per card.
 *
 * Nothing while the image loads, like wedotv's card (its Image element has no texture until
 * loaded): a placeholder rectangle would be one more shape to draw per loading card, which adds up
 * on slow TVs where many cards load at once while moving through the rails. A card can turn one on
 * with `_loadingColor` (FocusCard's loading box, hidden once the image is in; the hero row does). If
 * the image fails, FocusCard shows the card's placeholder image instead (wedotv's, see
 * carouselRails.js).
 */
export default class PosterCard extends FocusCard {
  get cardRadius() {
    return RADIUS;
  }

  static _template() {
    return {
      Poster: {},
    };
  }

  _init() {
    super._init();
    const { w, h } = this;
    this.patch({
      Poster: { w, h, shader: { type: Lightning.shaders.RoundedRectangle, radius: RADIUS } },
    });

    this._render();
  }

  set item(item) {
    this._item = item;
    if (this.attached) this._render();
  }

  get item() {
    return this._item;
  }

  // The loading box (_loadingColor) stands in for the poster
  get _mainImage() {
    return this.tag('Poster');
  }

  _render() {
    const { image = null } = this._item || {};
    this._setImage(this.tag('Poster'), image);
  }
}
