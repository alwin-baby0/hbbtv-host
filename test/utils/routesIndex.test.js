import { getRouteNavbarIndex } from 'src/utils/routesIndex.js';

// The menu item of a page's route (hash), with and without the Sport item
describe('getRouteNavbarIndex', () => {
  it('finds the item of every page with the menu', () => {
    expect(getRouteNavbarIndex('home', true)).toBe(0);
    expect(getRouteNavbarIndex('vod/movies', true)).toBe(1);
    expect(getRouteNavbarIndex('vod/series', true)).toBe(2);
    expect(getRouteNavbarIndex('vod/sports', true)).toBe(3);
    expect(getRouteNavbarIndex('live', true)).toBe(4);
    expect(getRouteNavbarIndex('help', true)).toBe(8);
    expect(getRouteNavbarIndex('live', false)).toBe(3);
    expect(getRouteNavbarIndex('help', false)).toBe(7);
  });

  it('a route with a parameter or a query is its page (Live TV with a channel open)', () => {
    expect(getRouteNavbarIndex('live/1234', true)).toBe(4);
    expect(getRouteNavbarIndex('live/1234', false)).toBe(3);
    expect(getRouteNavbarIndex('vod/movies?genre=action', true)).toBe(1);
  });

  it('Home for a route it does not know', () => {
    expect(getRouteNavbarIndex('movie/42', true)).toBe(0);
    expect(getRouteNavbarIndex('', true)).toBe(0);
    expect(getRouteNavbarIndex('vod/sports', false)).toBe(0);
  });
});
