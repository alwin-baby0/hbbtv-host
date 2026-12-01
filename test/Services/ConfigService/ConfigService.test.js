import fallbackConfig from 'src/static/config/config.json';
import { LOCAL_STORAGE_KEYS } from 'src/constants/globalConstants';

jest.mock('axios', () => ({ get: jest.fn() }));

const bundled = fallbackConfig.environments.production;
const remoteConfig = (production, contentFeed = fallbackConfig.contentFeed) => ({
  environments: { production },
  contentFeed,
});
const remoteUrls = {
  apiUrl: 'https://api.remote.example',
  apiUrlFallback: 'https://api2.remote.example',
  authUrl: 'https://auth.remote.example',
  applicasterUrl: 'https://applicaster.remote.example',
};

// A fresh ConfigService (it is a singleton created on import) for the production environment
const loadService = () => {
  let service;
  let axios;
  jest.isolateModules(() => {
    axios = require('axios');
    service = require('src/Services/ConfigService/ConfigService').default;
  });
  return { service, axios };
};

describe('ConfigService fallback config', () => {
  const env = process.env;
  beforeEach(() => {
    process.env = { ...env, APP_CONFIG_ENV: 'production', APP_CONFIG_URL: 'https://config.example/config.json' };
    localStorage.clear();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    process.env = env;
    jest.restoreAllMocks();
  });

  it('has the bundled URLs before init', () => {
    const { service } = loadService();
    expect(service.apiUrl).toBe(bundled.apiUrl);
    expect(service.authUrl).toBe(bundled.authUrl);
  });

  it('uses the bundled config when the remote config fails and nothing is cached', async () => {
    const { service, axios } = loadService();
    axios.get.mockRejectedValue(new Error('Network Error'));
    await service.init();
    expect(service.apiUrl).toBe(bundled.apiUrl);
    expect(service.apiUrlFallback).toBe(bundled.apiUrlFallback);
    expect(service.applicasterUrl).toBe(bundled.applicasterUrl);
    expect(service.contentFeed).toEqual(fallbackConfig.contentFeed);
    expect(localStorage.getItem(LOCAL_STORAGE_KEYS.REMOTE_CONFIG)).toBeNull();
  });

  it('uses the bundled config when the remote config has no production environment', async () => {
    const { service, axios } = loadService();
    axios.get.mockResolvedValue({ data: { environments: { testing: remoteUrls } } });
    await service.init();
    expect(service.apiUrl).toBe(bundled.apiUrl);
  });

  it('uses a valid remote config and caches it', async () => {
    const { service, axios } = loadService();
    axios.get.mockResolvedValue({ data: remoteConfig(remoteUrls) });
    await service.init();
    expect(service.apiUrl).toBe(remoteUrls.apiUrl);
    expect(JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.REMOTE_CONFIG)).environments.production).toEqual(remoteUrls);
  });

  it('falls back per URL when the remote config has one that is not a URL', async () => {
    const { service, axios } = loadService();
    axios.get.mockResolvedValue({ data: remoteConfig({ ...remoteUrls, authUrl: '#' }) });
    await service.init();
    expect(service.apiUrl).toBe(remoteUrls.apiUrl);
    expect(service.authUrl).toBe(bundled.authUrl);
  });

  it('uses the bundled contentFeed when the remote one is invalid', async () => {
    const { service, axios } = loadService();
    axios.get.mockResolvedValue({ data: remoteConfig(remoteUrls, { enabled: true, schedule: { mode: 'hourly', everyHours: 5, timeZone: 'UTC' } }) });
    await service.init();
    expect(service.contentFeed).toEqual(fallbackConfig.contentFeed);
  });

  it('starts from a valid cached config without waiting for the remote one', async () => {
    localStorage.setItem(LOCAL_STORAGE_KEYS.REMOTE_CONFIG, JSON.stringify(remoteConfig(remoteUrls)));
    const { service, axios } = loadService();
    axios.get.mockReturnValue(new Promise(() => {})); // never answers
    await service.init();
    expect(service.apiUrl).toBe(remoteUrls.apiUrl);
  });
});
