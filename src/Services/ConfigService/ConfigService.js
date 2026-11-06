import axios from 'axios';
import fallbackConfig from '../../../public/static/config/config.json';
import { LOCAL_STORAGE_KEYS } from '../../constants/globalConstants';

const CONFIG_URL = process.env.APP_CONFIG_URL;
const CONFIG_ENV = process.env.APP_CONFIG_ENV;
const FETCH_TIMEOUT = 2000;
const URL_KEYS = ['apiUrl', 'apiUrlFallback', 'authUrl', 'applicasterUrl'];

// Bundled default: every full hour, UTC.
const DEFAULT_CONTENT_FEED = fallbackConfig.contentFeed;
const HOURLY_INTERVALS = [1, 2, 3, 4, 6, 8, 12, 24];

const isValidConfig = (config) => !!config?.environments?.[CONFIG_ENV];
const isValidUrl = (url) => typeof url === 'string' && url.startsWith('http');

const isValidSchedule = (schedule) => {
  if (typeof schedule?.timeZone !== 'string' || !schedule.timeZone) return false;

  switch (schedule.mode) {
    case 'hourly':
      return HOURLY_INTERVALS.includes(schedule.everyHours);
    case 'daily':
      return (
        Array.isArray(schedule.hours) &&
        schedule.hours.length > 0 &&
        schedule.hours.every((hour) => Number.isInteger(hour) && hour >= 0 && hour <= 23)
      );
    default:
      return false;
  }
};

// schedule must be valid even when enabled is false.
const isValidContentFeed = (contentFeed) =>
  typeof contentFeed?.enabled === 'boolean' && isValidSchedule(contentFeed.schedule);

/**
 * Base URLs (for the APP_CONFIG_ENV environment) and contentFeed settings from the remote config
 * (APP_CONFIG_URL).
 *
 * Cache-first: a valid cached config is used immediately and refreshed in the background for the
 * next launch. Without a cache, the remote config is awaited, falling back to the bundled copy.
 */
class ConfigService {
  constructor() {
    this.environment = {};
    this.feedConfig = DEFAULT_CONTENT_FEED;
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
  // An invalid contentFeed is replaced as a whole by the bundled one.
  apply(config) {
    const environment = config?.environments?.[CONFIG_ENV] || {};
    const fallbackEnvironment = fallbackConfig.environments[CONFIG_ENV] || {};

    this.environment = URL_KEYS.reduce((urls, key) => {
      urls[key] = isValidUrl(environment[key]) ? environment[key] : fallbackEnvironment[key];
      return urls;
    }, {});

    this.feedConfig = isValidContentFeed(config?.contentFeed)
      ? config.contentFeed
      : DEFAULT_CONTENT_FEED;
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

  /** @returns {{ enabled: boolean; schedule: { mode: 'hourly' | 'daily'; everyHours?: number; hours?: number[]; timeZone: string } }} */
  get contentFeed() {
    return this.feedConfig;
  }
}

export default new ConfigService();
