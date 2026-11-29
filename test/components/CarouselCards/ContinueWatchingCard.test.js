// The card itself needs Lightning; only its progress helper is tested here
jest.mock('src/components/CarouselCards/PosterCard.js', () => ({
  __esModule: true,
  default: class {},
}));
import { watchedShare } from 'src/components/CarouselCards/ContinueWatchingCard.js';

describe('watchedShare', () => {
  it("is position / duration from wedotv's recently-watched format", () => {
    expect(watchedShare({ duration: 3600, progress: { position: 900 } })).toBe(0.25);
  });

  it('is capped at 1', () => {
    expect(watchedShare({ duration: 100, progress: { position: 150 } })).toBe(1);
  });

  it('is null without a position or duration', () => {
    expect(watchedShare({ duration: 3600, progress: { position: 0 } })).toBeNull();
    expect(watchedShare({ duration: 3600 })).toBeNull();
    expect(watchedShare({ duration: 0, progress: { position: 10 } })).toBeNull();
    expect(watchedShare({})).toBeNull();
    expect(watchedShare()).toBeNull();
  });
});
