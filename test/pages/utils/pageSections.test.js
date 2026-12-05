import BannerRow from 'src/components/BannerRow/BannerRow.js';
import { navbarSpacer, railSection, railSections, selectRailItem } from 'src/pages/utils/pageSections.js';

// The sections Home and the VOD pages build their page scroller from

describe('pageSections', () => {
  it('a carousel row takes its height from railHeight and gets the rails width', () => {
    const section = railSection({ type: 'Row', props: { railHeight: 485 } }, 80);
    expect(section).toEqual({ kind: 'rail', height: 485, template: { type: 'Row', props: { railHeight: 485 }, x: 80, w: 1760, h: 485 } });
  });

  it('a row without railHeight gets its height plus the title space', () => {
    expect(railSection({ type: 'Row', h: 215 }, 90).height).toBe(310);
  });

  it('a banner row is 320 high and a banner section', () => {
    const section = railSection({ type: BannerRow }, 80);
    expect(section.kind).toBe('banner');
    expect(section.height).toBe(320);
  });

  it('flattens chunked rails and drops empty entries', () => {
    const rows = [{ type: 'A', h: 100 }, [{ type: 'B', h: 100 }, null], undefined];
    expect(railSections(rows, 80).map((s) => s.template.type)).toEqual(['A', 'B']);
  });

  it('the navbar spacer cannot take focus', () => {
    expect(navbarSpacer()).toMatchObject({ kind: 'spacer', height: 150, focusable: false });
  });

  describe('selectRailItem', () => {
    const page = () => ({ fireAncestors: jest.fn() });

    it('runs the card action and shows the request loader while an async one runs', async () => {
      const p = page();
      let resolve;
      const select = jest.fn(() => new Promise((r) => (resolve = r)));
      selectRailItem(p, { meta: { select } }, 'item', 3);
      expect(select).toHaveBeenCalledWith('item', 3);
      expect(p.fireAncestors).toHaveBeenCalledWith('$setRequestLoaderVisibility', true);
      selectRailItem(p, { meta: { select } }, 'item', 3);
      expect(select).toHaveBeenCalledTimes(1);
      resolve();
      await new Promise((r) => setTimeout(r));
      expect(p.fireAncestors).toHaveBeenLastCalledWith('$setRequestLoaderVisibility', false);
    });

    it('a plain action shows no loader', () => {
      const p = page();
      selectRailItem(p, { meta: { select: () => undefined } }, 'item', 0);
      expect(p.fireAncestors).not.toHaveBeenCalled();
    });
  });
});
