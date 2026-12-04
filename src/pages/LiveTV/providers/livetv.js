import { LOCAL_STORAGE_KEYS, ROUTES } from '../../../constants/globalConstants';
import { constructRails } from '../../utils';
import { Router } from '@lightningjs/sdk';
import { parseVodCategories } from '../../../Models/parsers';
import { epgStore } from '../epgStore';

export const liveTV = {
  timestamp: 0,
};

// The genres for the categories, from the settings
const channelGenres = () => {
  const settings = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.SETTINGS));
  const types = ['all', ...settings.genres.types.channels];
  return parseVodCategories(
    {
      items: types.map((item) => ({
        value: item,
        localised:
          item !== 'all'
            ? settings.genres.localized[item]
            : settings.translation
              ? settings.translation.all
              : 'ALL',
      })),
    },
    ROUTES.LIVE
  );
};

// The store opens the list (a channel opened from Home first), the grid draws it. Back from the
// player within 30 minutes the list and the grid's focus are kept; any other visit opens the list
// again and starts the grid fresh.
const openGrid = async (page, channelId) => {
  const backFromPlayer =
    Router.getActiveHash() === ROUTES.PLAYER &&
    liveTV.timestamp + 1000 * 60 * 30 > Date.now() &&
    epgStore.currentListId;
  if (backFromPlayer) return;
  liveTV.timestamp = Date.now();
  await epgStore.openList({ channelId });
  page._Grid.reset();
  // The reset grid has no focus: start on the categories (the page may still be in its grid state,
  // e.g. back from the screensaver)
  page._setState('Categories');
  page.focusedState = 'Categories';
  page._Categories.props = {
    items: constructRails(channelGenres()),
    parentState: 'Categories',
  };
  // Up / Down keep the time instead of jumping back to the live programme. Rows: focus stays on the 2nd
  // row and every Up / Down scrolls one row; while that slide runs (150 of its 200 ms) Up / Down are
  // ignored, which kept keys steadier on a slow TV.
  page._Grid.props = {
    store: epgStore,
    verticalFocus: 'time',
    verticalScroll: 'fixed',
    scrollLockMs: 150,
  };
};

export default async function (page, { cmpShown, channelId } = {}) {
  await openGrid(page, channelId);
  page.props = { ...(page.props || {}), cmpShown };
}
