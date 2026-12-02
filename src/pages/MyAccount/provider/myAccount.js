import { AuthorizationService, UserService } from '../../../Services';
import { LOCAL_STORAGE_KEYS, RAIL_TYPES, TRANSLATIONS } from '../../../constants/globalConstants';
import { parseVodUserContentData } from '../../../Models';
import { clearRecentlyWatchedLocal, t } from '../../../utils';

export default async function (page) {
  AuthorizationService.clearPollingInterval();

  const response = !localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA)
    ? await AuthorizationService.getDeviceCode()
    : {};

  response?.data && localStorage.setItem(LOCAL_STORAGE_KEYS.DEVICE_CODE, response.data.device_code);

  const recentlyWatched = localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA)
    ? await UserService.getRecentlyWatched()
    : undefined;

  if (recentlyWatched === undefined) {
    clearRecentlyWatchedLocal();
  }

  const parsedMovies = localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA)
    ? parseVodUserContentData({
        data: {
          railTitle: t(TRANSLATIONS.CONTINUE_WATCHING),
          railType: RAIL_TYPES.CONTINUE_WATCHING,
          entry: recentlyWatched.data.recently_watched,
        },
      })
    : undefined;

  const favorites = localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA)
    ? await UserService.getFavorites()
    : undefined;

  const parsedFavorites = localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA)
    ? parseVodUserContentData({
        data: {
          railTitle: t(TRANSLATIONS.FAVORITES),
          railType: RAIL_TYPES.FAVORITES,
          entry: favorites.data.favorites,
        },
      })
    : undefined;

  const deviceCode = response && response.data ? response.data.device_code : '';
  const verificationUri = response && response.data ? response.data.verification_uri_complete : '';

  if (!localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA)) {
    await AuthorizationService.setDeviceCodeStatusInterval(deviceCode);
  }

  page.props = {
    deviceCode,
    verificationUri,
    recentlyWatched,
    favorites,
    parsedMovies,
    parsedFavorites,
  };
}
