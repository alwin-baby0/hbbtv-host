import { Lightning } from '@lightningjs/sdk';
import { FocusCard } from '../Carousel/index.js';

const RADIUS = 6;
const PLACEHOLDER_COLOR = 0xff2a2a35;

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
 * The background shows while the image loads and stays as the placeholder if it fails. Once the
 * image has loaded the background is hidden, so a dimmed card (see FocusCard) shows the page behind
 * the image, not the placeholder.
 */
export default class PosterCard extends FocusCard {
  get cardRadius() {
    return RADIUS;
  }

  static _template() {
    return {
      Background: { rect: true, color: PLACEHOLDER_COLOR },
      Poster: {},
    };
  }

  _init() {
    super._init();
    const { w, h } = this;
    const shader = { type: Lightning.shaders.RoundedRectangle, radius: RADIUS };
    this.patch({
      Background: { w, h, shader },
      Poster: { w, h, shader },
    });

    // A failed image leaves the background as the placeholder.
    // (The poster can't be hidden until loaded: Lightning only loads textures of visible elements.)
    const poster = this.tag('Poster');
    poster.on('txError', () => (poster.texture = null));
    poster.on('txLoaded', () => (this.tag('Background').visible = false));

    this._render();
  }

  set item(item) {
    this._item = item;
    if (this.attached) this._render();
  }

  get item() {
    return this._item;
  }

  _render() {
    const { image = null } = this._item || {};
    // Placeholder until the (new) image has loaded
    this.tag('Background').visible = true;
    this._setImage(this.tag('Poster'), image);
  }
}
