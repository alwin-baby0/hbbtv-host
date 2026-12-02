import { EPGService } from '../../../Services';
import LiveChannelRailItem from '../../../components/RailItems/LiveChannelRailItem';
import { LOCAL_STORAGE_KEYS, ROUTES } from '../../../constants/globalConstants';
import { constructRails } from '../../utils';
import { Router } from '@lightningjs/sdk';
import { parseVodCategories } from '../../../Models/parsers';
import { USE_NEW_GRID } from '../gridSwitch';
import { epgStore } from '../epgStore';

export const liveTV = {
  timestamp: 0,
};

const fetchChannels = async (page, channelId) => {
  if (
    liveTV.timestamp + 1000 * 60 * 30 <= new Date().getTime() ||
    Router.getActiveHash() !== ROUTES.PLAYER
  ) {
    liveTV.timestamp = new Date().getTime();
    await EPGService.initialFetch(channelId);
    const categoryRails = constructRails(EPGService.genreItems);

    page._EPGData._clear();

    const channelsAll = EPGService.channelsItems
      .map((channelInfo, index) => {
        if (!channelInfo) {
          console.warn(`No channelInfo for index ${index}`);
          return null;
        }

        const matchingEpg = EPGService.epgs.find((epgInfo) => {
          return Number(epgInfo.channelId) === channelInfo.id;
        });
        const rails = constructRails(matchingEpg);

        page._EPGData._appendItems(rails);
        return {
          type: LiveChannelRailItem,
          channelInfo: channelInfo,
          channelEPG: matchingEpg,
          w: 190,
          h: 105,
          channelIndex: index,
          props: {
            icon: channelInfo.icon,
          },
        };
      })
      .filter((channel) => channel !== null);

    page._Categories.props = {
      items: categoryRails,
      parentState: 'Categories',
    };

    page._Channels.props = {
      items: channelsAll,
      parentState: 'Channels',
    };
  }
};

// New grid: the genres for the categories, as EPGService.initialFetch builds them from the settings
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

// New grid: the store opens the list (a channel opened from Home first), the grid draws it. Back
// from the player within 30 minutes (today's rule) the list and the grid's focus are kept; any other
// visit opens the list again and starts the grid fresh.
const openNewGrid = async (page, channelId) => {
  const backFromPlayer =
    Router.getActiveHash() === ROUTES.PLAYER &&
    liveTV.timestamp + 1000 * 60 * 30 > Date.now() &&
    epgStore.currentListId;
  if (backFromPlayer) return;
  liveTV.timestamp = Date.now();
  await epgStore.openList({ channelId });
  page._NewGrid.reset();
  page._Categories.props = {
    items: constructRails(channelGenres()),
    parentState: 'Categories',
  };
  // Up / Down keep the time instead of jumping back to the live programme (spec D2)
  page._NewGrid.props = { store: epgStore, verticalFocus: 'time' };
};

export default async function (page, { cmpShown, channelId } = {}) {
  if (USE_NEW_GRID) {
    await openNewGrid(page, channelId);
    page.props = { ...(page.props || {}), cmpShown };
    return;
  }
  await fetchChannels(page, channelId);
  page._EPGData.setInitialOffset();
  page.props = {
    ...(page.props || {}),
    cmpShown,
  };
}
