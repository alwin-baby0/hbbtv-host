import { Lightning } from '@lightningjs/sdk';
import { FocusCard } from '../Carousel/index.js';

const RADIUS = 12;
const PADDING = 24; // text inset from the card's sides
const OUTLINE = 2;
// wedotv's dark blue-grey (the Live TV cards' colours, darker), lit from the top left: corner colours
// upper left, upper right, bottom left, bottom right
const GRADIENT = { ul: 0xff363a50, ur: 0xff2a2d40, bl: 0xff1e2030, br: 0xff13141e };
// A soft light fading down over the card, and a fine edge
const SHEEN_TOP = 0x17ffffff;
const SHEEN_BOTTOM = 0x00ffffff;
const OUTLINE_COLOR = 0x1cffffff;
const TEXT = { fontFace: 'Montserrat-SemiBold', fontSize: 34, lineHeight: 42 };

/**
 * A category (genre) as a carousel card: the title on a gradient, no image.
 *
 * Cheap on purpose:
 * - The background is one white rounded rectangle tinted by four corner colours. Lightning shares a
 *   canvas texture by its settings, so every category card uses the same one (the sheen too): one
 *   upload for all, no shader, no image. The outline is a second shared texture.
 * - The title is one text of up to two lines, centred by its anchor (mountX / mountY 0.5): one line
 *   or two, no measuring, no texture-loaded callback, no second layout. It is set once per item and
 *   never changes on focus.
 */
export default class CategoryCard extends FocusCard {
  get cardRadius() {
    return RADIUS;
  }

  static _template() {
    return {
      Fill: {
        x: -1,
        y: -1,
        colorUl: GRADIENT.ul,
        colorUr: GRADIENT.ur,
        colorBl: GRADIENT.bl,
        colorBr: GRADIENT.br,
      },
      Sheen: { x: -1, y: -1, colorTop: SHEEN_TOP, colorBottom: SHEEN_BOTTOM },
      Outline: { x: -OUTLINE / 2 - 1, y: -OUTLINE / 2 - 1, color: OUTLINE_COLOR },
      Label: {
        mountX: 0.5,
        mountY: 0.5,
        text: {
          text: '',
          ...TEXT,
          textAlign: 'center',
          maxLines: 2,
          maxLinesSuffix: '…',
          textColor: 0xffffffff,
        },
      },
    };
  }

  _init() {
    super._init();
    const { w, h } = this;
    // getRoundRect draws its shape 1 px (+ half the line) inside its canvas: Fill and Sheen sit 1 px
    // up and left, and the outline's line is centred on the card's edge
    const fill = Lightning.Tools.getRoundRect(w, h, RADIUS, 0, 0, true, 0xffffffff);
    this.patch({
      Fill: { texture: fill },
      Sheen: { texture: fill },
      Outline: { texture: Lightning.Tools.getRoundRect(w, h, RADIUS, OUTLINE, 0xffffffff, false) },
      Label: { x: w / 2, y: h / 2, text: { wordWrapWidth: w - 2 * PADDING } },
    });
    this._renderTitle();
  }

  set item(item) {
    this._item = item;
    if (this.attached) this._renderTitle();
  }

  get item() {
    return this._item;
  }

  // The name as the old button showed it: title, else the localised genre, else its value
  _renderTitle() {
    const item = this._item;
    this.tag('Label').text.text = item?.title || item?.data?.localised || item?.data?.value || '';
  }
}
