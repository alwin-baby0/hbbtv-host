// Which image size to load for a card or a background.
//
// wedotv's image server has every image in a few sizes, named by height (/180/, /270/ ... /1080/);
// the width follows the image's shape (landscape 16:9, portrait 2:3). A texture costs width x height
// x 4 bytes of GPU memory whatever size it's shown at, so loading a bigger image than the screen
// shows only costs memory.
//
// The app lays out at 1080p and Lightning scales that to the screen (2/3 on a 720p HbbTV set), so an
// element 215 high shows 143 real pixels there. fitImageSize picks the smallest size that covers
// that, allowing 5% of upscaling (invisible), and never more than `max` (the size the app loaded
// before, so no image gets bigger than it was).
//
// Cheap on purpose: these run once per card while a rail's data is built (not per frame or per key).
// fitImageSize is worked out once per (height, max) and then looked up; imageBySize is one pass over
// a list of at most 7 entries, without creating arrays.
import { getDeviceStageProps } from './device';

/** The heights the image server has, smallest first */
export const IMAGE_HEIGHTS = ['180', '270', '360', '480', '576', '720', '1080'];

// Up to 5% upscaling is accepted (e.g. 576 for 589 real pixels)
const UPSCALE_ALLOWED = 0.95;

let scale = null;
const fitted = new Map(); // `${displayHeight}|${max}` -> size

// How much Lightning scales the 1080p layout on this screen (read once: it doesn't change)
const stageScale = () => {
  if (scale === null) scale = getDeviceStageProps().precision || 1;
  return scale;
};

/**
 * The image size (a height from IMAGE_HEIGHTS) for an element of this height in the 1080p layout.
 * @param {number} displayHeight the element's height in the layout, px
 * @param {string} [max] the largest size to use
 * @returns {string}
 */
export const fitImageSize = (displayHeight, max = '1080') => {
  const cacheKey = `${displayHeight}|${max}`;
  let size = fitted.get(cacheKey);
  if (size === undefined) {
    const needed = displayHeight * stageScale() * UPSCALE_ALLOWED;
    const fit = IMAGE_HEIGHTS.find((height) => Number(height) >= needed) || '1080';
    size = Number(fit) <= Number(max) ? fit : max;
    fitted.set(cacheKey, size);
  }
  return size;
};

// Full-screen background images are 883 high.
// The hero has always shown its background at 360 (640x360): the hero carousel puts that in before
// the larger one GalleryItem asks for loads, so it stays at 360 (no image gets bigger).
// The movie page loaded 1080 (1920x1080, 8.3 MB): now enough for this screen, at most 720 (1280x720).
const BACKGROUND_HEIGHT = 883;

/** The size of the hero's background image */
export const heroBackgroundSize = () => fitImageSize(BACKGROUND_HEIGHT, '360');

/** The size of the movie page's background image */
export const pageBackgroundSize = () => fitImageSize(BACKGROUND_HEIGHT, '720');

// The height at the end of a model's image key ('poster_landscape_360' -> 360)
const heightOf = (key) => Number(key.slice(key.lastIndexOf('_') + 1));

/**
 * One image from a model's list ({ key: 'poster_landscape_360', src }) by size: that size, else the
 * nearest larger one, else the largest there is. undefined if the list is empty or no size is given.
 * @param {Array<{key: string, src: string}>} images
 * @param {string} size a height from IMAGE_HEIGHTS
 */
export const imageBySize = (images, size) => {
  if (!images || !images.length || !size) return undefined;
  const wanted = Number(size);
  let larger = null; // the smallest image above the wanted size
  let largerHeight = Infinity;
  let largest = null;
  let largestHeight = -1;
  for (let i = 0; i < images.length; i++) {
    const image = images[i];
    if (!image) continue;
    const height = heightOf(image.key);
    if (height === wanted) return image;
    if (height > wanted && height < largerHeight) {
      larger = image;
      largerHeight = height;
    }
    if (height > largestHeight) {
      largest = image;
      largestHeight = height;
    }
  }
  return larger || largest || undefined;
};

/** For tests: forget the screen scale and sizes worked out so far */
export const resetImageScale = (value = null) => {
  scale = value;
  fitted.clear();
};
