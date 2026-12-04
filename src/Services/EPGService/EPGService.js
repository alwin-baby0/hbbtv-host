import FetchingService from '../FetchingService';
import { V2 } from '../utils';
import { API_URLS, API_METHODS } from '../../constants/globalConstants';

// The live API's request client: the Live TV page's store makes its requests through it
// (pages/LiveTV/epgApi.js), and Home's livestream cards look up a channel's stream with
// getGenresCategory.
class EPGService extends FetchingService {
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
}

const epgService = new EPGService();

export { epgService as EPGService };
