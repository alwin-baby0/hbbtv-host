import CardWindow from 'src/components/Carousel/CardWindow.js';

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const create = (length) => {
  const win = new CardWindow({ visibleCount: 5, bufferCount: 2 });
  win.setLength(length);
  return win;
};

describe('CardWindow – infinite mode', () => {
  it('starts with 9 card numbers: 2 hidden left, 5 visible, 2 hidden right', () => {
    const win = create(250);
    expect(win.isInfinite).toBe(true);
    expect(win.focus).toBe(0);
    expect(win.firstVisible).toBe(0);
    expect(win.cardNumbers).toEqual(range(-2, 6));
  });

  it('moving right drops the leftmost number and adds one on the right', () => {
    const win = create(250);
    expect(win.move(1)).toEqual({ added: [7], removed: [-2] });
    expect(win.focus).toBe(1);
    expect(win.cardNumbers).toEqual(range(-1, 7));
  });

  it('moving left drops the rightmost number and adds one on the left', () => {
    const win = create(250);
    expect(win.move(-1)).toEqual({ added: [-3], removed: [6] });
    expect(win.focus).toBe(-1);
    expect(win.cardNumbers).toEqual(range(-3, 5));
  });

  it('a multi-step move reports each change in order', () => {
    const win = create(250);
    expect(win.move(3)).toEqual({ added: [7, 8, 9], removed: [-2, -1, 0] });
    expect(win.cardNumbers).toEqual(range(1, 9));
  });

  it('keeps 9 consecutive numbers after many moves in both directions', () => {
    const win = create(250);
    for (let i = 0; i < 1000; i++) win.move(1);
    for (let i = 0; i < 250; i++) win.move(-1);
    expect(win.focus).toBe(750);
    expect(win.cardNumbers).toEqual(range(748, 756));
  });

  it('is infinite with 6 items (more than fit on screen)', () => {
    const win = create(6);
    expect(win.isInfinite).toBe(true);
    expect(win.cardNumbers).toHaveLength(9);
    expect(win.move(-1)).not.toBeNull();
  });

  it('focusOn far away replaces the whole range', () => {
    const win = create(250);
    const changes = win.focusOn(100);
    expect(changes.added).toEqual(range(98, 106));
    expect(changes.removed).toEqual(range(-2, 6));
    expect(win.cardNumbers).toEqual(range(98, 106));
  });

  it('focusOn nearby changes only the difference', () => {
    const win = create(250);
    expect(win.focusOn(2)).toEqual({ added: [7, 8], removed: [-2, -1] });
  });
});

describe('CardWindow – normal mode', () => {
  it('has one card number per item and no hidden cards', () => {
    const win = create(3);
    expect(win.isInfinite).toBe(false);
    expect(win.cardNumbers).toEqual([0, 1, 2]);
  });

  it('is normal with exactly 5 items', () => {
    const win = create(5);
    expect(win.isInfinite).toBe(false);
    expect(win.cardNumbers).toEqual(range(0, 4));
  });

  it('moves focus without changing card numbers or the view', () => {
    const win = create(3);
    expect(win.move(1)).toEqual({ added: [], removed: [] });
    expect(win.focus).toBe(1);
    expect(win.firstVisible).toBe(0);
    expect(win.cardNumbers).toEqual([0, 1, 2]);
  });

  it('blocks moves past either end', () => {
    const win = create(3);
    expect(win.move(-1)).toBeNull();
    win.move(1);
    win.move(1);
    expect(win.move(1)).toBeNull();
    expect(win.focus).toBe(2);
  });

  it('clamps focusOn to the items', () => {
    const win = create(3);
    win.focusOn(10);
    expect(win.focus).toBe(2);
    win.focusOn(-4);
    expect(win.focus).toBe(0);
  });
});

describe('CardWindow – changing the item count', () => {
  it('has nothing and blocks moves when empty', () => {
    const win = create(0);
    expect(win.cardNumbers).toEqual([]);
    expect(win.move(1)).toBeNull();
    expect(win.focusOn(3)).toBeNull();
  });

  it('switching from 250 items to 3 drops to the normal-mode numbers', () => {
    const win = create(250);
    win.move(10);
    const changes = win.setLength(3);
    expect(win.focus).toBe(0);
    expect(win.cardNumbers).toEqual([0, 1, 2]);
    expect(changes.added).toEqual([0, 1, 2]);
    expect(changes.removed).toEqual(range(8, 16));
  });

  it('switching from 3 items to 250 adds the hidden cards', () => {
    const win = create(3);
    const changes = win.setLength(250);
    expect(win.cardNumbers).toEqual(range(-2, 6));
    expect(changes.added).toEqual([-2, -1, 3, 4, 5, 6]);
    expect(changes.removed).toEqual([]);
  });
});

describe('CardWindow – bounded scrolling (more items may still be loaded)', () => {
  const createBounded = (length) => {
    const win = new CardWindow({ visibleCount: 5, bufferCount: 2 });
    win.setLength(length, { hasMore: true });
    return win;
  };

  it('does not wrap: no negative card numbers and left is blocked at the start', () => {
    const win = createBounded(20);
    expect(win.isInfinite).toBe(false);
    expect(win.cardNumbers).toEqual(range(0, 6));
    expect(win.move(-1)).toBeNull();
  });

  it('scrolls with focus in the leftmost slot', () => {
    const win = createBounded(20);
    win.move(5);
    expect(win.focus).toBe(5);
    expect(win.firstVisible).toBe(5);
    expect(win.cardNumbers).toEqual(range(3, 11));
  });

  it('stops the view at the last items and moves focus within it', () => {
    const win = createBounded(20);
    win.focusOn(15);
    expect(win.firstVisible).toBe(15);
    win.move(1);
    expect(win.focus).toBe(16);
    expect(win.firstVisible).toBe(15);
    win.move(3);
    expect(win.focus).toBe(19);
    expect(win.firstVisible).toBe(15);
    expect(win.cardNumbers).toEqual(range(13, 19));
    expect(win.move(1)).toBeNull();
  });

  it('never has more than 9 card numbers, all within the items', () => {
    const win = createBounded(20);
    for (let i = 0; i < 25; i++) {
      win.move(1);
      expect(win.cardNumbers.length).toBeLessThanOrEqual(9);
      expect(Math.min(...win.cardNumbers)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...win.cardNumbers)).toBeLessThanOrEqual(19);
    }
  });

  it('is bounded with more than 5 items while hasMore is true', () => {
    expect(createBounded(250).isInfinite).toBe(false);
  });
});

describe('CardWindow – update (keeps focus)', () => {
  it('an append keeps focus and the card numbers already present', () => {
    const win = new CardWindow();
    win.setLength(10, { hasMore: true });
    win.move(4);
    const before = [...win.cardNumbers];
    const changes = win.update(20, { hasMore: true });
    expect(win.focus).toBe(4);
    expect(changes.removed).toEqual([]);
    expect(win.cardNumbers.slice(0, before.length)).toEqual(before);
    expect(win.cardNumbers).toEqual(range(2, 10));
  });

  it('an append extends the end when the view had stopped there', () => {
    const win = new CardWindow();
    win.setLength(10, { hasMore: true });
    win.move(8);
    expect(win.firstVisible).toBe(5);
    win.update(20, { hasMore: true });
    expect(win.focus).toBe(8);
    expect(win.firstVisible).toBe(8);
    expect(win.cardNumbers).toEqual(range(6, 14));
  });

  it('hasMore → false switches to infinite and adds the left-hand buffer', () => {
    const win = new CardWindow();
    win.setLength(10, { hasMore: true });
    const changes = win.update(10, { hasMore: false });
    expect(win.isInfinite).toBe(true);
    expect(win.focus).toBe(0);
    expect(changes.added).toEqual([-2, -1]);
    expect(win.cardNumbers).toEqual(range(-2, 6));
    expect(win.move(-1)).not.toBeNull();
  });

  it('switching to infinite while at the end puts focus back in the leftmost slot', () => {
    const win = new CardWindow();
    win.setLength(10, { hasMore: true });
    win.move(9);
    expect(win.firstVisible).toBe(5);
    win.update(10, { hasMore: false });
    expect(win.focus).toBe(9);
    expect(win.firstVisible).toBe(9);
    expect(win.cardNumbers).toEqual(range(7, 15));
  });

  it('back to bounded maps a wrapped focus to its item index', () => {
    const win = create(10);
    win.move(-3);
    win.update(10, { hasMore: true });
    expect(win.focus).toBe(7);
    expect(win.cardNumbers.every((n) => n >= 0 && n <= 9)).toBe(true);
  });

  it('update to 0 items clears everything', () => {
    const win = create(10);
    win.update(0);
    expect(win.cardNumbers).toEqual([]);
    expect(win.focus).toBe(0);
  });
});

describe('CardWindow – infinite turned off', () => {
  const createFinite = (length) => {
    const win = new CardWindow({ visibleCount: 5, bufferCount: 2, infinite: false });
    win.setLength(length);
    return win;
  };

  it('stays bounded with all items loaded', () => {
    const win = createFinite(250);
    expect(win.isInfinite).toBe(false);
    expect(win.cardNumbers).toEqual(range(0, 6));
    expect(win.move(-1)).toBeNull();
  });

  it('stops at the last item instead of wrapping', () => {
    const win = createFinite(20);
    win.focusOn(19);
    expect(win.firstVisible).toBe(15);
    expect(win.move(1)).toBeNull();
  });

  it('stays bounded when hasMore turns false', () => {
    const win = new CardWindow({ infinite: false });
    win.setLength(10, { hasMore: true });
    win.update(10, { hasMore: false });
    expect(win.isInfinite).toBe(false);
    expect(win.cardNumbers).toEqual(range(0, 6));
  });
});

describe('CardWindow – focusMode edge', () => {
  const createEdge = (length, options = {}) => {
    const win = new CardWindow({ visibleCount: 5, bufferCount: 2, focusMode: 'edge', ...options });
    win.setLength(length, options);
    return win;
  };

  it('moves focus across the visible slots without changing the cards', () => {
    const win = createEdge(20);
    for (let i = 1; i <= 4; i++) {
      expect(win.move(1)).toEqual({ added: [], removed: [] });
      expect(win.focus).toBe(i);
      expect(win.firstVisible).toBe(0);
    }
  });

  it('scrolls by one when focus passes the right edge, keeping focus in the last slot', () => {
    const win = createEdge(20);
    win.move(4);
    expect(win.move(1)).toEqual({ added: [7], removed: [-2] });
    expect(win.focus).toBe(5);
    expect(win.firstVisible).toBe(1);
  });

  it('scrolls back only when focus passes the left edge', () => {
    const win = createEdge(20);
    win.move(6); // view 2…6, focus 6
    expect(win.move(-4)).toEqual({ added: [], removed: [] });
    expect(win.firstVisible).toBe(2);
    win.move(-1); // focus 1: view scrolls to 1…5
    expect(win.firstVisible).toBe(1);
  });

  it('wraps left from the first item in infinite mode', () => {
    const win = createEdge(20);
    win.move(-1);
    expect(win.focus).toBe(-1);
    expect(win.firstVisible).toBe(-1);
  });

  it('stops at both ends when bounded and never scrolls past the last items', () => {
    const win = createEdge(8, { hasMore: true });
    expect(win.move(-1)).toBeNull();
    win.move(7);
    expect(win.focus).toBe(7);
    expect(win.firstVisible).toBe(3);
    expect(win.move(1)).toBeNull();
  });

  it('focusOn a card outside the view brings it in at the left (clamped at the end)', () => {
    const win = createEdge(20, { infinite: false });
    win.focusOn(10);
    expect(win.firstVisible).toBe(10);
    win.focusOn(18);
    expect(win.firstVisible).toBe(15);
    win.focusOn(16); // already visible: the view stays
    expect(win.firstVisible).toBe(15);
  });

  it('keeps the view when more items are loaded', () => {
    const win = createEdge(10, { hasMore: true });
    win.move(6); // view 2…6
    win.update(20, { hasMore: true });
    expect(win.focus).toBe(6);
    expect(win.firstVisible).toBe(2);
  });
});

describe('CardWindow – emptyLeftAtStart', () => {
  const createEmptyLeft = (length, focusMode = 'left') => {
    const win = new CardWindow({
      visibleCount: 5,
      bufferCount: 2,
      emptyLeftAtStart: true,
      focusMode,
    });
    win.setLength(length);
    return win;
  };

  it('starts infinite with nothing left of card 0', () => {
    const win = createEmptyLeft(20);
    expect(win.isInfinite).toBe(true);
    expect(win.cardNumbers).toEqual(range(0, 6));
  });

  it('opens the left side after the first scroll, then keeps the full window', () => {
    const win = createEmptyLeft(20);
    win.move(1);
    expect(win.cardNumbers).toEqual(range(-1, 7));
    win.move(-1);
    expect(win.cardNumbers).toEqual(range(-2, 6));
    expect(win.move(1)).toEqual({ added: [7], removed: [-2] });
  });

  it('wrapping left from card 0 opens the left side', () => {
    const win = createEmptyLeft(20);
    win.move(-1);
    expect(win.focus).toBe(-1);
    expect(win.cardNumbers).toEqual(range(-3, 5));
  });

  it('with edge focus the left side stays empty while focus moves inside the view', () => {
    const win = createEmptyLeft(20, 'edge');
    win.move(4);
    expect(win.cardNumbers).toEqual(range(0, 6));
    win.move(1); // view scrolls to 1…5
    expect(win.cardNumbers).toEqual(range(-1, 7));
  });

  it('starts again with an empty left side on setLength', () => {
    const win = createEmptyLeft(20);
    win.move(3);
    win.setLength(20);
    expect(win.cardNumbers).toEqual(range(0, 6));
  });
});

describe('CardWindow – endCount (rails that do not wrap)', () => {
  // Episode rows: focus moves in 3 slots, but 4 whole cards fit on screen
  const createEnd = (length, options = {}) => {
    const win = new CardWindow({
      visibleCount: 3,
      bufferCount: 2,
      focusMode: 'edge',
      infinite: false,
      ...options,
    });
    win.setLength(length);
    return win;
  };

  it('stops with the last card in the extra slot, leaving no empty space after it', () => {
    const win = createEnd(25, { endCount: 4 });
    win.move(24);
    expect(win.focus).toBe(24);
    expect(win.firstVisible).toBe(21); // 21, 22, 23, 24 in view
    expect(win.cardNumbers).toEqual(range(19, 24));
  });

  it('without endCount stops with the last card in the last focus slot (old behaviour)', () => {
    const win = createEnd(25);
    win.move(24);
    expect(win.firstVisible).toBe(22);
  });

  it('scrolls as before until the end, then focus moves into the extra slot', () => {
    const win = createEnd(25, { endCount: 4 });
    win.move(10); // view 8…10 (focus in the third slot)
    expect(win.firstVisible).toBe(8);
    win.move(12); // focus 22: view 20…22, as without endCount
    expect(win.firstVisible).toBe(20);
    win.move(1); // focus 23: view stops at 21…24
    expect(win.firstVisible).toBe(21);
    win.move(1); // focus 24, the fourth card in view
    expect(win.firstVisible).toBe(21);
  });

  it('moving left from the end keeps the view until focus passes its left edge', () => {
    const win = createEnd(25, { endCount: 4 });
    win.move(24);
    win.move(-3); // focus 21, first card in view
    expect(win.firstVisible).toBe(21);
    win.move(-1);
    expect(win.firstVisible).toBe(20);
  });

  it('never scrolls when all items fit in the end view', () => {
    const win = createEnd(4, { endCount: 4 });
    win.move(3);
    expect(win.firstVisible).toBe(0);
  });

  it('is at least visibleCount', () => {
    const win = createEnd(25, { endCount: 2 });
    win.move(24);
    expect(win.firstVisible).toBe(22);
  });
});

describe('CardWindow – atEnd', () => {
  it('is true once a bounded view stops at the last items', () => {
    const win = new CardWindow({
      visibleCount: 3,
      bufferCount: 2,
      focusMode: 'edge',
      infinite: false,
      endCount: 4,
    });
    win.setLength(25);
    expect(win.atEnd).toBe(false);
    win.move(23);
    expect(win.atEnd).toBe(true);
    win.move(-3);
    expect(win.atEnd).toBe(false);
  });

  it('is false in infinite mode', () => {
    const win = new CardWindow({ visibleCount: 3, bufferCount: 2 });
    win.setLength(25);
    win.move(24);
    expect(win.atEnd).toBe(false);
  });
});
