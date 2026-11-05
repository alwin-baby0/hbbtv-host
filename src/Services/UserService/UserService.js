import { API_METHODS, API_URLS, LOCAL_STORAGE_KEYS } from '../../constants/globalConstants';
import { refreshTokenOnOauth, saveRecentlyWatchedLocal } from '../../utils';
import FetchingService from '../FetchingService';
import { V2 } from '../utils';

const ONE_HOUR_MS = 60 * 60 * 1000;

class UserService extends FetchingService {
  _hourlyTimeout = null;

  // Fires on every full hour of the clock (hh:00:00) + 1500ms buffer, starting from the next one after the call.
  // Lives on the service singleton, so it is unaffected by route changes.
  startHourlyTimer = () => {
    if (this._hourlyTimeout) return;

    const scheduleNext = () => {
      const now = Date.now();
      // Time left until the next full hour of the clock (hh:00:00):
      //   now % ONE_HOUR_MS                 -> ms already elapsed in the current hour
      //   ONE_HOUR_MS - (now % ONE_HOUR_MS) -> ms remaining until that hour ends
      // +1500ms buffer so the callback lands safely after the boundary, even if the timer fires slightly early.
      let msToNext = ONE_HOUR_MS - (now % ONE_HOUR_MS) + 1500;
      this._hourlyTimeout = setTimeout(onFullHour, msToNext);
    };

    const onFullHour = () => {
      window.refreshFeed = true
      console.log(`### Full hour mark reached at ${new Date().toLocaleTimeString()}`);
      scheduleNext();
    };

    scheduleNext();
  };

  stopHourlyTimer = () => {
    clearTimeout(this._hourlyTimeout);
    this._hourlyTimeout = null;
  };

  getFavorites = async (page, limit = 8) => {
    const userData = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA));

    const response = await this._request({
      url: `/${API_URLS.GET_USER_FAVORITES}`,
      apiVersion: V2,
      method: API_METHODS.GET,
      headers: {
        Authorization: `Bearer ${userData.access_token}`,
        'X-API-Live-Key': process.env.APP_LIVE_KEY,
      },
      params: {
        page,
        limit,
      },
    });

    if (!response) {
      await refreshTokenOnOauth();
    } else {
      return response;
    }
  };

  addToFavorites = async (videoID, vodType) => {
    const userData = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA));

    const response = await this._request({
      url: `/${API_URLS.ADD_USER_FAVORITES}`,
      apiVersion: V2,
      method: API_METHODS.POST,
      headers: {
        Authorization: `Bearer ${userData.access_token}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-API-Live-Key': process.env.APP_LIVE_KEY,
      },
      data: {
        content_id: videoID,
        content_type: vodType,
      },
    });

    if (!response) {
      await refreshTokenOnOauth();
    } else {
      return response;
    }
  };

  removeFromFavorites = async (videoID) => {
    const userData = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA));

    const response = await this._request({
      url: `/${API_URLS.REMOVE_USER_FAVORITES}`,
      apiVersion: V2,
      method: API_METHODS.DELETE,
      headers: {
        Authorization: `Bearer ${userData.access_token}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-API-Live-Key': process.env.APP_LIVE_KEY,
      },
      params: {
        content_id: videoID,
      },
    });

    if (!response) {
      await refreshTokenOnOauth();
    } else {
      return response;
    }
  };

  getRecentlyWatched = async (page, limit = 8) => {
    const userData = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA));

    const timestamp = new Date().getTime();

    const response = await this._request({
      url: `/${API_URLS.GET_USER_RECENTLY_WATCHED}`,
      apiVersion: V2,
      method: API_METHODS.GET,
      headers: {
        Authorization: `Bearer ${userData.access_token}`,
        'X-API-Live-Key': process.env.APP_LIVE_KEY,
      },
      params: {
        cachebuster: timestamp,
        page,
        limit,
      },
    });

    if (!response) {
      await refreshTokenOnOauth();
    } else {
      // Keep only the latest response; each successful call overwrites the previous one.
      saveRecentlyWatchedLocal(response?.data);
      return response;
    }
  };

  addRecentlyWatched = async (videoID, vodType, vodPosition, seriesID) => {
    const userData = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA));

    if (vodPosition === 0) {
      vodPosition++;
    }

    const response = await this._request({
      url: `/${API_URLS.ADD_USER_RECENTLY_WATCHED}`,
      apiVersion: V2,
      method: API_METHODS.POST,
      headers: {
        Authorization: `Bearer ${userData.access_token}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-API-Live-Key': process.env.APP_LIVE_KEY,
      },
      data: {
        content_id: videoID,
        type: vodType,
        position: vodPosition,
        ...(seriesID && { series_id: seriesID }),
      },
    });

    if (!response) {
      await refreshTokenOnOauth();
    } else {
      return response;
    }
  };

  deleteRecentlyWatched = async (videoID) => {
    const userData = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA));

    const timestamp = new Date().getTime();

    const response = await this._request({
      url: `/${API_URLS.REMOVE_USER_RECENTLY_WATCHED}`,
      apiVersion: V2,
      method: API_METHODS.DELETE,
      headers: {
        'X-nocache': timestamp,
        'X-Authorization': `Bearer ${userData.access_token}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-API-Live-Key': process.env.APP_LIVE_KEY,
      },
      data: {
        video_id: videoID,
      },
    });

    if (!response) {
      await refreshTokenOnOauth();
    } else {
      return response;
    }
  };

  getProgress = async (videoID) => {
    const userData = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA));

    const response = await this._request({
      url: `/${API_URLS.GET_PROGRESS}`,
      apiVersion: V2,
      method: API_METHODS.GET,
      headers: {
        Authorization: `Bearer ${userData.access_token}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-API-Live-Key': process.env.APP_LIVE_KEY,
      },
      params: {
        video_id: videoID,
      },
    });

    if (!response) {
      await refreshTokenOnOauth();
    } else {
      return response;
    }
  };

  addProgress = async (videoID, position, duration) => {
    const userData = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA));

    const response = await this._request({
      url: `/${API_URLS.ADD_PROGRESS}`,
      apiVersion: V2,
      method: API_METHODS.POST,
      headers: {
        Authorization: `Bearer ${userData.access_token}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-API-Live-Key': process.env.APP_LIVE_KEY,
      },
      data: {
        video_id: videoID,
        position,
        duration,
      },
    });

    if (!response) {
      await refreshTokenOnOauth();
    } else {
      return response;
    }
  };

  getSeriesProgress = async (seriesID) => {
    const userData = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA));

    const response = await this._request({
      url: `/${API_URLS.GET_SERIES_PROGRESS}`,
      apiVersion: V2,
      method: API_METHODS.GET,
      headers: {
        Authorization: `Bearer ${userData.access_token}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-API-Live-Key': process.env.APP_LIVE_KEY,
      },
      params: {
        series_id: seriesID,
      },
    });

    if (!response) {
      await refreshTokenOnOauth();
    } else {
      return response;
    }
  };

  _deleteAccountRequest = null;

  // Sends the delete-account confirmation email. Not retried (each attempt sends an email), and
  // repeated calls while one is in flight share the same request.
  deleteAccount = () => {
    if (this._deleteAccountRequest) return this._deleteAccountRequest;

    const userData = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA));

    this._deleteAccountRequest = this._request({
      url: `/${API_URLS.DELETE_ACCOUNT}`,
      apiVersion: V2,
      method: API_METHODS.POST,
      retries: 1,
      headers: {
        Authorization: `Bearer ${userData.access_token}`,
        'Content-Type': 'application/json',
        'X-API-Live-Key': process.env.APP_LIVE_KEY,
      },
      data: {
        method: 'email',
        lang: localStorage.getItem(LOCAL_STORAGE_KEYS.LANGUAGE_CODE) || 'en',
      },
    }).finally(() => {
      this._deleteAccountRequest = null;
    });

    return this._deleteAccountRequest;
  };

  addSeriesProgress = async (videoID, seriesID, episodeNumber, seasonNumber, position) => {
    const userData = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA));

    const response = await this._request({
      url: `/${API_URLS.ADD_SERIES_PROGRESS}`,
      apiVersion: V2,
      method: API_METHODS.POST,
      headers: {
        Authorization: `Bearer ${userData.access_token}`,
        'Content-Type': 'application/json',
        'X-API-Live-Key': process.env.APP_LIVE_KEY,
      },
      data: {
        series_id: seriesID,
        episode_id: episodeNumber,
        season_id: seasonNumber,
        video_id: videoID,
        position: position,
      },
    });

    if (!response) {
      await refreshTokenOnOauth();
    } else {
      return response;
    }
  };
}

const userService = new UserService();

export { userService as UserService };
