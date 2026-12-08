import FocusCard from 'src/components/Carousel/FocusCard.js';

// The loading box (_loadingColor): shown behind the main image until it has loaded, again when a
// reused card gets another item, never for an image that's already loaded. Run on a stand-in: the
// card's own methods, with elements that record their texture and listeners.
const element = () => {
  const el = { texture: null, listeners: {} };
  el.on = (event, fn) => (el.listeners[event] = fn);
  return el;
};
const loaded = new Set(); // srcs whose texture source is loaded
const card = () => {
  const poster = element();
  const box = { visible: false };
  const c = Object.create(FocusCard.prototype);
  Object.defineProperty(c, '_mainImage', { get: () => poster });
  // defineProperty: Lightning's Element has a `tag` setter, so plain assignment wouldn't replace it
  Object.defineProperty(c, 'tag', { value: (ref) => (ref === 'LoadingBox' ? box : null) });
  return { c, poster, box };
};

jest.mock('@lightningjs/sdk', () => {
  const actual = jest.requireActual('@lightningjs/sdk');
  return {
    ...actual,
    Lightning: {
      ...actual.Lightning,
      textures: { ImageTexture: 'ImageTexture' },
    },
  };
});

// A texture as Lightning would make it, loaded or not
const show = (c, el, src) => {
  c._setImage(el, src);
  if (el.texture) el.texture = { src, source: { isLoaded: () => loaded.has(src) } };
  c._updateLoadingBox(el);
};

describe('FocusCard loading box', () => {
  beforeEach(() => loaded.clear());

  it('shows until the image loads, then hides', () => {
    const { c, poster, box } = card();
    show(c, poster, 'a.jpg');
    expect(box.visible).toBe(true);
    loaded.add('a.jpg');
    poster.listeners.txLoaded();
    expect(box.visible).toBe(false);
  });

  it('a reused card shows it again until the new item loads', () => {
    const { c, poster, box } = card();
    loaded.add('a.jpg');
    show(c, poster, 'a.jpg');
    expect(box.visible).toBe(false);
    show(c, poster, 'b.jpg'); // the next item, not loaded yet
    expect(box.visible).toBe(true);
  });

  it('never shows for an image that is already loaded (no flash)', () => {
    const { c, poster, box } = card();
    loaded.add('cached.jpg');
    show(c, poster, 'cached.jpg');
    expect(box.visible).toBe(false);
  });

  it('stays for a card with no image', () => {
    const { c, poster, box } = card();
    show(c, poster, '');
    expect(box.visible).toBe(true);
  });

  it('only follows the main image', () => {
    const { c, box } = card();
    show(c, element(), 'other.jpg');
    expect(box.visible).toBe(false);
  });
});
