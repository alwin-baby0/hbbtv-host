import { Lightning } from '@lightningjs/sdk';
import FocusCard from './FocusCard.js';

// Same corner radius as wedotv cards
const RADIUS = 6;
const GRADIENT_HEIGHT = 120;

/**
 * Default carousel card: poster, title and a focus effect. No `rtt`: each part has the rounded-corner
 * shader itself.
 *
 * Contract with the carousel (custom card types follow it too):
 * - created with `w` and `h`
 * - `item` can be set again at any time (when cards are recycled) and fully replaces what's shown
 * - focus comes through `_focus` / `_unfocus`
 *
 * The focus effect and `focusScale` come from FocusCard.
 */
export default class Card extends FocusCard {
  get cardRadius() {
    return RADIUS;
  }

  static _template() {
    return {
      Background: { rect: true, color: 0xff2a2a35 },
      Poster: {},
      Gradient: { rect: true, colorTop: 0x00000000, colorBottom: 0xe6000000 },
      Title: {
        x: 16,
        mountY: 1,
        text: {
          text: '',
          fontSize: 28,
          textColor: 0xffffffff,
          maxLines: 1,
          maxLinesSuffix: '…',
        },
      },
    };
  }

  _init() {
    super._init();
    const { w, h } = this;
    const shader = { type: Lightning.shaders.RoundedRectangle, radius: RADIUS };
    this.patch({
      Background: { w, h, shader },
      Poster: { w, h, shader },
      Gradient: {
        y: h - GRADIENT_HEIGHT,
        w,
        h: GRADIENT_HEIGHT,
        // Only the bottom corners are rounded, like the card's
        shader: { type: Lightning.shaders.RoundedRectangle, radius: [0, 0, RADIUS, RADIUS] },
      },
      Title: { y: h - 20, text: { wordWrapWidth: w - 32 } },
    });

    // A poster that fails to load leaves the grey background as the placeholder.
    // (It can't be hidden until loaded: Lightning only loads textures of visible elements.)
    const poster = this.tag('Poster');
    poster.on('txError', () => (poster.texture = null));
    // Hide the placeholder under a loaded image, so a dimmed card shows the page through it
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
    const { title = '', image = null } = this._item || {};
    const poster = this.tag('Poster');

    // Placeholder until the (new) image has loaded
    this.tag('Background').visible = true;
    // Scaled to the card, not cropped: the rounded-corner shader needs the image to span the card
    this._setImage(poster, image);
    this.tag('Title').text.text = title || '';
  }
}
