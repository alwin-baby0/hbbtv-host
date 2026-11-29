import { Lightning } from '@lightningjs/sdk';

const BORDER = 4;
const DEFAULT_FOCUS_SCALE = 1.08;
const DEFAULT_UNFOCUSED_ALPHA = 0.9;
const FADE = { duration: 0.2 };

/**
 * Base for carousel cards: the carousel's focus style and the pointer hook.
 *
 * - Focus: a 4px white border fades in around the card, and the card scales to `focusScale`
 *   (default 1.08; set it in the card's template).
 * - Unfocused cards are dimmed to `unfocusedAlpha` (default 0.9) and become fully opaque on focus.
 *   Lightning applies alpha to each element separately, not to the card as one picture, so layers
 *   that overlap inside a card show through each other while dimmed. Cards avoid that by hiding a
 *   background once an image covers it, or by rendering their content to a texture (`rtt`).
 * - The border follows the card's corners: subclasses set `cardRadius` (default 6, like wedotv cards).
 * - `focusHeight` (default: the card's height) lets a card grow downwards while focused, e.g. to show
 *   more text. The border is drawn at that height; the card grows its own background to match in its
 *   `_focus` / `_unfocus`. The border only shows while focused, so it always has the focused height.
 * - Hover tells the carousel which card is under the pointer.
 *
 * Subclasses that implement `_init` call `super._init()`. The border is added there, after the
 * template's children, so it's drawn on top of the card's content.
 */
export default class FocusCard extends Lightning.Component {
  _focusScale = DEFAULT_FOCUS_SCALE;
  _unfocusedAlpha = DEFAULT_UNFOCUSED_ALPHA;
  _isFocused = false;
  _focusHeight = null;
  // Focus border: colour, line width, and how far it reaches out of the card's edge (the rest of
  // the line lies over the card). Default: a white line fully around the card. An app sets its own
  // in a subclass (wedotv: a red 5px line, 1px out and 4px over the card's edge).
  _borderColor = 0xffffffff;
  _borderWidth = BORDER;
  _borderOutside = BORDER;

  get cardRadius() {
    return 6;
  }

  _init() {
    this.alpha = this._isFocused ? 1 : this._unfocusedAlpha;
    // getRoundRect strokes a path whose top left sits at (width / 2 + 1) inside its texture, with the
    // stroke centred on the path. The path runs (outside - width / 2) outside the card's edge, so
    // the stroke reaches `outside` pixels out and the rest of its width in over the card.
    const offset = -this._borderOutside - 1;
    this.childList.add(
      this.stage.c({
        ref: 'Border',
        x: offset,
        y: offset,
        alpha: this._isFocused ? 1 : 0,
        texture: this._borderTexture(),
      })
    );
  }

  _borderTexture() {
    const width = this._borderWidth;
    const pathOut = this._borderOutside - width / 2;
    return Lightning.Tools.getRoundRect(
      this.w + pathOut * 2,
      this.focusHeight + pathOut * 2,
      Math.max(0, this.cardRadius + pathOut),
      width,
      this._borderColor,
      false
    );
  }

  /** Height of the card while focused (and of its border); the card's height unless set. */
  set focusHeight(value) {
    this._focusHeight = value;
    const border = this.tag('Border');
    if (border) border.texture = this._borderTexture();
  }

  get focusHeight() {
    return this._focusHeight ?? this.h;
  }

  set focusScale(value) {
    this._focusScale = value;
    if (this._isFocused) this.setSmooth('scale', value, FADE);
  }

  get focusScale() {
    return this._focusScale;
  }

  set unfocusedAlpha(value) {
    this._unfocusedAlpha = value;
    if (!this._isFocused) this.setSmooth('alpha', value, FADE);
  }

  get unfocusedAlpha() {
    return this._unfocusedAlpha;
  }

  /**
   * Shows the image at `src` (or none) on `element`. The old image is cleared first: Lightning keeps
   * showing an element's previous texture until a new one has loaded, so a reused card would show
   * its previous item's image meanwhile (noticeable when scrolling fast on a slow network).
   */
  _setImage(element, src) {
    element.texture = null;
    if (src) element.texture = { type: Lightning.textures.ImageTexture, src };
  }

  // Lightning calls this on the hovered card; the carousel focuses it
  _handleHover() {
    this.fireAncestors('$carouselCardHovered', this);
  }

  _focus() {
    this._isFocused = true;
    this.setSmooth('scale', this._focusScale, FADE);
    this.setSmooth('alpha', 1, FADE);
    this.tag('Border')?.setSmooth('alpha', 1, FADE);
  }

  _unfocus() {
    this._isFocused = false;
    this.setSmooth('scale', 1, FADE);
    this.setSmooth('alpha', this._unfocusedAlpha, FADE);
    this.tag('Border')?.setSmooth('alpha', 0, FADE);
  }
}
