import {
  heroBackgroundSize,
  pageBackgroundSize,
  fitImageSize,
  imageBySize,
  resetImageScale,
} from 'src/utils/imageSize.js';

// Image sizes: just enough for the element on this screen, never above the given maximum

const list = (kind, heights) =>
  heights.map((h) => ({ key: `poster_${kind}_${h}`, src: `/${h}/${kind}.png` }));
const all = list('landscape', [180, 270, 360, 480, 576, 720, 1080]);

describe('fitImageSize', () => {
  afterEach(() => resetImageScale());

  it('on a 720p screen (2/3): landscape cards 180, posters 270, movie page background 576', () => {
    resetImageScale(2 / 3);
    expect(fitImageSize(215, '360')).toBe('180');
    expect(fitImageSize(375, '360')).toBe('270');
    expect(pageBackgroundSize()).toBe('576');
  });

  it('on a 1080p screen: landscape cards 270, posters stay at 360, movie page background 720', () => {
    resetImageScale(1);
    expect(fitImageSize(215, '360')).toBe('270');
    expect(fitImageSize(375, '360')).toBe('360');
    expect(pageBackgroundSize()).toBe('720');
  });

  it('never goes above the maximum (episode cards keep 180)', () => {
    resetImageScale(1);
    expect(fitImageSize(235, '180')).toBe('180');
  });

  it('the hero background: 720 on a 1080p screen, 576 on a 720p one', () => {
    resetImageScale(1);
    expect(heroBackgroundSize()).toBe('720');
    resetImageScale(2 / 3);
    expect(heroBackgroundSize()).toBe('576');
  });
});

describe('imageBySize', () => {
  it('returns the size asked for', () => {
    expect(imageBySize(all, '270').src).toBe('/270/landscape.png');
    expect(imageBySize(all, '1080').src).toBe('/1080/landscape.png');
  });

  it('a missing size: the nearest larger one, else the largest', () => {
    expect(imageBySize(list('landscape', [180, 360, 720]), '270').src).toBe('/360/landscape.png');
    expect(imageBySize(list('landscape', [180, 360]), '576').src).toBe('/360/landscape.png');
  });

  it('nothing without images or without a size', () => {
    expect(imageBySize([], '360')).toBeUndefined();
    expect(imageBySize(all, undefined)).toBeUndefined();
  });

  it('does not mix up 180 and 1080', () => {
    expect(imageBySize(list('landscape', [1080, 180]), '180').src).toBe('/180/landscape.png');
  });
});
