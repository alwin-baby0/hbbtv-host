import { Router } from '@lightningjs/sdk';
import { heroCarouselProps } from 'src/pages/utils/carouselRails';
import { heroSelect, heroTrailerUrl } from 'src/pages/utils/railItems';
import { CATEGORY_TYPES, RAIL_TYPES, ROUTES } from 'src/constants/globalConstants';

const heroItem = (props = {}) => ({
  id: '7',
  type: CATEGORY_TYPES.MOVIE,
  videoUrl: 'video.m3u8',
  trailerUrl: 'trailer.m3u8',
  getLandscapePoster: () => ({ src: 'landscape.jpg' }),
  ...props,
});

describe('heroCarouselProps', () => {
  it('matches the old hero row: 385 × 215 cards, 30 apart, 4 slots, scrolls on every key; wraps once all loaded', () => {
    const items = [heroItem()];
    const props = heroCarouselProps(items, { hasMore: true });
    expect(props).toMatchObject({
      items,
      hasMore: true,
      cardWidth: 385,
      cardHeight: 215,
      gap: 30,
      visibleCount: 4,
      focusMode: 'left',
      infinite: true,
      emptyLeftAtStart: true,
      endWidth: 1745,
    });
  });

  it('shows each item as a poster card with its landscape image at the hero size', () => {
    const card = heroCarouselProps([]).cardConfig(heroItem(), 0);
    expect(card).toMatchObject({ w: 385, h: 215, item: { image: 'landscape.jpg' } });
  });

  it('has no more items to load unless told', () => {
    expect(heroCarouselProps([]).hasMore).toBe(false);
  });
});

describe('heroSelect', () => {
  beforeEach(() => jest.spyOn(Router, 'navigate').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it('opens the details page of a movie, a series and an event', async () => {
    await heroSelect(heroItem());
    await heroSelect(heroItem({ type: CATEGORY_TYPES.SERIE }));
    await heroSelect(heroItem({ type: CATEGORY_TYPES.EVENT }));
    expect(Router.navigate.mock.calls).toEqual([
      [`${ROUTES.MOVIE_DETAILS}/7`],
      [`${ROUTES.SERIES_DETAILS}/7`],
      [`${ROUTES.EVENT_DETAILS}/7`],
    ]);
  });

  it('plays a trailer in the player', async () => {
    await heroSelect(heroItem({ type: CATEGORY_TYPES.TRAILER, duration: 90 }));
    expect(Router.navigate).toHaveBeenCalledWith(ROUTES.PLAYER, {
      videoUrl: 'trailer.m3u8',
      duration: 90,
    });
  });
});

describe('heroTrailerUrl', () => {
  it('is the trailer for trailer items and the video otherwise', () => {
    expect(heroTrailerUrl(heroItem({ type: RAIL_TYPES.TRAILER }))).toBe('trailer.m3u8');
    expect(heroTrailerUrl(heroItem())).toBe('video.m3u8');
  });
});
