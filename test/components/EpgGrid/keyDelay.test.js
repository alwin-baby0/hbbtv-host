import EpgGrid from 'src/components/EpgGrid/EpgGrid.js';
import { KEY_DELAYS_MS } from 'src/constants/globalConstants';

// The Live TV grid's key delays (KEY_DELAYS_MS): Up / Down within VERTICAL of the last accepted one are
// dropped, Left / Right within HORIZONTAL, each with its own timer. Run on a stand-in with a fake grid.
const create = () => {
  const grid = { moves: [] };
  ['up', 'down', 'left', 'right'].forEach((d) => {
    grid[d] = () => {
      grid.moves.push(d);
      return { moved: true };
    };
  });
  const epg = Object.create(EpgGrid.prototype);
  Object.assign(epg, {
    _grid: grid,
    _settings: { keysBlocked: () => false },
    _lastVerticalAt: -Infinity,
    _lastHorizontalAt: -Infinity,
    _afterMove: jest.fn(),
  });
  return { epg, grid };
};

describe('EpgGrid key delays', () => {
  let now;
  beforeEach(() => {
    now = 50000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
  });
  afterEach(() => jest.restoreAllMocks());

  it('Up / Down: KEY_DELAYS_MS.VERTICAL', () => {
    const { epg, grid } = create();
    epg._move('down');
    now += KEY_DELAYS_MS.VERTICAL - 1;
    expect(epg._move('down')).toBe(true); // dropped
    now += 1;
    epg._move('up');
    expect(grid.moves).toEqual(['down', 'up']);
  });

  it('Left / Right: KEY_DELAYS_MS.HORIZONTAL, with their own timer', () => {
    const { epg, grid } = create();
    epg._move('down');
    epg._move('right'); // not held back by the Down
    now += KEY_DELAYS_MS.HORIZONTAL - 1;
    epg._move('right');
    now += 1;
    epg._move('left');
    expect(grid.moves).toEqual(['down', 'right', 'left']);
  });
});
