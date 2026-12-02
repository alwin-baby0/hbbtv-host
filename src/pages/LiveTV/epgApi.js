// The EPG store's API (new grid): the same two requests as wedotv's EPGService (endpoints,
// version, live key header), made through wedotv's FetchingService pipeline, so the live API and the
// fixture mode (vite.epg.config.js) both work. Returns the answers' data; EpgStore parses it.
import { EPGService } from '../../Services';
import { V2 } from '../../Services/utils';
import { API_METHODS, API_URLS } from '../../constants/globalConstants';

const request = (url, params) =>
  EPGService._request({
    url: `/${url}`,
    apiVersion: V2,
    method: API_METHODS.GET,
    params,
    headers: { 'X-API-Live-Key': process.env.APP_LIVE_KEY },
  }).then((response) => response.data);

export const epgApi = {
  /** `channels`: { tags, exclude, channel_id, page, limit }, as EPGService.getGenresCategory sends them */
  fetchChannels: (params) => request(API_URLS.GET_EPG_CHANNELS, params),
  /** `getEPG` for one channel, as EPGService.getEPG */
  fetchProgrammes: (channelId) => request(API_URLS.GET_EPG_PROGRAM, { channel_id: channelId }),
};
