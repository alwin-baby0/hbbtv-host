const ROUTES_INDEX = {
  home: 0,
  'vod/movies': 1,
  'vod/series': 2,
  'vod/sports': 3,
  'filterPage/movie': 1,
  'filterPage/series': 2,
  live: 4,
  search: 5,
  account: 6,
  settings: 7,
  help: 8,
};

export function getRouteNavbarIndex(route, visibleSport) {
  const indexes = {
    ...ROUTES_INDEX,
    ...(!visibleSport && {
      live: 3,
      search: 4,
      account: 5,
      settings: 6,
      help: 7,
    }),
  };

  !visibleSport && delete indexes['vod/sports'];

  if (!route) return 0;
  // The route without its query and parameters: 'live/123' is Live TV, 'vod/movies?x' Movies
  const parts = route.split('?')[0].split('/');
  for (let n = parts.length; n > 0; n--) {
    const index = indexes[parts.slice(0, n).join('/')];
    if (index !== undefined) return index;
  }
  return 0;
}
