import { Lightning } from '@lightningjs/sdk';
import { animate } from '../../utils/appUtils';

const BORDER = 4;
const DEFAULT_FOCUS_SCALE = 1.08;
const DEFAULT_UNFOCUSED_ALPHA = 0.9;
const FADE = { duration: 0.2 };

/**
 * Base for carousel cards: the carousel's focus style and the pointer hook.
 *
 * - Focus: a 4px white border fades in around the card, and the card scales to `focusScale`
 *   (default 1.08; set it in the card's template). With `focusGrow` (px) set instead, the card grows
 *   by that many pixels in width and in height whatever its size (scaleX and scaleY worked out from
 *   its width and its focused height), so every card type grows the same.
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
  // px the focused card grows in width and in height (null: scale by focusScale instead)
  _focusGrow = null;
  _unfocusedAlpha = DEFAULT_UNFOCUSED_ALPHA;
  _isFocused = false;
  _focusHeight = null;
  // Focus border: colour, line width, and how far it reaches out of the card's edge (the rest of
  // the line lies over the card). Default: a white line fully around the card. An app sets its own
  // in a subclass (wedotv: a red 5px line, 1px out and 4px over the card's edge).
  _borderColor = 0xffffffff;
  _borderWidth = BORDER;
  _borderOutside = BORDER;
  // Image shown when a card's image fails to load (see _imageFailed); none by default
  _placeholderSrc = null;
  // Colour of the box shown behind the card's main image (_mainImage) until it has loaded, also when
  // a reused card gets another item; null: none (nothing shows while loading)
  _loadingColor = null;

  get cardRadius() {
    return 6;
  }

  _init() {
    this.alpha = this._isFocused ? 1 : this._unfocusedAlpha;
    if (this._loadingColor != null) this._addLoadingBox();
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

  /**
   * The element of the card's main image, which the loading box (`_loadingColor`) stands in for.
   * Cards that support the box return it; none by default.
   */
  get _mainImage() {
    return null;
  }

  // The loading box: behind everything, with the card's corners. One white rounded rectangle tinted
  // by `color`; Lightning shares canvas textures by their settings, so every card of a size uses the
  // same one (one upload). Hidden while the image is there, so it costs nothing to draw then.
  _addLoadingBox() {
    const { w, h } = this;
    this.childList.addAt(
      this.stage.c({
        ref: 'LoadingBox',
        x: -1,
        y: -1,
        visible: false,
        color: this._loadingColor,
        texture: Lightning.Tools.getRoundRect(w, h, this.cardRadius, 0, 0, true, 0xffffffff),
      }),
      0
    );
    const image = this._mainImage;
    if (image) this._updateLoadingBox(image);
  }

  // Shown while the main image has a texture that hasn't loaded yet, or none at all (no image, or it
  // failed without a placeholder); hidden once it's loaded. A reused card gets here on every new
  // item (_setImage), so the box comes back until the new item's image is in.
  _updateLoadingBox(element) {
    const box = this.tag('LoadingBox');
    if (!box || element !== this._mainImage) return;
    box.visible = !element.texture?.source?.isLoaded();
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
    if (this._isFocused) this._scaleTo(this._focusedScales());
  }

  get focusScale() {
    return this._focusScale;
  }

  set unfocusedAlpha(value) {
    this._unfocusedAlpha = value;
    if (!this._isFocused) animate(this, 'alpha', value, FADE);
  }

  get unfocusedAlpha() {
    return this._unfocusedAlpha;
  }

  /**
   * Shows the image at `src` (or none) on `element`. The old image is cleared first: Lightning keeps
   * showing an element's previous texture until a new one has loaded, so a reused card would show
   * its previous item's image meanwhile (noticeable when scrolling fast on a slow network).
   * A loaded image is kept (marked `permanent`, so Lightning's texture cleanup doesn't free it) for
   * as long as a card shows it, e.g. while the card waits just outside the view, and released as
   * soon as the card shows another item or leaves the stage. Holds are counted per image (Lightning
   * shares one texture source per URL), and an image that was already permanent stays so.
   */
  _setImage(element, src) {
    this._releaseImage(element);
    element.texture = null;
    element.__src = src;
    if (src) element.texture = { type: Lightning.textures.ImageTexture, src };
    this._updateLoadingBox(element);
    if (!src) return;
    if (!element.__holdsImages) {
      element.__holdsImages = true;
      element.on('txLoaded', () => {
        this._holdImage(element);
        this._updateLoadingBox(element);
      });
      element.on('txError', () => this._imageFailed(element));
    }
  }

  // A failed image shows the placeholder image (`_placeholderSrc`, set by an app's card subclass),
  // or nothing; nothing either if the placeholder fails too. All failed cards share its texture.
  _imageFailed(element) {
    const placeholder = this._placeholderSrc;
    if (placeholder && element.__src !== placeholder) {
      element.__src = placeholder;
      element.texture = { type: Lightning.textures.ImageTexture, src: placeholder };
    } else {
      element.texture = null;
    }
  }

  _holdImage(element) {
    const source = element.texture?.source;
    if (!source || element.__heldSource === source) return;
    this._releaseImage(element);
    if (!source.__cardHolds) source.__wasPermanent = source.permanent;
    source.__cardHolds = (source.__cardHolds || 0) + 1;
    source.permanent = true;
    element.__heldSource = source;
    (this._heldElements || (this._heldElements = new Set())).add(element);
  }

  _releaseImage(element) {
    const source = element.__heldSource;
    if (!source) return;
    element.__heldSource = null;
    this._heldElements?.delete(element);
    source.__cardHolds -= 1;
    if (source.__cardHolds <= 0) {
      source.__cardHolds = 0;
      source.permanent = !!source.__wasPermanent;
    }
  }

  // Off the stage (its row or page removed): its images are no longer held
  _detach() {
    this._heldElements?.forEach((element) => this._releaseImage(element));
  }

  // Back on the stage: hold the images it still shows
  _attach() {
    this.childList.forEach((element) => {
      if (element.__holdsImages && element.texture?.source?.isLoaded()) this._holdImage(element);
    });
  }

  // Lightning calls this on the hovered card; the carousel focuses it
  _handleHover() {
    this.fireAncestors('$carouselCardHovered', this);
  }

  // The focused card's scaleX and scaleY: focusGrow px more in each direction, or focusScale
  _focusedScales() {
    const grow = this._focusGrow;
    if (grow == null || !this.w || !this.focusHeight) {
      return { scaleX: this._focusScale, scaleY: this._focusScale };
    }
    return {
      scaleX: (this.w + grow) / this.w,
      scaleY: (this.focusHeight + grow) / this.focusHeight,
    };
  }

  _scaleTo({ scaleX, scaleY }) {
    animate(this, 'scaleX', scaleX, FADE);
    animate(this, 'scaleY', scaleY, FADE);
  }

  _focus() {
    this._isFocused = true;
    this._scaleTo(this._focusedScales());
    animate(this, 'alpha', 1, FADE);
    animate(this.tag('Border'), 'alpha', 1, FADE);
  }

  _unfocus() {
    this._isFocused = false;
    this._scaleTo({ scaleX: 1, scaleY: 1 });
    animate(this, 'alpha', this._unfocusedAlpha, FADE);
    animate(this.tag('Border'), 'alpha', 0, FADE);
  }
}
