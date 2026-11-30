import { Lightning, Utils } from '@lightningjs/sdk';
import { FocusCard } from '../Carousel/index.js';
import { IMG_PATH, TRANSLATIONS } from '../../constants/globalConstants';
import { t } from '../../utils';

// Layout from wedotv's ViewMoreRailItem: an 80×80 icon above "View more" (24px), centred
const RADIUS = 6;
const ICON_SIZE = 80;
const TEXT_GAP = 10;
const TEXT_SIZE = 24;
const LINE_HEIGHT = 30;
// Close to wedotv's dark red background image, as a plain gradient
const BACKGROUND_TOP = 0xff3a050c;
const BACKGROUND_BOTTOM = 0xff1a0003;

/** Item type wedotv's parsers give the "view more" item at the end of a rail. */
export const VIEW_MORE_TYPE = 'view-more';

/**
 * wedotv's "View more" card (ViewMoreRailItem): the last card of a rail that has more items. Same
 * size as the rail's other cards.
 *
 * wedotv draws its background from a full-size image (1920×1080 landscape, 720×1080 portrait), which
 * costs several MB of GPU memory per card for a dark red gradient. Here the background is a plain
 * rectangle with a vertical gradient, so no background image at all. The icon (4 KB, wedotv's) is one
 * texture shared by all View More cards. The text is centred by its anchor: no measuring, no flex.
 */
export default class ViewMoreCard extends FocusCard {
  get cardRadius() {
    return RADIUS;
  }

  static _template() {
    return {
      Background: { rect: true, colorTop: BACKGROUND_TOP, colorBottom: BACKGROUND_BOTTOM },
      Icon: { w: ICON_SIZE, h: ICON_SIZE, src: Utils.asset(IMG_PATH.SHOW_MORE_ICON) },
      // Centred on the card by its anchor (mountX 0.5), so its width needn't be known
      Label: {
        mountX: 0.5,
        text: {
          text: t(TRANSLATIONS.VIEW_MORE),
          fontSize: TEXT_SIZE,
          lineHeight: LINE_HEIGHT,
          maxLines: 1,
        },
      },
    };
  }

  _init() {
    super._init();
    const { w, h } = this;
    const top = (h - (ICON_SIZE + TEXT_GAP + LINE_HEIGHT)) / 2;
    this.patch({
      Background: { w, h, shader: { type: Lightning.shaders.RoundedRectangle, radius: RADIUS } },
      Icon: { x: (w - ICON_SIZE) / 2, y: top },
      Label: { x: w / 2, y: top + ICON_SIZE + TEXT_GAP },
    });
  }

  // The card shows the same for every "view more" item; the item only matters to the page (Enter)
  set item(item) {
    this._item = item;
  }

  get item() {
    return this._item;
  }
}
