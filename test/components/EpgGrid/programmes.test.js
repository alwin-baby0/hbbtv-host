import {
  indexAt,
  liveProgramme,
  nearestIndex,
  parseChannel,
  parseChannels,
  parseProgrammes,
  rangeOverlapping,
} from 'src/components/EpgGrid/programmes.js';

const H = 60 * 60 * 1000;
const p = (id, start, end) => ({ id, title: id, start, end });

// 10:00-11:00, 11:00-12:00, (gap) 13:00-14:00
const day = [p('a', 10 * H, 11 * H), p('b', 11 * H, 12 * H), p('c', 13 * H, 14 * H)];

describe('parseChannels', () => {
  it('reads a list with has_more', () => {
    const data = {
      entry: {
        has_more: true,
        items: [{ id: 1, title: 'One', images: [{ logo: 'l1' }], files: [{ url: 'u1' }] }],
      },
    };
    expect(parseChannels(data)).toEqual({
      channels: [{ id: 1, title: 'One', icon: 'l1', url: 'u1' }],
      hasMore: true,
    });
  });

  it('reads a single channel (channel_id answer)', () => {
    const data = { entry: { id: 7, title: 'Seven', images: [], files: [{ url: 'u7' }] } };
    expect(parseChannels(data)).toEqual({
      channels: [{ id: 7, title: 'Seven', icon: undefined, url: 'u7' }],
      hasMore: false,
    });
  });

  it('copes with no entry', () => {
    expect(parseChannels({})).toEqual({ channels: [], hasMore: false });
    expect(parseChannel({ id: 1 })).toEqual({
      id: 1,
      title: undefined,
      icon: undefined,
      url: undefined,
    });
  });
});

describe('parseProgrammes', () => {
  const item = (id, start, end) => ({
    id,
    title: `T${id}`,
    description: `D${id}`,
    start_timestamp: { ms: start, sec: start / 1000 },
    end_timestamp: { ms: end, sec: end / 1000 },
  });

  it('keeps id, title, summary and times as numbers', () => {
    expect(parseProgrammes({ entry: { items: [item(1, 0, H)] } })).toEqual([
      { id: 1, title: 'T1', summary: 'D1', start: 0, end: H },
    ]);
  });

  it('sorts by start and drops invalid entries', () => {
    const items = [item(2, H, 2 * H), item(1, 0, H), item(3, 5, 5), { id: 4, title: 'x' }];
    expect(parseProgrammes({ entry: { items } }).map((x) => x.id)).toEqual([1, 2]);
  });

  it('gives an empty list for no items', () => {
    expect(parseProgrammes({ entry: {} })).toEqual([]);
    expect(parseProgrammes(undefined)).toEqual([]);
  });
});

describe('indexAt', () => {
  it('finds the programme on air, start included and end excluded', () => {
    expect(indexAt(day, 10 * H)).toBe(0);
    expect(indexAt(day, 11 * H - 1)).toBe(0);
    expect(indexAt(day, 11 * H)).toBe(1);
    expect(indexAt(day, 13.5 * H)).toBe(2);
  });

  it('is -1 in a gap, before the first, after the last and with no programmes', () => {
    expect(indexAt(day, 12.5 * H)).toBe(-1);
    expect(indexAt(day, 9 * H)).toBe(-1);
    expect(indexAt(day, 14 * H)).toBe(-1);
    expect(indexAt([], 10 * H)).toBe(-1);
  });
});

describe('nearestIndex', () => {
  it('is the programme on air when there is one', () => {
    expect(nearestIndex(day, 11.5 * H)).toBe(1);
  });

  it('in a gap, picks the closer of the one that ended and the next one', () => {
    expect(nearestIndex(day, 12.2 * H)).toBe(1);
    expect(nearestIndex(day, 12.8 * H)).toBe(2);
  });

  it('clamps to the first and the last', () => {
    expect(nearestIndex(day, 0)).toBe(0);
    expect(nearestIndex(day, 20 * H)).toBe(2);
    expect(nearestIndex([], 0)).toBe(-1);
  });
});

describe('liveProgramme', () => {
  it('returns the programme on air or null', () => {
    expect(liveProgramme(day, 10.5 * H)).toBe(day[0]);
    expect(liveProgramme(day, 12.5 * H)).toBe(null);
  });
});

describe('rangeOverlapping', () => {
  it('gives the programmes overlapping [from, to)', () => {
    expect(rangeOverlapping(day, 10.5 * H, 11.5 * H)).toEqual([0, 2]);
    expect(rangeOverlapping(day, 11 * H, 13 * H)).toEqual([1, 2]);
    expect(rangeOverlapping(day, 9 * H, 20 * H)).toEqual([0, 3]);
  });

  it('is empty in a gap and outside the data', () => {
    expect(rangeOverlapping(day, 12.2 * H, 12.8 * H)).toEqual([2, 2]);
    expect(rangeOverlapping(day, 0, H)).toEqual([0, 0]);
    expect(rangeOverlapping(day, 15 * H, 16 * H)).toEqual([3, 3]);
    expect(rangeOverlapping([], 0, H)).toEqual([0, 0]);
  });
});
