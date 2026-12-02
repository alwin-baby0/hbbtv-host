import { Lightning } from '@lightningjs/sdk';

// Where wedotv's banner row (a HorizontalContainer with one BannerRailItem) draws its image: 10px in
// like the other rows' cards, 30px down (card margin 10 + image centred in the 300px card), 1760 × 260.
// The old row takes 320px in the column (the 300px card and its 10px margins; measured on screen,
// 2 Dec 2026), so the rows around it stay where they were.
const IMAGE_X = 10;
const IMAGE_Y = 30;
const IMAGE_W = 1760;
const IMAGE_H = 260;
const ROW_W = IMAGE_X + IMAGE_W;
const ROW_H = 320;
const RADIUS = 6;

/**
 * A banner stripe (an ad or promotion image) in a page's column of rows: one image, nothing else.
 * Not focusable: VerticalContainer skips rows with `isBanner` on Up / Down, and Enter does nothing
 * (as wedotv's banner card). No flex, no Image component: the image is drawn from its texture with
 * rounded corners; nothing is drawn while it loads or if it fails.
 *
 * props: { imageSrc }
 */
export default class BannerRow extends Lightning.Component {
  // Rail interface: VerticalContainer skips banner rows
  isBanner = true;

  static _template() {
    return {
      w: ROW_W,
      h: ROW_H,
      Image: {
        x: IMAGE_X,
        y: IMAGE_Y,
        w: IMAGE_W,
        h: IMAGE_H,
        shader: { type: Lightning.shaders.RoundedRectangle, radius: RADIUS },
      },
    };
  }

  set props({ imageSrc } = {}) {
    this.tag('Image').src = imageSrc || undefined;
  }
}
