import { SimpleRailItem } from 'src/Models/SimpleRailItem.js';

const posters = {
  landscape: { 360: 'https://img/landscape-360.jpg' },
  poster: { 360: 'https://img/poster-360.jpg' },
  thumbnail: { 180: 'https://img/thumb-180.jpg' },
};
const channel = (images) =>
  new SimpleRailItem({ id: 'c1', title: 'Channel', type: 'channel', images });

describe('SimpleRailItem images', () => {
  it('reads the posters from an images object', () => {
    const item = channel(posters);
    expect(item.getLandscapePoster('360').src).toBe('https://img/landscape-360.jpg');
    expect(item.getPortraitPoster('360').src).toBe('https://img/poster-360.jpg');
  });

  it('reads them the same from an array whose first element is that object (Live TV rails on Home)', () => {
    const item = channel([posters]);
    expect(item.getLandscapePoster('360').src).toBe('https://img/landscape-360.jpg');
    expect(item.getPortraitPoster('360').src).toBe('https://img/poster-360.jpg');
    expect(item.getThumbnailImage('180').src).toBe('https://img/thumb-180.jpg');
  });

  it('an array with only a logo still gives the logo', () => {
    const item = channel([{ applicaster_logo: 'https://img/logo.png' }]);
    expect(item.getLandscapePoster('360').src).toBe('https://img/logo.png');
  });

  it('no images: nothing', () => {
    expect(channel(undefined).getLandscapePoster('360').src).toBeUndefined();
    expect(channel([]).getLandscapePoster('360').src).toBeUndefined();
  });
});
