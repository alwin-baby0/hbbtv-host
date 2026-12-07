import { needsOverlay, overlayBox } from 'src/components/EpgGrid/overlay.js';

const view = { viewLeft: 1000, viewWidth: 1600 }; // the view is x 1000…2600

describe('needsOverlay', () => {
  it('not for a card that fits its text and starts in view', () => {
    expect(needsOverlay({ cardX: 1200, cardW: 400, needW: 300, ...view })).toBe(false);
  });

  it('for a card narrower than its text', () => {
    expect(needsOverlay({ cardX: 1200, cardW: 100, needW: 300, ...view })).toBe(true);
  });

  it('for a card starting left of the view', () => {
    expect(needsOverlay({ cardX: 900, cardW: 800, needW: 300, ...view })).toBe(true);
  });

  it('for a card with less of it in view than its text needs (running off the right edge)', () => {
    expect(needsOverlay({ cardX: 2450, cardW: 400, needW: 300, ...view })).toBe(true);
    expect(needsOverlay({ cardX: 2250, cardW: 400, needW: 300, ...view })).toBe(false);
  });
});

describe('overlayBox', () => {
  it('a narrow card: grows to the right to the width its text needs', () => {
    expect(overlayBox({ cardX: 1200, cardW: 100, needW: 300, ...view })).toEqual({
      x: 1200,
      w: 300,
    });
  });

  it('a narrow card at the right edge: shifted left to stay in view', () => {
    expect(overlayBox({ cardX: 2450, cardW: 100, needW: 300, ...view })).toEqual({
      x: 2300,
      w: 300,
    });
  });

  it('a card starting left of the view: starts at the view left edge, covers the visible part', () => {
    expect(overlayBox({ cardX: 900, cardW: 800, needW: 300, ...view })).toEqual({
      x: 1000,
      w: 700,
    });
  });

  it('a card starting left of the view with little visible: at least the width the text needs', () => {
    expect(overlayBox({ cardX: 700, cardW: 350, needW: 300, ...view })).toEqual({
      x: 1000,
      w: 300,
    });
  });

  it('a card wider than the view (a long live programme): the whole view', () => {
    expect(overlayBox({ cardX: 0, cardW: 5000, needW: 300, ...view })).toEqual({
      x: 1000,
      w: 1600,
    });
  });

  it('text wider than the view: capped at the view width', () => {
    expect(overlayBox({ cardX: 1200, cardW: 100, needW: 2000, ...view })).toEqual({
      x: 1000,
      w: 1600,
    });
  });
});
