import { TestRenderer } from '@lightningjs/ui-components-test-utils';
import PageScroller from 'src/components/PageScroller/PageScroller.js';
import { KEY_DELAYS_MS } from 'src/constants/globalConstants';

// PageScroller's key, mouse and load-more handling, run on a stand-in for the component: the real
// methods and PageLayout, with a fake Sections layer that records what changed on screen.

const hero = { kind: 'hero', height: 950, template: {} };
const rail = { kind: 'rail', height: 485, template: {} };
const banner = { kind: 'banner', height: 320, template: {} };

// A fake Sections layer: childList.a() makes plain elements; setSmooth records the slides
const fakeLayer = () => {
  const layer = {
    y: 0,
    h: 0,
    children: [],
    slides: [],
    setSmooth(prop, value) {
      layer.slides.push(value + 0); // + 0: -0 (the top, from -scrollY) reads as 0
      layer[prop] = value;
    },
  };
  layer.childList = {
    a: (template) => {
      const element = { ...template, parent: layer, patch: (p) => Object.assign(element, p) };
      layer.children.push(element);
      return element;
    },
    clear: () => {
      layer.children = [];
    },
  };
  return layer;
};

// A scroller set up with the given sections and settings
const create = (sections, settings = {}) => {
  const layer = fakeLayer();
  const scroller = Object.create(PageScroller.prototype);
  // defineProperty: Lightning's Element has a `tag` setter, so plain assignment wouldn't replace it
  Object.defineProperty(scroller, 'tag', { value: () => layer });
  Object.defineProperty(scroller, '_refocus', { value: jest.fn() });
  scroller._construct();
  scroller.setup({ sections, ...settings });
  return { scroller, layer };
};

describe('PageScroller', () => {
  it("builds as a real Lightning component (no clash with Lightning's own fields)", () => {
    const scroller = TestRenderer.create({ Scroller: { type: PageScroller } }).getInstance();
    scroller.setup({ sections: [hero, rail] });
    expect(scroller.sectionCount).toBe(2);
    expect(scroller.focusIndex).toBe(0);
  });

  let now;
  beforeEach(() => {
    now = 10000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
  });
  afterEach(() => jest.restoreAllMocks());

  it('places every section once and jumps to the first placement', () => {
    const { scroller, layer } = create([hero, rail, rail]);
    expect(layer.children.map((c) => c.y)).toEqual([0, 950, 1435]);
    expect(layer.h).toBe(950 + 485 * 2);
    expect(layer.y + 0).toBe(0);
    expect(layer.slides).toEqual([]);
    expect(scroller.focusIndex).toBe(0);
  });

  it('draws only the sections near focus', () => {
    const { layer } = create([hero, rail, rail, rail, rail, rail]);
    expect(layer.children.map((c) => c.visible)).toEqual([true, true, true, false, false, false]);
  });

  it('Down slides the layer so the next section sits at the peek line, and tells the page', () => {
    const onFocus = jest.fn();
    const { scroller, layer } = create([hero, rail, rail], { onFocus });
    expect(scroller._handleDown()).toBe(true);
    // the page moves so the rail sits at the peek line (it jumps there: animations are off by default)
    expect(layer.y).toBe(-(950 - 90));
    expect(onFocus).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ kind: 'rail' }),
      expect.objectContaining({ first: false })
    );
    expect(scroller._refocus).toHaveBeenCalled();
  });

  it('drops Up / Down within KEY_DELAYS_MS.VERTICAL of the last accepted one', () => {
    const { scroller } = create([hero, rail, rail, rail, rail, rail]);
    scroller._handleDown();
    now += KEY_DELAYS_MS.VERTICAL - 1;
    expect(scroller._handleDown()).toBe(true); // dropped, but handled (the page doesn't get it)
    expect(scroller.focusIndex).toBe(1);
    now += 1;
    scroller._handleDown();
    expect(scroller.focusIndex).toBe(2);
  });

  it('leaves Left / Right to the section (the carousel delays them)', () => {
    const { scroller } = create([hero, rail]);
    expect(scroller._captureLeft).toBeUndefined();
    expect(scroller._captureRight).toBeUndefined();
  });

  it('Up from the first section is left to the page (the navbar)', () => {
    const { scroller } = create([hero, rail]);
    expect(scroller._handleUp()).toBe(false);
  });

  it('does nothing while keys are blocked', () => {
    const { scroller } = create([hero, rail], { keysBlocked: () => true });
    expect(scroller._handleDown()).toBe(true);
    expect(scroller.focusIndex).toBe(0);
  });

  it('skips banners', () => {
    const { scroller } = create([hero, banner, rail]);
    scroller._handleDown();
    expect(scroller.focusIndex).toBe(2);
  });

  it('the mouse focuses a section without moving the page, except the first one', () => {
    const { scroller, layer } = create([hero, rail, rail, rail]);
    scroller._handleDown();
    now += 1000;
    scroller.$railHovered(layer.children[2]);
    expect(scroller.focusIndex).toBe(2);
    expect(layer.y).toBe(-860); // the page didn't move
    scroller.$sectionHovered(layer.children[0]);
    expect(scroller.focusIndex).toBe(0);
    expect(layer.y + 0).toBe(0); // back at the top
  });

  it('asks for more sections near the end, once at a time, and adds them at the bottom', async () => {
    let resolve;
    const loadMore = jest.fn(() => new Promise((r) => (resolve = r)));
    const { scroller, layer } = create([hero, rail, rail, rail], { loadMore });
    scroller._handleDown();
    now += KEY_DELAYS_MS.VERTICAL;
    scroller._handleDown();
    expect(loadMore).toHaveBeenCalledTimes(1);
    resolve([rail, rail]);
    await Promise.resolve();
    await Promise.resolve();
    expect(layer.children).toHaveLength(6);
    expect(layer.children[5].y).toBe(950 + 485 * 4);
    expect(scroller.sectionCount).toBe(6);
  });

  it('keeps asking while focus is still near the end once rows arrive, without another key', async () => {
    const resolves = [];
    const loadMore = jest.fn(() => new Promise((r) => resolves.push(r)));
    let more = true;
    const { scroller } = create([hero, rail, rail, rail], { loadMore, hasMore: () => more });
    for (let i = 0; i < 3; i++) {
      scroller._handleDown();
      now += KEY_DELAYS_MS.VERTICAL;
    }
    expect(loadMore).toHaveBeenCalledTimes(1);
    resolves[0]([rail]); // focus on 3 of 0..4: still within 2 of the end
    await new Promise((r) => setTimeout(r));
    expect(loadMore).toHaveBeenCalledTimes(2);
    more = false; // the last rows were asked for
    resolves[1]([rail, rail]);
    await new Promise((r) => setTimeout(r));
    expect(loadMore).toHaveBeenCalledTimes(2);
    expect(scroller.sectionCount).toBe(7);
  });

  it('stops asking when the page asked for nothing (null)', async () => {
    const loadMore = jest.fn(async () => null);
    const { scroller } = create([hero, rail, rail], { loadMore, hasMore: () => true });
    scroller._handleDown();
    await new Promise((r) => setTimeout(r));
    expect(loadMore).toHaveBeenCalledTimes(1);
  });

  it('the last row scrolls like any other while its next rows load, even after the page has asked for its last ones', async () => {
    let resolve;
    const loadMore = jest.fn(() => new Promise((r) => (resolve = r)));
    const { scroller } = create([hero, rail, rail, rail], { loadMore, hasMore: () => false });
    for (let i = 0; i < 3; i++) {
      scroller._handleDown();
      now += KEY_DELAYS_MS.VERTICAL;
    }
    // focus on the last row while its next rows load: at the peek line (90)
    expect(scroller._layout.yOf(3) - scroller._layout.scrollY).toBe(90);
    resolve([]);
    await new Promise((r) => setTimeout(r));
    expect(scroller._loading).toBe(false);
  });

  it('drops rows that finish loading after the page was rebuilt', async () => {
    let resolve;
    const loadMore = jest.fn(() => new Promise((r) => (resolve = r)));
    const { scroller, layer } = create([hero, rail, rail, rail], { loadMore });
    scroller._handleDown();
    now += KEY_DELAYS_MS.VERTICAL;
    scroller._handleDown();
    const oldPage = resolve;
    scroller.setup({ sections: [hero, rail, rail, rail], loadMore });
    oldPage([rail, rail]);
    await Promise.resolve();
    await Promise.resolve();
    expect(layer.children).toHaveLength(4);
    expect(scroller.sectionCount).toBe(4);
    // the new page can load its own rows
    now += KEY_DELAYS_MS.VERTICAL;
    scroller._handleDown();
    now += KEY_DELAYS_MS.VERTICAL;
    scroller._handleDown();
    expect(loadMore).toHaveBeenCalledTimes(2);
  });
});
