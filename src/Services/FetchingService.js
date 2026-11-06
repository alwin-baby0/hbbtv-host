import axios from 'axios';
import { createApiCtx } from './utils';
import { refreshTokenOnOauth } from '../utils';
import { Metrics } from '@firebolt-js/sdk';
import { getDeviceInfo, getDeviceType } from '../utils/device';
import { LOCAL_STORAGE_KEYS, LOG_LEVEL } from '../constants/globalConstants';
import { LoggingService } from './LoggingService/index.js';
import { ConfigService } from './ConfigService/index.js';

export default class FetchingService {
  // we create static instance of axios to be unique throught the project
  static axiosInstance = null;
  // set on the first request, from ConfigService (read then, as it loads during app startup)
  static activeBaseUrl = null;
  static baseUrlResolved = false;

  static init() {
    if (FetchingService.axiosInstance) return;

    FetchingService.axiosInstance = axios.create({
      params: {
        ctx: createApiCtx(),
      },
    });
  }

  static async refreshCtx() {
    if (window.Didomi) {
      const userConsent = await window.Didomi.getCurrentUserStatus();
      const userNotice = await window.Didomi.getConfig();
      localStorage.setItem(LOCAL_STORAGE_KEYS.USER_CONSENT, JSON.stringify(userConsent));
      localStorage.setItem(LOCAL_STORAGE_KEYS.DIDOMI_CONFIG, JSON.stringify(userNotice));
    }

    FetchingService.axiosInstance.defaults.params.ctx = createApiCtx();
  }

  // propery to check if we are fetching currently
  #loading = false;

  get loading() {
    return this.#loading;
  }

  /**
   * Generic function for fetching
   * @param {string} url url to the endpoint
   * @param {string} method GET | PUT | DELETE...
   * @param {object} params params to pass to request
   * @param {number} retries max attempts; pass 1 for non-idempotent calls
   * @returns {Promise<any>} Returns Promise to await the request result
   */
  async _request({ url, retries = 3, ...options }) {
    this.#loading = true;

    const attempt = async (fullUrl) => {
      let lastErr;

      for (let i = 0; i < retries; i++) {
        try {
          const authDeviceCode = localStorage.getItem(LOCAL_STORAGE_KEYS.AUTH_DEVICE_CODE);

          return await FetchingService.axiosInstance({
            url: fullUrl,
            ...options,
            headers: {
              ...(options && options.headers ? options.headers : {}),
              ...(options && options.headers && options.headers.Authorization
                ? {}
                : { Authorization: `Bearer ${authDeviceCode}` }),
            },
          });
        } catch (err) {
          const status = err?.response?.status;
          lastErr = err;

          if (!status) continue; // network error → retry
          if (i < retries - 1) {
            await new Promise((resolve) => setTimeout(resolve, 1000));
          } else {
            throw err;
          }
        }
      }

      throw lastErr;
    };

    try {
      //Decide about api url initially
      if (!FetchingService.baseUrlResolved) {
        try {
          const res = await attempt(ConfigService.apiUrl + url); //for testing remove +url since dummy api doesn't support that
          FetchingService.activeBaseUrl = ConfigService.apiUrl;
          FetchingService.baseUrlResolved = true;
          return this.#onSuccess(res);
        } catch (err) {
          const status = err?.response?.status;

          // if (status && String(status)[0] === '5') {
          if (!status) {
            console.warn('Primary API failed, switching to fallback');
            FetchingService.activeBaseUrl = ConfigService.apiUrlFallback;
            FetchingService.baseUrlResolved = true;

            const res = await attempt(ConfigService.apiUrlFallback + url);
            return this.#onSuccess(res);
          }

          throw err;
        }
      }

      //Regular flow
      const res = await attempt(FetchingService.activeBaseUrl + url);
      return this.#onSuccess(res);
    } catch (err) {
      return this.#onError(err);
    }
  }

  #onSuccess = (response) => {
    this.#loading = false;
    return response;
  };

  #onError = (error, url) => {
    this.#loading = false;
    const deviceType = getDeviceType();
    deviceType === 'metrological' &&
      Metrics.error(
        Metrics.ErrorType.MEDIA,
        error.response ? error.response.status.toString() : '500',
        error.response ? error.response.data : error.message,
        true
      );

    if (error.response) {
      // Request was made but server responded with something
      // other than 2xx
      console.error('Status:', error.response.status);
      console.error('Data:', error.response.data);
      console.error('Headers:', error.response.headers);

      error.response.status === 401 && refreshTokenOnOauth();
    } else {
      // Something else happened while setting up the request
      // triggered the error
      console.error('Error Message:', error.message);
    }

    const deviceInfo = getDeviceInfo();

    LoggingService.postLog(LOG_LEVEL.ERROR, deviceInfo, {
      message: 'API call failed',
      error,
    });

    return error.response || error.message;
  };
}
