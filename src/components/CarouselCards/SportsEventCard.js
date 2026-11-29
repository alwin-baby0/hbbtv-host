import { Lightning } from '@lightningjs/sdk';
import { FocusCard } from '../Carousel/index.js';

// Sizes and colours from wedotv's SportsEventsRailItem
const RADIUS = 9;
const IMAGE_RADIUS = 6;
const INSET = 3;
const IMAGE_HEIGHT = 192;
const BADGE_Y = 175;
const BADGE_HEIGHT = 40;
const BADGE_PADDING = 13;
const TITLE_X = INSET + 21;
const TITLE_Y = 213 + 15;
const TITLE_WIDTH = 270;
const BACKGROUND_COLOR = 0xff23273a;
const BADGE_COLOR = 0xffd01c1f;

/** Badge text like wedotv's `dateWithTime`: "date: time", or just the date without a time. */
export const eventDateTime = ({ date, time }) =>
  date && time && time !== '00:00:00' ? `${date}: ${time}` : date || '';

/**
 * wedotv's live sports event card (SportsEventsRailItem): image, a red date/time badge over the
 * image's bottom left, and the title (up to 3 lines) below. Fixed size, whatever the orientation.
 *
 * Reads `item.image`, `title`, `date` and `time`.
 *
 * No Image component, no `rtt` and no flex layout: wedotv sizes the badge with flex; here the badge
 * gets its width once its text has rendered. The card's background is the placeholder while the
 * image loads or if it fails. Fonts as wedotv's: Montserrat SemiBold (badge), Bold (title).
 */
export default class SportsEventCard extends FocusCard {
  get cardRadius() {
    return RADIUS;
  }

  static _template() {
    return {
      Background: { rect: true, color: BACKGROUND_COLOR },
      Image: { x: INSET, y: INSET },
      Badge: {
        x: INSET,
        y: BADGE_Y,
        h: BADGE_HEIGHT,
        rect: true,
        color: BADGE_COLOR,
        // Width set from the text once it has rendered; 0 (nothing drawn) until then. Not hidden:
        // Lightning doesn't render the text of a hidden element, so its width would never come.
        w: 0,
        shader: { type: Lightning.shaders.RoundedRectangle, radius: [0, 4, 4, 0] },
        DateTime: {
          x: BADGE_PADDING,
          y: (BADGE_HEIGHT - 16) / 2,
          text: { text: '', fontFace: 'Montserrat-SemiBold', fontSize: 16, lineHeight: 16 },
        },
      },
      Title: {
        x: TITLE_X,
        y: TITLE_Y,
        text: {
          text: '',
          fontFace: 'Montserrat-Bold',
          fontSize: 20,
          lineHeight: 24,
          wordWrapWidth: TITLE_WIDTH,
          maxLines: 3,
          maxLinesSuffix: '...',
        },
      },
    };
  }

  _init() {
    super._init();
    const { w, h } = this;
    this.patch({
      Background: { w, h, shader: { type: Lightning.shaders.RoundedRectangle, radius: RADIUS } },
      Image: {
        w: w - INSET * 2,
        h: IMAGE_HEIGHT,
        shader: {
          type: Lightning.shaders.RoundedRectangle,
          radius: [IMAGE_RADIUS, IMAGE_RADIUS, 0, 0],
        },
      },
    });

    // A failed image leaves the card's background as the placeholder
    const image = this.tag('Image');
    image.on('txError', () => (image.texture = null));

    // The badge is as wide as its text plus the padding on both sides
    const dateTime = this.tag('DateTime');
    dateTime.on('txLoaded', () => {
      this.tag('Badge').w = dateTime.renderWidth + BADGE_PADDING * 2;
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

  _render() {
    const item = this._item || {};
    this._setImage(this.tag('Image'), item.image);
    const text = eventDateTime(item);
    // No badge until the new text has rendered and set the width (and none without a date)
    this.tag('Badge').w = 0;
    this.tag('DateTime').text.text = text;
    this.tag('Title').text.text = item.title || '';
  }
}
