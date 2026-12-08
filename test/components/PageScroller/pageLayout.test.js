import PageLayout from 'src/components/PageScroller/pageLayout.js';

// Home-like page: hero 830, poster rails 485, landscape rails 310 (card + 95)
const hero = { kind: 'hero', height: 830 };
const poster = { kind: 'rail', height: 485 };
const landscape = { kind: 'rail', height: 310 };
const banner = { kind: 'banner', height: 320, focusable: false };
const categories = { kind: 'categories', height: 120 };

const home = (rails = 8) => [hero, ...Array.from({ length: rails }, () => poster)];

describe('layout', () => {
  it('stacks sections by their heights, with the gap between them', () => {
    const page = new PageLayout({ sections: [hero, poster, landscape], gap: 20 });
    expect([page.yOf(0), page.yOf(1), page.yOf(2)]).toEqual([0, 850, 1355]);
    expect(page.totalHeight).toBe(1665);
  });

  it('opens on the first section with the page at the top', () => {
    const page = new PageLayout({ sections: home() });
    expect(page.focusIndex).toBe(0);
    expect(page.scrollY).toBe(0);
  });

  it('a spacer at the top (no hero): the first section stays below it, the page at its top', () => {
    const spacer = { kind: 'spacer', height: 150, focusable: false };
    const page = new PageLayout({ sections: [spacer, categories, poster, poster, poster] });
    expect(page.focusIndex).toBe(1);
    expect(page.scrollY).toBe(0);
    expect(page.isFirst(1)).toBe(true);
    const result = page.down(); // the first rail at the peek line
    expect(result.first).toBe(false);
    expect(page.yOf(2) - page.scrollY).toBe(90);
    expect(page.up().first).toBe(true);
    expect(page.scrollY).toBe(0);
  });

  it('skips a leading banner for the first focus', () => {
    const page = new PageLayout({ sections: [banner, poster, poster] });
    expect(page.focusIndex).toBe(1);
  });
});

describe('scroll: the focused section at the peek line', () => {
  it('each focused rail sits at y = peek, the section above showing its bottom peek px', () => {
    const page = new PageLayout({ sections: home(), peek: 90 });
    page.down(); // rail 1, top at 830
    expect(page.scrollY).toBe(830 - 90);
    expect(page.yOf(1) - page.scrollY).toBe(90);
    page.down(); // rail 2
    expect(page.yOf(2) - page.scrollY).toBe(90);
  });

  it('Up goes back the same way and the hero returns to the top', () => {
    const page = new PageLayout({ sections: home() });
    page.down();
    page.down();
    page.up();
    expect(page.yOf(1) - page.scrollY).toBe(90);
    const result = page.up();
    expect(result.index).toBe(0);
    expect(page.scrollY).toBe(0);
  });

  it('Up from the first section does nothing (the page sends focus to the navbar)', () => {
    const page = new PageLayout({ sections: home() });
    expect(page.up().moved).toBe(false);
  });

  it('a second section shorter than the peek above still clamps at 0', () => {
    const page = new PageLayout({ sections: [categories, poster, poster, poster] });
    page.down(); // top 120, 120 - 90 = 30
    expect(page.scrollY).toBe(30);
  });
});

describe('the end of the page', () => {
  it('every rail but the last goes to the peek line, even with space left below', () => {
    const page = new PageLayout({ sections: [hero, poster, poster, poster, landscape] });
    page.down();
    page.down();
    page.down(); // the second last
    expect(page.yOf(3) - page.scrollY).toBe(90);
  });

  it('the last rail settles: already fully on screen, the page does not move', () => {
    const page = new PageLayout({ sections: [hero, poster, poster, poster, landscape] });
    page.down();
    page.down();
    page.down();
    const before = page.scrollY; // landscape at 90 + 485 .. + 310 = 885: on screen
    const result = page.down();
    expect(result.index).toBe(4);
    expect(page.scrollY).toBe(before);
    expect(result.scrolled).toBe(false);
    expect(page.down().moved).toBe(false);
  });

  it('the last rail settles: not fully on screen, its bottom goes to the screen bottom', () => {
    const tall = { kind: 'rail', height: 700 };
    const page = new PageLayout({ sections: [hero, poster, tall] });
    page.down(); // rail 1 at 90: the 700 rail ends at 90 + 485 + 700 = 1275
    page.down();
    expect(page.yOf(2) + 700 - page.scrollY).toBe(1080);
  });

  it('while more rows can load, the last loaded rail goes to the peek line like any other', () => {
    let more = true;
    const page = new PageLayout({
      sections: [hero, poster, poster, poster, landscape],
      hasMore: () => more,
    });
    page.down();
    page.down();
    page.down();
    const result = page.down();
    expect(result.scrolled).toBe(true);
    expect(page.yOf(4) - page.scrollY).toBe(90);
    // nothing more came: from then on it settles as on a page that never had more
    more = false;
    const settled = new PageLayout({ sections: [hero, poster, poster, poster, landscape] });
    [1, 2, 3, 4].forEach(() => settled.down());
    page.up();
    page.down();
    expect(page.scrollY).toBe(settled.scrollY);
  });

  it('a page shorter than the screen never scrolls', () => {
    const page = new PageLayout({ sections: [categories, landscape] });
    page.down();
    expect(page.scrollY).toBe(0);
  });
});

describe('banners', () => {
  it('Up / Down skip a banner', () => {
    const page = new PageLayout({ sections: [hero, poster, banner, poster, poster] });
    page.down(); // rail 1
    expect(page.down().index).toBe(3);
    expect(page.up().index).toBe(1);
  });

  it('a banner below that already fits: the normal peek line', () => {
    const page = new PageLayout({ sections: [hero, poster, banner, poster, poster, poster] });
    page.down(); // rail 1 at 90..575, banner 575..895
    expect(page.yOf(1) - page.scrollY).toBe(90);
    expect(page.yOf(2) + 320 - page.scrollY).toBeLessThanOrEqual(1080);
  });

  it("a banner below that doesn't fit: the page scrolls further so it shows in full", () => {
    const tall = { kind: 'rail', height: 800 };
    const page = new PageLayout({ sections: [hero, tall, banner, poster, poster] });
    page.down(); // at the peek line the banner would end at 90 + 800 + 320 = 1210
    expect(page.yOf(2) + 320 - page.scrollY).toBe(1080);
  });

  it('the hero followed by a banner shows the banner in full', () => {
    const page = new PageLayout({ sections: [hero, banner, poster, poster] });
    expect(page.scrollFor(0)).toBe(830 + 320 - 1080);
  });
});

describe('drawing only what is near', () => {
  it('draws the focused section, two above and two below', () => {
    const page = new PageLayout({ sections: home(10) });
    for (let i = 0; i < 5; i++) page.down(); // rail 5
    expect(page.drawnRange()).toEqual([3, 7]);
  });

  it('also draws any section still on screen (short sections)', () => {
    const short = { kind: 'rail', height: 150 };
    const page = new PageLayout({ sections: [hero, ...Array.from({ length: 12 }, () => short)] });
    for (let i = 0; i < 6; i++) page.down(); // rail 6
    const [first, last] = page.drawnRange();
    // every section on screen (scrollY .. scrollY + 1080) is drawn
    for (let i = 0; i < page.sections.length; i++) {
      const onScreen =
        page.yOf(i) < page.scrollY + 1080 && page.yOf(i) + page.sections[i].height > page.scrollY;
      if (onScreen) expect(i >= first && i <= last).toBe(true);
    }
    expect(last).toBeGreaterThan(6 + 2); // beyond the usual two below
  });
});

describe('loading more', () => {
  it('nearEnd once focus is within two sections of the last one', () => {
    const page = new PageLayout({ sections: home(5) }); // indexes 0..5
    page.down(); // 1
    page.down(); // 2
    expect(page.nearEnd()).toBe(false);
    expect(page.down().nearEnd).toBe(true); // 3 = 5 - 2
  });

  it('appended sections go below and the page does not move until the next key', () => {
    const page = new PageLayout({ sections: home(3) });
    page.down();
    page.down(); // rail 2 at the peek line (830 + 485 - 90 = 1225)
    expect(page.scrollY).toBe(1225);
    const result = page.append([poster, poster]);
    expect(page.yOf(4)).toBe(830 + 3 * 485);
    expect(page.sections).toHaveLength(6);
    expect(result.scrolled).toBe(false);
    expect(page.scrollY).toBe(1225);
    page.down(); // rail 3: the rule again
    expect(page.yOf(3) - page.scrollY).toBe(90);
  });

  it('a refresh keeps focus on the same index (clamped to the new list)', () => {
    const page = new PageLayout({ sections: home(6) });
    for (let i = 0; i < 5; i++) page.down();
    page.setSections(home(3));
    expect(page.focusIndex).toBe(3);
  });
});

describe('focus by index (mouse, back to the top)', () => {
  it('focuses a section and scrolls it to its line', () => {
    const page = new PageLayout({ sections: home() });
    page.focus(3);
    expect(page.yOf(3) - page.scrollY).toBe(90);
  });

  it('keepScroll (the mouse): focus moves, the page stays; the next key applies the rule', () => {
    const page = new PageLayout({ sections: home() });
    page.down(); // rail 1 at the line
    const before = page.scrollY;
    const result = page.focus(2, { keepScroll: true });
    expect(result.moved).toBe(true);
    expect(result.scrolled).toBe(false);
    expect(page.focusIndex).toBe(2);
    expect(page.scrollY).toBe(before);
    page.down(); // rail 3 at the line
    expect(page.yOf(3) - page.scrollY).toBe(90);
  });

  it('ignores a banner or an index out of range', () => {
    const page = new PageLayout({ sections: [hero, poster, banner, poster] });
    expect(page.focus(2).moved).toBe(false);
    expect(page.focus(9).moved).toBe(false);
  });
});
