import { API_METHODS, API_URLS, LOCAL_STORAGE_KEYS } from '../../constants/globalConstants';
import { refreshTokenOnOauth, saveRecentlyWatchedLocal } from '../../utils';
import FetchingService from '../FetchingService';
import { V2 } from '../utils';

class UserService extends FetchingService {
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

  // season_id/episode_id are IDs; season_no/episode_no are the display numbers (meta.series).
  // The episode ID is the same as the video ID.
  addSeriesProgress = async (videoID, seriesID, seasonID, seasonNumber, episodeNumber, position) => {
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
        season_id: seasonID,
        episode_id: videoID,
        season_no: seasonNumber,
        episode_no: episodeNumber,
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
