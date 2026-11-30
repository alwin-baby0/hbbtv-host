import CarouselDataSource from 'src/components/Carousel/CarouselDataSource.js';

const items = ['a', 'b', 'c', 'd'];

describe('CarouselDataSource', () => {
  it('returns items for card numbers inside the range', () => {
    const source = new CarouselDataSource(items);
    expect(source.at(0)).toBe('a');
    expect(source.at(3)).toBe('d');
  });

  it('wraps card numbers past the end', () => {
    const source = new CarouselDataSource(items);
    expect(source.at(4)).toBe('a');
    expect(source.at(9)).toBe('b');
  });

  it('wraps negative card numbers', () => {
    const source = new CarouselDataSource(items);
    expect(source.at(-1)).toBe('d');
    expect(source.at(-4)).toBe('a');
    expect(source.at(-5)).toBe('d');
    expect(source.indexOf(-1)).toBe(3);
  });

  it('wraps very large card numbers', () => {
    const source = new CarouselDataSource(items);
    expect(source.indexOf(1_000_000_001)).toBe(1);
    expect(source.indexOf(-1_000_000_001)).toBe(3);
  });

  it('has no items when empty', () => {
    const source = new CarouselDataSource();
    expect(source.isEmpty).toBe(true);
    expect(source.length).toBe(0);
    expect(source.indexOf(5)).toBe(-1);
    expect(source.at(0)).toBeUndefined();
  });

  it('treats anything that is not an array as no items', () => {
    const source = new CarouselDataSource(null);
    expect(source.isEmpty).toBe(true);
    source.setItems({ length: 3 });
    expect(source.isEmpty).toBe(true);
  });

  it('replaces the items on setItems', () => {
    const source = new CarouselDataSource(items);
    source.setItems(['x', 'y']);
    expect(source.length).toBe(2);
    expect(source.at(2)).toBe('x');
    expect(source.items).toEqual(['x', 'y']);
  });

  it('works with a single item', () => {
    const source = new CarouselDataSource(['only']);
    expect(source.at(-7)).toBe('only');
    expect(source.at(42)).toBe('only');
  });

  it('appends items without changing existing indexes', () => {
    const source = new CarouselDataSource(items);
    expect(source.appendItems(['e', 'f'])).toBe(2);
    expect(source.length).toBe(6);
    expect(source.at(0)).toBe('a');
    expect(source.at(5)).toBe('f');
  });

  it('wraps with the new length after appending', () => {
    const source = new CarouselDataSource(items);
    source.appendItems(['e', 'f']);
    expect(source.at(6)).toBe('a');
    expect(source.at(-1)).toBe('f');
  });

  it('ignores appending anything that is not an array', () => {
    const source = new CarouselDataSource(items);
    expect(source.appendItems(null)).toBe(0);
    expect(source.length).toBe(4);
  });

  it("does not change the caller's array when appending", () => {
    const own = ['a', 'b'];
    const source = new CarouselDataSource(own);
    source.appendItems(['c']);
    expect(own).toEqual(['a', 'b']);
  });
});
