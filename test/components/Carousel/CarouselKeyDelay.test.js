import Carousel from 'src/components/Carousel/Carousel.js';

// A carousel's keyDelay: Left / Right sooner than it after the last one let through are taken without
// moving (one timer for both). Run on a stand-in whose moves are counted.
const carousel = (keyDelay) => {
  const c = Object.create(Carousel.prototype);
  c.keyDelay = keyDelay;
  c.moves = [];
  c.previous = () => c.moves.push('left') && true;
  c.next = () => c.moves.push('right') && true;
  return c;
};

describe('Carousel key delay', () => {
  let now;
  beforeEach(() => {
    now = 10000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
  });
  afterEach(() => jest.restoreAllMocks());

  it('drops Left / Right within the delay, one timer for both', () => {
    const c = carousel(200);
    expect(c._handleRight()).toBe(true);
    now += 199;
    expect(c._handleLeft()).toBe(true); // taken, no move
    now += 1;
    c._handleLeft();
    now += 50;
    c._handleRight(); // dropped
    expect(c.moves).toEqual(['right', 'left']);
  });

  it('no delay by default', () => {
    const c = carousel(0);
    c._handleRight();
    c._handleRight();
    expect(c.moves).toEqual(['right', 'right']);
  });
});
