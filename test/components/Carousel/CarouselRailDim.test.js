import CarouselRail from 'src/components/Carousel/CarouselRail.js';

// unfocusedAlpha: the rail (title and cards) is dimmed while it doesn't have focus. Run on a stand-in
// whose setSmooth sets the value at once.
const rail = (unfocusedAlpha) => {
  const r = { alpha: unfocusedAlpha, _unfocusedAlpha: unfocusedAlpha };
  r.setSmooth = (prop, value) => (r[prop] = value);
  r._focus = CarouselRail.prototype._focus;
  r._unfocus = CarouselRail.prototype._unfocus;
  return r;
};

describe('CarouselRail dimming', () => {
  it('opaque while focused, unfocusedAlpha while not', () => {
    const r = rail(0.75);
    r._focus();
    expect(r.alpha).toBe(1);
    r._unfocus();
    expect(r.alpha).toBe(0.75);
  });

  it('not dimmed by default', () => {
    const r = rail(1);
    r._unfocus();
    expect(r.alpha).toBe(1);
  });
});
