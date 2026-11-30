import { Lightning } from '@lightningjs/sdk';
import PosterCard from './PosterCard.js';

// Progress bar colours as in wedotv's ProgressBar on this card: a white track at 60% opacity (its
// bar is 10% taller than the fill) and a solid red (#d01c1f) fill
const BAR_X = 20;
const BAR_FROM_BOTTOM = 24;
const FILL_HEIGHT = 7;
const TRACK_HEIGHT = 8;
const TRACK_COLOR = 0x99ffffff;
const FILL_COLOR = 0xffd01c1f;
// Bottom gradient behind the bar, only when there is progress to show
const GRADIENT_HEIGHT = 90;
// Play icon above the bar, as on wedotv's card: 30 × 30, white at 60%, its bottom 10px above the bar
const PLAY_ICON_SIZE = 30;
const PLAY_ICON_COLOR = 0x99ffffff;
const PLAY_ICON_GAP = 10;
const RADIUS = 6;

/**
 * Watched share (0–1) from an item in wedotv's recently-watched format: `duration` and
 * `progress.position`, both in seconds (as the API returns them, and as wedotv's SimpleRailItem keeps
 * them). null when there is nothing to show.
 */
export const watchedShare = ({ duration, progress } = {}) => {
  const position = progress?.position;
  if (!(duration > 0) || !(position > 0)) return null;
  return Math.min(position / duration, 1);
};

/**
 * wedotv's Continue Watching card (ContinueWatchingRailItem): the poster card (image only, no title,
 * as on wedotv's Home) plus a progress bar for how much has been watched.
 *
 * wedotv shows the bar only in My Account (`enableProgressBar`); this card shows it whenever the item
 * has a position, read from wedotv's recently-watched format (see `watchedShare`), over a bottom
 * gradient that's only there with a bar. With a bar, also a play icon above it when the card has one
 * (`_playIconSrc`, set by an app's card subclass; one shared texture for all cards). Bar and gradient
 * are plain rectangles.
 */
export default class ContinueWatchingCard extends PosterCard {
  // Play icon (an SVG) shown above the progress bar; none by default
  _playIconSrc = null;

  static _template() {
    return {
      ...super._template(),
      Gradient: { rect: true, colorTop: 0x00000000, colorBottom: 0xcc000000, visible: false },
      Track: { rect: true, color: TRACK_COLOR, visible: false },
      Fill: { rect: true, color: FILL_COLOR, visible: false },
      // Last, so it's drawn over the gradient
      PlayIcon: { w: PLAY_ICON_SIZE, h: PLAY_ICON_SIZE, color: PLAY_ICON_COLOR, visible: false },
    };
  }

  _init() {
    const { w, h } = this;
    const trackY = h - BAR_FROM_BOTTOM - TRACK_HEIGHT;
    this.patch({
      Gradient: {
        y: h - GRADIENT_HEIGHT,
        w,
        h: GRADIENT_HEIGHT,
        // Only the bottom corners are rounded, like the card's
        shader: { type: Lightning.shaders.RoundedRectangle, radius: [0, 0, RADIUS, RADIUS] },
      },
      Track: { x: BAR_X, y: trackY, w: w - BAR_X * 2, h: TRACK_HEIGHT },
      Fill: { x: BAR_X, y: trackY + (TRACK_HEIGHT - FILL_HEIGHT) / 2, h: FILL_HEIGHT },
      PlayIcon: {
        x: BAR_X,
        y: trackY - PLAY_ICON_GAP - PLAY_ICON_SIZE,
        // getSvgTexture caches by URL and size, so every card shares one texture
        ...(this._playIconSrc && {
          texture: Lightning.Tools.getSvgTexture(this._playIconSrc, PLAY_ICON_SIZE, PLAY_ICON_SIZE),
        }),
      },
    });
    super._init();
  }

  _render() {
    super._render();
    const share = watchedShare(this._item);
    const show = share !== null;
    this.tag('Gradient').visible = show;
    this.tag('Track').visible = show;
    this.tag('PlayIcon').visible = show && !!this._playIconSrc;
    this.patch({ Fill: { visible: show, w: show ? this.tag('Track').w * share : 0 } });
  }
}
