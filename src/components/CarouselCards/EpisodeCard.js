import { Lightning } from '@lightningjs/sdk';
import { FocusCard } from '../Carousel/index.js';

// Sizes and colours from wedotv's LandscapeRailItem and CARD_SIZES.LANDSCAPE
const RADIUS = 6;
const FOCUS_HEIGHT = 455;
const IMAGE_HEIGHT = 235;
const TEXT_X = 20;
// Fixed text positions (wedotv's title slot is 60 high, starting 15 below the image)
const TITLE_Y = IMAGE_HEIGHT + 15;
const BELOW_TITLE_Y = TITLE_Y + 60;
const BACKGROUND_COLOR = 0xff1d1e2e;
const SUMMARY_COLOR = 0xffcccccf;
const META_COLOR = 0xff868687;

const pad = (number) => String(number).padStart(2, '0');

/** "S01 E01 - title" like wedotv's episode tiles; just the title when a number is missing. */
export const episodeTitle = ({ title = '', season, episode }) =>
  season && episode ? `S${pad(season)} E${pad(episode)} - ${title}` : title;

/**
 * "42 min | 2013", or whichever part exists. `duration` is a ready-made string (wedotv's
 * `durationString`); `runtime` (minutes) is used when there is none.
 */
export const episodeMeta = ({ duration, runtime, year }) =>
  [duration || (runtime ? `${runtime} min` : ''), year || ''].filter(Boolean).join(' | ');

/**
 * wedotv's episode card (LandscapeRailItem): image at the top, then the title (up to 2 lines) and
 * "duration | year". While focused the card grows from its height to 455 (`focusHeight`) and shows
 * the summary (up to 4 lines) between the two. wedotv grows only the focus border, so its text runs
 * below the card's background; here the background grows too.
 *
 * Reads `item.image`, `title`, `season`, `episode`, `duration` or `runtime`, `year` and `summary`.
 *
 * No Image component, no `rtt` and no flex layout (fixed text positions). The image has the
 * rounded-corner shader itself (top corners) and is scaled to its area. The card's background is the placeholder while it loads or if it fails.
 * Fonts as wedotv's: Montserrat Bold (title), Regular (summary, duration and year).
 */
export default class EpisodeCard extends FocusCard {
  _focusHeight = FOCUS_HEIGHT;

  get cardRadius() {
    return RADIUS;
  }

  static _template() {
    return {
      Background: { rect: true, color: BACKGROUND_COLOR },
      Image: {},
      Title: {
        x: TEXT_X,
        y: TITLE_Y,
        text: {
          text: '',
          fontFace: 'Montserrat-Bold',
          fontSize: 24,
          lineHeight: 25,
          maxLines: 2,
          maxLinesSuffix: '...',
        },
      },
      // Only while focused; its text is rendered on the first focus (Lightning skips hidden textures)
      Summary: {
        x: TEXT_X,
        y: BELOW_TITLE_Y,
        visible: false,
        text: {
          text: '',
          fontFace: 'Montserrat-Regular',
          fontSize: 18,
          lineHeight: 25,
          maxLines: 4,
          maxLinesSuffix: '...',
          textColor: SUMMARY_COLOR,
        },
      },
      Meta: {
        x: TEXT_X,
        y: BELOW_TITLE_Y,
        text: {
          text: '',
          fontFace: 'Montserrat-Regular',
          fontSize: 18,
          lineHeight: 25,
          maxLines: 1,
          textColor: META_COLOR,
        },
      },
    };
  }

  _init() {
    super._init();
    const { w, h } = this;
    const textWidth = w - TEXT_X * 2;
    this.patch({
      Background: {
        w,
        h: this._isFocused ? this.focusHeight : h,
        shader: { type: Lightning.shaders.RoundedRectangle, radius: RADIUS },
      },
      Image: {
        w,
        h: IMAGE_HEIGHT,
        shader: { type: Lightning.shaders.RoundedRectangle, radius: [RADIUS, RADIUS, 0, 0] },
      },
      Title: { text: { wordWrapWidth: textWidth } },
      Summary: { text: { wordWrapWidth: textWidth } },
      Meta: { text: { wordWrapWidth: textWidth } },
    });

    // A failed image leaves the card's background as the placeholder
    const image = this.tag('Image');
    image.on('txError', () => (image.texture = null));

    // "duration | year" moves below the summary once its height is known
    this.tag('Summary').on('txLoaded', () => this._placeMeta());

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
    const item = this._item || {};
    this._setImage(this.tag('Image'), item.image);
    this.patch({
      Title: { text: { text: episodeTitle(item) } },
      Summary: { text: { text: item.summary || '' } },
      Meta: { text: { text: episodeMeta(item) } },
    });
    this._placeMeta();
  }

  // Right below the title, or below the summary while it shows. Fixed positions, no flex layout.
  _placeMeta() {
    const summary = this.tag('Summary');
    const below =
      this._isFocused && this._item?.summary && summary.texture?.source?.w
        ? summary.renderHeight
        : 0;
    this.tag('Meta').y = BELOW_TITLE_Y + below;
  }

  _focus() {
    super._focus();
    this.tag('Background').h = this.focusHeight;
    this.tag('Summary').visible = true;
    this._placeMeta();
  }

  _unfocus() {
    super._unfocus();
    this.tag('Background').h = this.h;
    this.tag('Summary').visible = false;
    this._placeMeta();
  }
}
