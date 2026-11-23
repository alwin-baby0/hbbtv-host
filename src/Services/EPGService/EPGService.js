import FetchingService from '../FetchingService';
import { V2 } from '../utils';
import { EPGRailItem } from '../../Models/utils/EPGRailItem';
import { parseVodCategories } from '../../Models/parsers';
import {
  API_URLS,
  ROUTES,
  RAIL_TYPES,
  CARD_TYPES,
  API_METHODS,
  LOCAL_STORAGE_KEYS,
} from '../../constants/globalConstants';
import { Metrics } from '@firebolt-js/sdk';
import { getDeviceType } from '../../utils/device';

export const EPG_ROWS_PER_FETCH = 10;

class EPGService extends FetchingService {
  channelsItems;
  filteredChannelsItems; // New filtered channels array
  allChannels; // New filtered channels array

  epgs = [];
  epgsAll = [];
  pointer = 1;
  stripesFetched = 0;
  genreItems = [];
  startTime = Infinity;
  endTime = -Infinity;
  loading = false;

  page = 1;
  limit = 20;
  hasMoreChannels = false;
  type = '';

  async initialFetch(channelId) {
    // Reset state variables to ensure a fresh start
    // this.channelsItems = null;
    this.filteredChannelsItems = null; // Reset filtered channels
    // Start the channel list from the first page again; otherwise every LiveTV visit
    // (e.g. returning from the screensaver) loads the next page, until one comes back empty
    this.page = 1;
    this.epgs = [];
    this.epgsAll = [];
    this.pointer = 1;
    this.stripesFetched = 0;
    this.genreItems = [];
    this.type = '';

    const settings = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.SETTINGS));
    settings.genres.types.channels.unshift('all');

    const getGenres = parseVodCategories(
      {
        items: settings.genres.types.channels.map((item) => {
          return {
            value: item,
            localised:
              item !== 'all'
                ? settings.genres.localized[item]
                : settings.translation
                  ? settings.translation.all
                  : 'ALL',
          };
        }),
      },
      ROUTES.LIVE
    );

    this.genreItems = getGenres;

    let channels;

    if (channelId) {
      const firstChannel = (await this.getGenresCategory('', '', channelId))[0];

      channels = await this.getGenresCategory('', `${channelId}`);
      channels.unshift(firstChannel);
    } else {
      channels = await this.getGenresCategory('', '', '', this.page, this.limit);
      this.page++;
    }

    if (channels?.length > 0) {
      this.channelsItems = channels;

      const channelsEPGs = this.channelsItems.slice(0, EPG_ROWS_PER_FETCH).map((channel) => {
        return this.getEPG(channel.id, channel.url);
      });

      const epgResults = await Promise.all(channelsEPGs);

      // One request per channel: epgsAll only feeds reCalculateEpgContainer's time range, so it gets
      // the same results. No extra fields on the results: constructRails spreads unknown rail fields
      // onto the row element, and a `src` there would load the stream URL as an image.
      this.epgs.push(...epgResults);
      this.epgsAll.push(...epgResults);

      this.allChannels = this.channelsItems.map((channel) => channel.id);

      this.filteredChannelsItems = this.channelsItems;

      this.reCalculateEpgContainer();

      this.pointer++;
      this.stripesFetched = this.epgs.length;
    }
  }

  async fetchMoreEPGs() {
    this.loading = true;

    // The next channels after the rows already loaded (not by `pointer`: loading more channels adds
    // a whole page of rows at once, so page-based slices would load some channels' rows twice)
    const channelsEPGs = this.filteredChannelsItems.slice(
      this.stripesFetched,
      this.stripesFetched + EPG_ROWS_PER_FETCH
    );

    const channelEPG = channelsEPGs.map(async (channel) => {
      return this.getEPG(channel.id, channel.url);
    });

    const epgResults = await Promise.all(channelEPG);

    this.epgs.push(...epgResults);
    this.pointer++;
    this.stripesFetched += epgResults.length;

    this.reCalculateEpgContainer();

    this.loading = false;

    return { results: epgResults };
  }

  async fetchMoreChannels() {
    const channels = await this.getGenresCategory(this.type, '', '', this.page, this.limit);
    this.page++;
    // The next page extends the list that is shown: a category's own list inside a category
    const shownChannels = this.filteredChannelsItems;
    if (shownChannels.some((channelsItem) => channelsItem.id === channels[0]?.id)) return [];

    shownChannels.push(...channels);
    this.allChannels = shownChannels.map((channel) => channel.id);

    return channels;
  }

  async fetchCategoryType(type) {
    this.page = 1;
    this.type = type;
    this.pointer = 2;
    const fetchedResult = await this.getGenresCategory(type, '', '', this.page, this.limit);
    this.page++;

    const channels = fetchedResult.map((channel) => channel.id);
    this.allChannels = channels;

    const firstFiveChannels = channels.slice(0, EPG_ROWS_PER_FETCH);

    const channelEPG = await Promise.all(
      fetchedResult.map((channel) => {
        try {
          return this.getEPG(channel.id, channel.url);
        } catch (error) {
          const deviceType = getDeviceType();
          deviceType === 'metrological' &&
            Metrics.error(Metrics.ErrorType.MEDIA, '404', 'Failed to get EPG for channel', false);
          console.error(`Failed to get EPG for channelId ${channel.id}`, error);
          return null;
        }
      })
    );

    const epgResults = await Promise.all(channelEPG);

    this.epgs = [];
    this.epgs.push(...epgResults);
    // Rows are built for every channel of the category, so all of them are loaded
    this.stripesFetched = this.epgs.length;

    // The category's own channels. Filtering the "ALL" list instead would drop every channel it
    // hasn't loaded yet (it loads page by page as the user scrolls). "All" restarts the ALL list,
    // in step with the page counter that starts again at 1.
    if (type) {
      this.filteredChannelsItems = fetchedResult;
    } else {
      this.channelsItems = fetchedResult;
      this.filteredChannelsItems = this.channelsItems;
    }

    this.reCalculateEpgContainer();
  }

  reCalculateEpgContainer = () => {
    const { start, end } = this.epgsAll.reduce(
      (acc, epg) => {
        const endTimeMS = new Date(epg.items[epg.items.length - 1].endTimeAll.ms).getTime();
        const startTimeMS = new Date(epg.items[0].startTimeAll.ms).getTime();
        return {
          end: Math.max(endTimeMS, acc.end),
          start: Math.min(startTimeMS, acc.start),
        };
      },
      { start: this.startTime, end: this.endTime }
    );

    // Check if the new start time is earlier than the current start time
    if (start < this.startTime) {
      this.startTime = start;
    }

    this.endTime = end;
  };

  async getAllChannels() {
    const channelIdsInEPG = this.allChannels;

    return this.filteredChannelsItems.filter((channel) => {
      return channelIdsInEPG.includes(channel.id);
    });
  }

  async getFilteredChannels() {
    // Filter channels in filteredChannelsItems that have IDs present in allChannelIds
    return this.filteredChannelsItems.filter((channel) => {
      return this.allChannels.includes(channel.id);
    });
  }

  /**
   * @returns {boolean} - 'true' if we can fetch more stripes
   */
  // Compared with the channels shown (a category's channels), not with all loaded channels
  get hasMore() {
    return this.stripesFetched < (this.filteredChannelsItems || this.channelsItems).length;
  }

  get hasMoreChannels() {
    return this.hasMoreChannels;
  }

  getGenresCategory = async (include, exclude, channel_id, page, limit) =>
    await this._request({
      url: `/${API_URLS.GET_EPG_CHANNELS}`,
      apiVersion: V2,
      method: API_METHODS.GET,
      params: {
        ...(include && { tags: include }),
        ...(exclude && { exclude }),
        ...(channel_id && { channel_id }),
        ...(page && { page }),
        ...(limit && { limit }),
      },
      headers: {
        'X-API-Live-Key': process.env.APP_LIVE_KEY,
      },
    }).then((response) => this.#parseLiveChannelsData({ data: response.data }));

  #parseLiveChannelsData({ data }) {
    data.entry && (this.hasMoreChannels = data.entry.has_more);
    if (data.entry && data.entry.items) {
      return data.entry.items.map((channel) => ({
        id: channel.id,
        title: channel.title,
        icon: channel.images[0]?.logo,
        url: channel.files[0].url,
      }));
    } else {
      return [
        {
          id: data.entry.id,
          title: data.entry.title,
          icon: data.entry.images[0]?.logo,
          url: data.entry.files[0].url,
        },
      ];
    }
  }

  getSingleEPGChannel = async (channelId, startTime, endTime) =>
    await this._request({
      url: `/${API_URLS.GET_EPG_PROGRAM}`,
      apiVersion: V2,
      method: API_METHODS.GET,
      params: {
        channel_id: `${channelId}`,
        ...(startTime && { start_time: startTime }),
        ...(endTime && { end_time: endTime }),
      },
      headers: {
        'X-API-Live-Key': process.env.APP_LIVE_KEY,
      },
    }).then(this.#parseSingleEPGChannel);

  #parseSingleEPGChannel({ data }) {
    const railItems = data.entry?.items?.map((item) => new EPGRailItem(item));
    if (!railItems) return;

    return {
      railType: RAIL_TYPES.LIVETV,
      cardType: CARD_TYPES.POSTER,
      items: railItems,
      itemsPerRow: 1,
    };
  }

  getEPG = async (channelId, url) =>
    this._request({
      url: `/${API_URLS.GET_EPG_PROGRAM}`,
      apiVersion: V2,
      method: API_METHODS.GET,
      params: {
        channel_id: channelId,
      },
      headers: {
        'X-API-Live-Key': process.env.APP_LIVE_KEY,
      },
    }).then((response) => this.#parseLiveEPGData(response, url));

  #parseLiveEPGData({ data }, url) {
    const channelId = data.entry.channel_id; // Extract the channel ID from the data

    const channelItem = data.entry?.items?.map(
      (item) => new EPGRailItem({ ...item, url: url, id: channelId })
    );

    // Add channelId to each EPGRailItem object
    channelItem.forEach((item) => {
      item.channelId = channelId;
    });
    return {
      railType: RAIL_TYPES.EPGS,
      cardType: CARD_TYPES.EPG_CARD_ITEM,
      items: channelItem,
      channelId: channelId, // Include channelId in the returned object
    };
  }

  get epgs() {
    return this.epgs;
  }

  get genreItems() {
    return this.genreItems;
  }

  get channelsItems() {
    return this.channelsItems;
  }

  get pointer() {
    return this.pointer;
  }

  get filteredChannelsItems() {
    return this.filteredChannelsItems;
  }

  get allChannels() {
    return this.allChannels;
  }
}

const epgService = new EPGService();

export { epgService as EPGService };
