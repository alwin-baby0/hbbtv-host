// The card itself needs Lightning; only its text helpers are tested here
jest.mock('@lightningjs/sdk', () => ({ Lightning: { Component: class {} } }));
jest.mock('src/components/Carousel/index.js', () => ({ FocusCard: class {} }));
import { episodeMeta, episodeTitle } from 'src/components/CarouselCards/EpisodeCard.js';

describe('episodeTitle', () => {
  it('prefixes padded season and episode numbers', () => {
    expect(episodeTitle({ title: 'Winter Is Coming', season: 1, episode: 1 })).toBe(
      'S01 E01 - Winter Is Coming'
    );
    expect(episodeTitle({ title: 'X', season: 12, episode: 103 })).toBe('S12 E103 - X');
  });

  it('is just the title when a number is missing', () => {
    expect(episodeTitle({ title: 'Special', season: 1, episode: null })).toBe('Special');
    expect(episodeTitle({ title: 'Special' })).toBe('Special');
  });
});

describe('episodeMeta', () => {
  it('joins duration and year', () => {
    expect(episodeMeta({ runtime: 42, year: 2013 })).toBe('42 min | 2013');
  });

  it('shows whichever part exists', () => {
    expect(episodeMeta({ runtime: 42 })).toBe('42 min');
    expect(episodeMeta({ year: 2013 })).toBe('2013');
    expect(episodeMeta({})).toBe('');
  });

  it("prefers wedotv's ready-made duration string", () => {
    expect(episodeMeta({ duration: '1h 2min', runtime: 62, year: 2013 })).toBe('1h 2min | 2013');
  });
});
