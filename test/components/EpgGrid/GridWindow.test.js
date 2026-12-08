import GridWindow from 'src/components/EpgGrid/GridWindow.js';

const H = 60 * 60 * 1000;
const NOW = 100.5 * H; // origin = 100 h, so "now" is at x 250 and the view starts at x -500

// Programmes from `from` to `to` hours, `step` hours long, ids "<row>-<start hour>"
const hourly = (row, from = 95, to = 110, step = 1) => {
  const items = [];
  for (let h = from; h < to; h += step)
    items.push({ id: `${row}-${h}`, title: `${row}-${h}`, start: h * H, end: (h + step) * H });
  return items;
};

// 500 px per hour: the numbers below are worked out at that scale (the app's own may differ)
const make = (rows, settings = {}) => {
  const grid = new GridWindow({
    pxPerHour: 500,
    rowCount: () => rows.length,
    programmes: (row) => rows[row],
    now: () => NOW,
    ...settings,
  });
  return grid;
};

const rowsOf = (n) => Array.from({ length: n }, (_, r) => hourly(r));

describe('layout', () => {
  it('places cards by time from a fixed origin, 500 px per hour, 10 px gap', () => {
    const grid = make(rowsOf(1));
    expect(grid.origin).toBe(100 * H);
    expect(grid.xOf(100 * H)).toBe(0);
    expect(grid.card({ start: 101 * H, end: 102 * H })).toEqual({ x: 500, w: 490, slot: 500 });
    expect(grid.rowY(3)).toBe(315);
  });

  it('opens with "now" at x 750 of the view', () => {
    const grid = make(rowsOf(1));
    expect(grid.xOf(NOW) - grid.scrollX).toBe(750);
    expect(grid.scrollY).toBe(0);
  });

  it('needs 9 row slots: 5 rows partly visible at most, plus 2 above and 2 below', () => {
    expect(make(rowsOf(1)).slotCount).toBe(9);
  });
});

describe('window', () => {
  it('visible rows and window rows at the top', () => {
    const grid = make(rowsOf(20));
    expect(grid.visibleRows()).toEqual([0, 3]);
    expect(grid.windowRows()).toEqual([0, 5]);
  });

  it('scrolled down: 2 rows above and below the visible ones', () => {
    const grid = make(rowsOf(20));
    grid.scrollY = 200;
    expect(grid.visibleRows()).toEqual([1, 5]);
    expect(grid.windowRows()).toEqual([0, 7]);
  });

  it('is clamped to the rows there are', () => {
    const grid = make(rowsOf(3));
    expect(grid.visibleRows()).toEqual([0, 2]);
    expect(grid.windowRows()).toEqual([0, 2]);
    expect(make([]).windowRows()).toEqual([0, -1]);
  });

  it('window time: the visible time plus 1 h each side; the programmes overlapping it', () => {
    const grid = make(rowsOf(1));
    const [from, to] = grid.windowTime();
    expect(from).toBe(98 * H);
    expect(to).toBeCloseTo(102.23 * H + H, -5);
    // 98 h … 103 h of the 95…110 h programmes
    expect(grid.windowProgrammes(0)).toEqual([3, 9]);
  });

  it('a row not loaded has no window programmes', () => {
    expect(make([null]).windowProgrammes(0)).toBe(null);
  });
});

describe('enter', () => {
  it('lands on the first row live programme', () => {
    const grid = make(rowsOf(5));
    const result = grid.enter();
    expect(result.moved).toBe(true);
    expect(grid.focus).toMatchObject({ row: 0, id: '0-100' });
  });

  it('skips rows without programmes', () => {
    const grid = make([null, [], hourly(2)]);
    grid.enter();
    expect(grid.focus.row).toBe(2);
  });

  it('hasProgrammes: whether some row can be entered', () => {
    expect(make([null, []]).hasProgrammes()).toBe(false);
    expect(make([null, hourly(1)]).hasProgrammes()).toBe(true);
  });

  it('does not move when no row has programmes', () => {
    const grid = make([null, []]);
    expect(grid.enter().moved).toBe(false);
    expect(grid.focus).toBe(null);
  });
});

describe('Left / Right', () => {
  it('moves along the row and stops at the ends', () => {
    const grid = make([hourly(0, 99, 102)]);
    grid.enter(); // 100 h
    expect(grid.right().moved).toBe(true);
    expect(grid.focus.id).toBe('0-101');
    expect(grid.right().moved).toBe(false);
    grid.left();
    grid.left();
    expect(grid.focus.id).toBe('0-99');
    expect(grid.left().moved).toBe(false);
  });

  it('scrolls a programme in from the right so it ends 20 px in', () => {
    const grid = make(rowsOf(1));
    grid.enter();
    const first = grid.right(); // 101-102 h: x 500…1000, view -500…1115: no scroll
    expect(first.scrolledX).toBe(false);
    grid.right(); // 102-103 h: ends at 1500
    expect(grid.scrollX).toBe(1500 - 1615 + 20);
  });

  it('scrolls a programme in from the left so it starts 50 px in (10 px for the first)', () => {
    const grid = make(rowsOf(1));
    grid.enter();
    grid.left(); // 99-100 h: x -500, at the view's edge: no scroll
    expect(grid.scrollX).toBe(-500);
    grid.left(); // 98 h: x -1000
    expect(grid.scrollX).toBe(-1050);

    const short = make([hourly(0, 99, 102)]);
    short.enter();
    short.scrollX = 0;
    short.left(); // index 0, x -500
    expect(short.scrollX).toBe(-510);
  });

  it('a live programme wider than the view keeps "now" in view, recentring only near an edge', () => {
    // 96-106 h: one programme of 10 h (5000 px)
    const grid = make([[{ id: 'long', start: 96 * H, end: 106 * H }]]);
    grid.enter();
    expect(grid.scrollX).toBe(-500); // "now" at 750: in view, unchanged

    grid.scrollX = 220; // "now" (x 250) 30 px from the left edge
    grid.focus = null;
    grid.enter();
    expect(grid.xOf(NOW) - grid.scrollX).toBe(750);
  });
});

describe('Up / Down, live mode (today)', () => {
  it('lands on the next row live programme', () => {
    const grid = make([hourly(0), hourly(1, 95, 110, 2)]); // row 1: 2-hour programmes
    grid.enter();
    grid.down();
    expect(grid.focus).toMatchObject({ row: 1, id: '1-99' }); // 99-101 h is on air at 100.5 h
  });

  it('from a programme that is not live: the one at the remembered position, not the live one', () => {
    const grid = make(rowsOf(3));
    grid.enter();
    grid.right();
    grid.right();
    grid.right(); // 103 h, scrolled in: view 405…2020
    const result = grid.down();
    expect(grid.focus.id).toBe('1-103');
    expect(result.scrolledX).toBe(false);
  });

  it('from a live programme: the next live one, without scrolling sideways when it starts left of the view', () => {
    const grid = make([hourly(0), [{ id: 'long', start: 97 * H, end: 101 * H }]]); // x -1500…500
    grid.enter();
    const result = grid.down();
    expect(grid.focus.id).toBe('long');
    expect(result.scrolledX).toBe(false);
    expect(grid.scrollX).toBe(-500);
  });

  it('keeps the remembered position across rows (no drift)', () => {
    // row 0 101 h (middle in view 101.49 h); row 1 101-103.5 h (middle in view 101.61 h); row 2 half hours
    const grid = make([
      hourly(0),
      [{ id: 'wide', start: 101 * H, end: 103.5 * H }],
      hourly(2, 95, 110, 0.5),
    ]);
    grid.enter();
    grid.right(); // 101 h
    grid.down();
    expect(grid.focus.id).toBe('wide');
    grid.down();
    expect(grid.focus.id).toBe('2-101'); // at 101.49 h, not 101.5 h (the wide card's middle)
  });

  it('a row with nothing in view: the card is scrolled in, and its position remembered', () => {
    const grid = make([hourly(0), hourly(1, 104, 106)]);
    grid.enter();
    const result = grid.down(); // nearest to now: 104 h, x 2000…2490, out of view
    expect(grid.focus.id).toBe('1-104');
    expect(result.scrolledX).toBe(true);
    expect(grid.scrollX).toBe(2500 - 1615 + 20);
    expect(grid._inView(grid.focusedProgramme())).toBe(true);
  });

  it('without a live programme: the one nearest to the middle of the previous card', () => {
    // row 1 has a gap 100-102 h; previous card 100-101 h (middle 100.5 h): nearest is 99-100 h
    const gap = [...hourly(1, 95, 100), ...hourly(1, 102, 110)];
    const grid = make([hourly(0), gap]);
    grid.enter();
    grid.down();
    expect(grid.focus.id).toBe('1-99');
  });

  it('skips rows without programmes, and stays when none is left', () => {
    const grid = make([hourly(0), null, [], hourly(3), null]);
    grid.enter();
    grid.down();
    expect(grid.focus.row).toBe(3);
    expect(grid.down().moved).toBe(false);
    expect(grid.focus.row).toBe(3);
    grid.up();
    expect(grid.focus.row).toBe(0);
  });

  it('Up from the first row with programmes exits up', () => {
    const grid = make([null, hourly(1), hourly(2)]);
    grid.enter();
    const result = grid.up();
    expect(result.exit).toBe('up');
    expect(result.moved).toBe(false);
    expect(grid.focus.row).toBe(1);
  });

  it('scrolls rows as today: 170 px offset going down, 50 px going up, 0 for row 0', () => {
    const grid = make(rowsOf(10));
    grid.enter();
    grid.down();
    grid.down();
    expect(grid.scrollY).toBe(0); // row 2 (210…315) fits
    const result = grid.down(); // row 3: 315…420 below 360
    expect(grid.scrollY).toBe(420 - 360 + 170);
    expect(result.scrolledY).toBe(true);
    expect(result.rowsChanged).toBe(true);
    grid.up(); // row 2: top 210 < 230
    expect(grid.scrollY).toBe(210 - 50);
    grid.up();
    grid.up(); // row 0
    expect(grid.scrollY).toBe(0);
  });

  it("'fixed': from the 2nd row on, every Up / Down scrolls one row, focus stays on the 2nd row", () => {
    const grid = make(rowsOf(10), { verticalScroll: 'fixed' });
    grid.enter();
    expect(grid.scrollY).toBe(0);
    expect(grid.down().scrolledY).toBe(false); // row 1: the 2nd row, no scroll
    expect(grid.scrollY).toBe(0);
    for (let row = 2; row <= 9; row++) {
      expect(grid.down().scrolledY).toBe(true);
      expect(grid.rowY(grid.focus.row) - grid.scrollY).toBe(105); // on the 2nd row
    }
    expect(grid.scrollY).toBe(8 * 105); // the last row on the 2nd row, space below
    for (let row = 8; row >= 1; row--) {
      expect(grid.up().scrolledY).toBe(true);
      expect(grid.rowY(grid.focus.row) - grid.scrollY).toBe(105);
    }
    expect(grid.up().scrolledY).toBe(false); // row 0, at the top
    expect(grid.scrollY).toBe(0);
  });
});

describe('Up / Down, time mode', () => {
  it('on a live programme: lands on the next live programme, like live mode', () => {
    const grid = make([hourly(0), hourly(1, 95, 110, 2)], { verticalFocus: 'time' });
    grid.enter();
    grid.down();
    expect(grid.focus.id).toBe('1-99');
  });

  it('after scrolling ahead: stays at that time', () => {
    const grid = make(rowsOf(3), { verticalFocus: 'time' });
    grid.enter();
    grid.right();
    grid.right(); // 102 h
    grid.down();
    expect(grid.focus.id).toBe('1-102');
  });

  it('keeps the time across a long programme', () => {
    const long = [
      ...hourly(1, 95, 98),
      { id: 'long', start: 98 * H, end: 104 * H },
      ...hourly(1, 104, 110),
    ];
    const grid = make([hourly(0), long, hourly(2)], { verticalFocus: 'time' });
    grid.enter();
    grid.right();
    grid.right(); // 102 h
    grid.down();
    expect(grid.focus.id).toBe('long');
    grid.down();
    expect(grid.focus.id).toBe('2-102');
  });

  it('a programme starting left of the view: the time is the view left edge', () => {
    const grid = make(rowsOf(2), { verticalFocus: 'time' });
    grid.enter();
    grid.left(); // 99 h, at the left edge (x -500): view starts at 99 h
    grid.scrollX = -250; // view now starts at 99.5 h
    grid.right();
    grid.left(); // 99 h again, starts before the view: scroll 50 px in → view starts at 98.9 h
    expect(grid.anchor).toBe(99 * H);
  });

  it('focusing a live programme sets the time back to now', () => {
    const grid = make(rowsOf(2), { verticalFocus: 'time' });
    grid.enter();
    grid.right(); // 101 h
    expect(grid.anchor).toBe(101 * H);
    grid.left(); // live
    expect(grid.anchor).toBe(NOW);
  });

  it('does not scroll sideways for a programme starting left of the view', () => {
    const long = { id: 'long', start: 98 * H, end: 101.5 * H }; // x -1000…750
    const grid = make([hourly(0), [long, ...hourly(1, 101.5, 110)]], { verticalFocus: 'time' });
    grid.enter();
    grid.right(); // 101 h
    const result = grid.down();
    expect(grid.focus.id).toBe('long');
    expect(result.scrolledX).toBe(false);
  });

  it('nothing on air at the time: the nearest programme', () => {
    const gap = [...hourly(1, 95, 101), ...hourly(1, 103, 110)];
    const grid = make([hourly(0), gap], { verticalFocus: 'time' });
    grid.enter();
    grid.right(); // 101 h
    grid.down();
    expect(grid.focus.id).toBe('1-100'); // ended at 101 h, closer than 103 h
  });
});

describe('refreshFocus (new data for the focused row)', () => {
  it('keeps the same programme', () => {
    const rows = [hourly(0)];
    const grid = make(rows);
    grid.enter();
    rows[0] = hourly(0, 98, 110); // refetched: fewer programmes before, same ids
    grid.refreshFocus();
    expect(grid.focus).toMatchObject({ id: '0-100', index: 2 });
  });

  it('falls back to the programme on air at the old one start', () => {
    const rows = [hourly(0)];
    const grid = make(rows);
    grid.enter();
    rows[0] = hourly(0, 95, 110).map((p) => ({ ...p, id: `new-${p.id}` }));
    grid.refreshFocus();
    expect(grid.focus.id).toBe('new-0-100');
  });
});

describe('resume (back into the grid)', () => {
  it('returns to where focus was, without scrolling', () => {
    const grid = make(rowsOf(10));
    grid.enter();
    grid.down();
    grid.down();
    grid.down();
    grid.right();
    const { focus, scrollX, scrollY } = grid;
    const result = grid.resume();
    expect(result.moved).toBe(true);
    expect(result.scrolledX || result.scrolledY || result.rowsChanged).toBe(false);
    expect(grid.focus).toEqual(focus);
    expect([grid.scrollX, grid.scrollY]).toEqual([scrollX, scrollY]);
  });

  it('the programme moved in refetched data: found again by id', () => {
    const rows = rowsOf(3);
    const grid = make(rows);
    grid.enter();
    grid.down();
    rows[1] = hourly(1, 98, 110);
    grid.resume();
    expect(grid.focus).toMatchObject({ row: 1, id: '1-100', index: 2 });
  });

  it('nothing to return to: like enter', () => {
    const grid = make(rowsOf(3));
    grid.resume();
    expect(grid.focus).toMatchObject({ row: 0, id: '0-100' });
  });
});

describe('pointAt / pointAtRow (mouse)', () => {
  it('focuses a programme without scrolling', () => {
    const grid = make(rowsOf(10));
    grid.enter();
    const { scrollX, scrollY } = grid;
    const result = grid.pointAt(2, 8); // 103 h, right of the view's middle
    expect(result.moved).toBe(true);
    expect(grid.focus).toMatchObject({ row: 2, index: 8, id: '2-103' });
    expect([grid.scrollX, grid.scrollY]).toEqual([scrollX, scrollY]);
    expect(grid.anchor).toBe(103 * H);
  });

  it('a row without that programme: nothing', () => {
    const grid = make([hourly(0), null]);
    expect(grid.pointAt(1, 0).moved).toBe(false);
    expect(grid.pointAt(0, 99).moved).toBe(false);
  });

  it('a logo: the row live programme (live mode), without scrolling', () => {
    const grid = make(rowsOf(5));
    grid.enter();
    grid.pointAtRow(3);
    expect(grid.focus).toMatchObject({ row: 3, id: '3-100' });
    expect(grid.scrollY).toBe(0);
  });
});
