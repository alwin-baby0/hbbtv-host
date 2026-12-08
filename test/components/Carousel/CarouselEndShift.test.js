import Carousel from 'src/components/Carousel/Carousel.js';

// Carousel._endShift(firstVisible): how far the cards slide left once a row that doesn't wrap stops
// at its end, so the last card ends where HorizontalContainer put it (the rail's right edge).
// Called on a plain object with what it reads.
const endShift = (
  { length, cardWidth, gap, endWidth, atEnd = true, focus = Infinity },
  firstVisible
) =>
  Carousel.prototype._endShift.call(
    {
      endWidth,
      cardWidth,
      _step: cardWidth + gap,
      _window: { atEnd, focus },
      _dataSource: { length },
    },
    firstVisible
  );

describe('Carousel._endShift', () => {
  it('is 0 without endWidth or before the end', () => {
    expect(endShift({ length: 20, cardWidth: 270, gap: 20, endWidth: null }, 14)).toBe(0);
    expect(
      endShift({ length: 20, cardWidth: 270, gap: 20, endWidth: 1690, atEnd: false }, 10)
    ).toBe(0);
  });

  it('slides left so the last card ends at endWidth (poster rows: 6 cards of 270 + 20)', () => {
    // last card's right edge: 5 × 290 + 270 = 1720, 30 past 1690
    expect(endShift({ length: 20, cardWidth: 270, gap: 20, endWidth: 1690 }, 14)).toBe(30);
  });

  it('slides left at most as far as the row has scrolled', () => {
    expect(endShift({ length: 7, cardWidth: 270, gap: 20, endWidth: 100 }, 1)).toBe(290);
  });

  it('keeps a short row that never scrolled where it is (the Home anomaly)', () => {
    // 5 cards whose last one ends past endWidth, but the row never scrolled (all fit on screen)
    expect(endShift({ length: 5, cardWidth: 270, gap: 20, endWidth: 1000 }, 0)).toBe(0);
    // ...and never slides right of its start either
    expect(endShift({ length: 3, cardWidth: 270, gap: 20, endWidth: 1690 }, 0)).toBe(0);
  });

  it('leaves the room after a last card that ends short of endWidth (landscape rows: 4 of 385 + 20)', () => {
    // last card's right edge: 3 × 405 + 385 = 1600, 150 short of 1750: stays as before
    expect(endShift({ length: 13, cardWidth: 385, gap: 20, endWidth: 1750 }, 9)).toBe(0);
  });

  it('never cuts the focused card: slides the rest once focus moves on (Live TV: 4 of 385 + 30, endWidth 1490)', () => {
    // at the end, last card's right edge: 3 × 415 + 385 = 1630, 140 past 1490
    const row = { length: 12, cardWidth: 385, gap: 30, endWidth: 1490 };
    expect(endShift({ ...row, focus: 8 }, 8)).toBe(0); // the focused card is the first in view
    expect(endShift({ ...row, focus: 9 }, 8)).toBe(140); // focus moved on: the rest of the slide
  });
});
