import { HomePageService } from 'src/Services/HomePageService/HomePageService.js';

// fetchMoreStripes: a row that fails is skipped and loading still ends after the last row (no restart
// from row 1). Run with the service's requests answered by a stand-in.
const rail = (name) => ({
  data: { entry: { id: name, name, items: [{ id: `${name}-1`, title: 'A', type: 'movie' }] } },
});

describe('HomePageService.fetchMoreStripes', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    HomePageService.resetData();
  });

  it('skips a row whose request fails and keeps the right row ids', async () => {
    jest
      .spyOn(HomePageService, '_request')
      .mockImplementation(({ params }) =>
        params.row === 2
          ? Promise.reject(new Error('down'))
          : Promise.resolve(rail(`row${params.row}`))
      );
    const stripes = await HomePageService.fetchMoreStripes(); // rows 2 and 3
    expect(stripes.map((s) => s.stripeId)).toEqual([3]);
    expect(stripes[0].railTitle).toBe('row3');
  });

  it('a request answered with an error message (no data) is skipped too', async () => {
    jest
      .spyOn(HomePageService, '_request')
      .mockImplementation(({ params }) =>
        Promise.resolve(params.row === 3 ? 'Network Error' : rail(`row${params.row}`))
      );
    const stripes = await HomePageService.fetchMoreStripes();
    expect(stripes.map((s) => s.stripeId)).toEqual([2]);
  });

  it('stops after row 24, also when rows fail', async () => {
    jest.spyOn(HomePageService, '_request').mockRejectedValue(new Error('down'));
    let calls = 0;
    while (HomePageService.hasMore && calls < 50) {
      await HomePageService.fetchMoreStripes();
      calls++;
    }
    expect(HomePageService.hasMore).toBe(false);
    expect(calls).toBe(12); // rows 2..24, two at a time (the last batch has one)
    const rows = HomePageService._request.mock.calls.map(([{ params }]) => params.row);
    expect(Math.max(...rows)).toBe(24);
    expect(rows).not.toContain(1);
  });
});
