import { assignRows, CardPool } from 'src/components/EpgGrid/slots.js';

describe('assignRows', () => {
  it('fills empty slots with the rows in order', () => {
    const { slotRows, changed } = assignRows([null, null, null, null], 0, 2);
    expect(slotRows).toEqual([0, 1, 2, null]);
    expect(changed).toEqual([0, 1, 2]);
  });

  it('moving down one row: only the slot of the row that left takes the new row', () => {
    const { slotRows, changed } = assignRows([0, 1, 2, 3], 1, 4);
    expect(slotRows).toEqual([4, 1, 2, 3]);
    expect(changed).toEqual([0]);
  });

  it('moving up one row: the slot of the last row takes the new first row', () => {
    const { slotRows, changed } = assignRows([4, 1, 2, 3], 0, 3);
    expect(slotRows).toEqual([0, 1, 2, 3]);
    expect(changed).toEqual([0]);
  });

  it('a jump of several rows reassigns every slot whose row left', () => {
    const { slotRows, changed } = assignRows([0, 1, 2, 3], 2, 5);
    expect(slotRows).toEqual([4, 5, 2, 3]);
    expect(changed).toEqual([0, 1]);
  });

  it('fewer rows: the extra slots are emptied', () => {
    const { slotRows, changed } = assignRows([0, 1, 2, 3], 0, 1);
    expect(slotRows).toEqual([0, 1, null, null]);
    expect(changed).toEqual([2, 3]);
  });

  it('no change: nothing to redraw', () => {
    expect(assignRows([0, 1, 2], 0, 2).changed).toEqual([]);
    expect(assignRows([null, null], 0, -1).changed).toEqual([]);
  });
});

describe('CardPool', () => {
  const pool = (capacity = 200) => {
    let made = 0;
    return new CardPool(() => ({ n: ++made }), capacity);
  };
  const ns = (result) => result.shown.map((s) => [s.key, s.card.n, s.fresh]);

  it('creates cards for new keys, marked fresh', () => {
    const p = pool();
    const result = p.show(['a', 'b']);
    expect(ns(result)).toEqual([
      ['a', 1, true],
      ['b', 2, true],
    ]);
    expect(result.released).toEqual([]);
    expect(p.size).toBe(2);
  });

  it('keeps the card of a key still shown, untouched', () => {
    const p = pool();
    p.show(['a', 'b']);
    expect(ns(p.show(['b', 'c']))[0]).toEqual(['b', 2, false]);
  });

  it('hides a card whose key left, keeping it for that key (no new texts when it comes back)', () => {
    const p = pool();
    p.show(['a', 'b']);
    const away = p.show(['b', 'c']);
    expect(away.released.map((c) => c.n)).toEqual([1]);
    expect(ns(away)[1]).toEqual(['c', 3, true]); // a new card, card 1 keeps "a"
    const back = p.show(['a', 'b']);
    expect(ns(back)[0]).toEqual(['a', 1, false]);
    expect(back.released.map((c) => c.n)).toEqual([3]);
    expect(p.size).toBe(3);
  });

  it('at capacity, gives the card hidden longest to a new key', () => {
    const p = pool(3);
    p.show(['a', 'b', 'c']);
    p.show(['c']); // a, b hidden (a first)
    const result = p.show(['c', 'd']);
    expect(ns(result)).toEqual([
      ['c', 3, false],
      ['d', 1, true],
    ]);
    expect(result.released).toEqual([]); // card 1 was hidden already and is shown again for "d"
    expect(p.size).toBe(3);
    expect(p.show(['b']).shown[0]).toMatchObject({ key: 'b', fresh: false }); // b kept its card
  });

  it('a key hidden in this same call is shown again if wanted later in the list', () => {
    const p = pool(2);
    p.show(['a', 'b']);
    const result = p.show(['x', 'a']);
    expect(ns(result)).toEqual([
      ['x', 2, true],
      ['a', 1, false],
    ]);
  });

  it('grows past capacity when the window needs more cards than that', () => {
    const p = pool(2);
    p.show(['a', 'b', 'c']);
    expect(p.size).toBe(3);
  });

  it('showing nothing hides every card', () => {
    const p = pool();
    p.show(['a', 'b']);
    expect(p.show([]).released).toHaveLength(2);
    expect(p.all).toHaveLength(2);
    expect(p.get('a')).toBe(undefined);
  });
});
