import FocusCard from 'src/components/Carousel/FocusCard.js';

// focusGrow: the focused card grows by the same px in width and height, whatever its size
// A plain stand-in (Lightning's w / h setters need a real element): the card's own method on it
const card = ({ w, h, grow = null, focusHeight = null, focusScale = 1.08 }) => ({
  w,
  focusHeight: focusHeight ?? h,
  _focusGrow: grow,
  _focusScale: focusScale,
  _focusedScales: FocusCard.prototype._focusedScales,
});

describe('FocusCard focus growth', () => {
  it('grows by focusGrow px in each direction', () => {
    expect(card({ w: 273, h: 375, grow: 15 })._focusedScales()).toEqual({
      scaleX: 288 / 273,
      scaleY: 390 / 375,
    });
  });

  it('uses the focused height for cards that grow while focused (episode cards)', () => {
    expect(card({ w: 425, h: 350, focusHeight: 455, grow: 15 })._focusedScales().scaleY).toBe(
      470 / 455
    );
  });

  it('without focusGrow: focusScale both ways', () => {
    expect(card({ w: 300, h: 200, focusScale: 1.05 })._focusedScales()).toEqual({
      scaleX: 1.05,
      scaleY: 1.05,
    });
  });
});
