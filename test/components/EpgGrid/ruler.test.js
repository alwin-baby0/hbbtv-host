import { labelText, labelTimes, thumbX } from 'src/components/EpgGrid/ruler.js';

const at = (h, m = 0) => new Date(2026, 11, 2, h, m).getTime();

describe('labelTimes', () => {
  it('every 30 minutes on the local clock, from the first step at or after `from`', () => {
    expect(labelTimes(at(18, 10), at(19, 40))).toEqual([at(18, 30), at(19), at(19, 30)]);
  });

  it('includes both ends when they are on a step', () => {
    expect(labelTimes(at(18), at(19))).toEqual([at(18), at(18, 30), at(19)]);
  });

  it('nothing when the range has no step', () => {
    expect(labelTimes(at(18, 5), at(18, 20))).toEqual([]);
  });
});

describe('labelText', () => {
  it('the hour without a leading zero, minutes with', () => {
    expect(labelText(at(9, 30))).toBe('9:30');
    expect(labelText(at(18))).toBe('18:00');
    expect(labelText(at(0))).toBe('0:00');
  });
});

describe('thumbX', () => {
  it('how far the view is through the loaded range, over the track', () => {
    expect(thumbX(500, 0, 1000)).toBe(807.5);
  });

  it('kept inside the track', () => {
    expect(thumbX(-100, 0, 1000)).toBe(0);
    expect(thumbX(990, 0, 1000)).toBe(1615 - 180);
  });

  it('0 without a range', () => {
    expect(thumbX(10, 0, 0)).toBe(0);
    expect(thumbX(10, Infinity, -Infinity)).toBe(0);
  });
});
