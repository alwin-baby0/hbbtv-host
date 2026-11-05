import axios from 'axios';
import fallbackConfig from '../../../public/static/config/config.json';
import { LOCAL_STORAGE_KEYS } from '../../constants/globalConstants';

const CONFIG_URL = process.env.APP_CONFIG_URL;
const CONFIG_ENV = process.env.APP_CONFIG_ENV;
const FETCH_TIMEOUT = 3000;
const ONE_HOUR_MS = 60 * 60 * 1000;
const URL_KEYS = ['apiUrl', 'apiUrlFallback', 'authUrl', 'applicasterUrl'];

const isValidConfig = (config) => !!config?.environments?.[CONFIG_ENV];
const isValidUrl = (url) => typeof url === 'string' && url.startsWith('http');

/**
 * Base URLs from the remote config (APP_CONFIG_URL), for the APP_CONFIG_ENV environment.
 *
 * Cache-first: a valid cached config is used immediately and refreshed in the background for the
 * next launch. Without a cache, the remote config is awaited, falling back to the bundled copy.
 */
class ConfigService {
  constructor() {
    this.environment = {};
    this.apply(fallbackConfig);
  }

  async init() {
    const cached = this.readCache();
    if (cached) {
      this.apply(cached);
      this.refresh();
      return;
    }

    const remote = await this.refresh();
    this.apply(remote || fallbackConfig);
  }

  // Fetches the remote config and caches it when valid. Resolves to the config, or null on failure.
  async refresh() {
    try {
      const { data } = await axios.get(CONFIG_URL, {
        timeout: FETCH_TIMEOUT,
        // Changes hourly so the 30-day Cache-Control on the file can't pin an old copy.
        params: { cachebuster: Math.floor(Date.now() / ONE_HOUR_MS) },
      });

      if (!isValidConfig(data)) {
        throw new Error(`No "${CONFIG_ENV}" environment in remote config`);
      }

      localStorage.setItem(LOCAL_STORAGE_KEYS.REMOTE_CONFIG, JSON.stringify(data));
      return data;
    } catch (error) {
      console.warn('Remote config fetch failed:', error?.message);
      return null;
    }
  }

  readCache() {
    try {
      const cached = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.REMOTE_CONFIG));
      return isValidConfig(cached) ? cached : null;
    } catch (error) {
      return null;
    }
  }

  // Takes each URL from the config, falling back per key to the bundled config when it isn't a URL.
  apply(config) {
    const environment = config?.environments?.[CONFIG_ENV] || {};
    const fallbackEnvironment = fallbackConfig.environments[CONFIG_ENV] || {};

    this.environment = URL_KEYS.reduce((urls, key) => {
      urls[key] = isValidUrl(environment[key]) ? environment[key] : fallbackEnvironment[key];
      return urls;
    }, {});
  }

  get apiUrl() {
    return this.environment.apiUrl;
  }

  get apiUrlFallback() {
    return this.environment.apiUrlFallback;
  }

  get authUrl() {
    return this.environment.authUrl;
  }

  get applicasterUrl() {
    return this.environment.applicasterUrl;
  }
}

export default new ConfigService();
