import { AuthorizationService, DidomiService } from '../Services';
import { LOCAL_STORAGE_KEYS } from '../constants/globalConstants';
import { Router } from '@lightningjs/sdk';

// English texts, used when the settings have no translation for a key (bundled, so in src: Vite
// doesn't allow importing files from public/)
import defTr from '../static/translations/en.json';

export function clamp(number, min, max) {
  return Math.max(min, Math.min(number, max));
}

export function capitalizeFirstLetter(str) {
  if (typeof str !== 'string' || str.length === 0) {
    return str; // Handle non-string or empty inputs
  }
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export async function hideElementsAndCheckCmp() {
  if (!window.hbbtvApp) await checkCMP()
  hideElements()
}

export function hideElements() {
  window.homepageLoaded = true;
  if (window.hideHbbtvSplash) window.hideHbbtvSplash()
  if (window.hideSplash) window.hideSplash()
  if (window.hideHbbtvLoader) setTimeout(window.hideHbbtvLoader, 200)
  if (window.hideAppLoader) setTimeout(window.hideAppLoader, 200)
  if (window.enableRedButton) window.enableRedButton()
}

export async function checkCMP() {
  await DidomiService.init();
  // Didomi didn't load in time; if it arrives later, the next page's check shows the notice
  if (!DidomiService.isReady) return;
  const userNotice = window.Didomi.getConfig();

  if (Router.getHistory().length) {
    return;
  }

  let userConsent = await window.Didomi.getCurrentUserStatus();

  let isDeclined = true;
  Object.keys(userConsent.purposes).forEach((key) => {
    if (userConsent.purposes[key].enabled) {
      isDeclined = false;
    }
  });

  if (window.Didomi && (isDeclined || userNotice.notice.daysBeforeShowingAgain <= 0)) {
    await window.Didomi.notice.show();
  }

  window.didomiOnReady &&
    window.didomiOnReady.push(async () => {
      userConsent = await window.Didomi.getCurrentUserStatus();
      localStorage.setItem(LOCAL_STORAGE_KEYS.USER_CONSENT, JSON.stringify(userConsent));

      localStorage.setItem(LOCAL_STORAGE_KEYS.DIDOMI_CONFIG, JSON.stringify(userNotice));
    });

  return true;
}

/**
 * Logs the user out: removes the stored user data, stops device-code polling and reloads the
 * current route.
 */
export function logout() {
  localStorage.removeItem(LOCAL_STORAGE_KEYS.USER_DATA);
  AuthorizationService.clearPollingInterval();
  Router.reload();
}

export async function refreshTokenOnOauth() {
  const refreshResponse = await AuthorizationService.refreshToken();

  if (refreshResponse?.data?.error || !refreshResponse || typeof refreshResponse === 'string') {
    localStorage.removeItem(LOCAL_STORAGE_KEYS.USER_DATA);
  } else {
    localStorage.setItem(LOCAL_STORAGE_KEYS.USER_DATA, JSON.stringify(data));
  }
  window.location.reload();
}

/**
 * Saves the recently-watched response locally, replacing any previous copy
 * (see UserService.getRecentlyWatched).
 */
export function saveRecentlyWatchedLocal(data) {
  localStorage.setItem(LOCAL_STORAGE_KEYS.RECENTLY_WATCHED, JSON.stringify(data));
}

/**
 * Removes the locally saved recently-watched response (see UserService.getRecentlyWatched).
 */
export function clearRecentlyWatchedLocal() {
  localStorage.removeItem(LOCAL_STORAGE_KEYS.RECENTLY_WATCHED);
}

function readRecentlyWatchedLocal() {
  return JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.RECENTLY_WATCHED) || 'null');
}

// IDs may come back as numbers or strings, so compare them as strings.
function isSameVideo(entry, videoId) {
  return String(entry.id) === String(videoId);
}

function findLocalItem(saved, videoId) {
  return saved?.recently_watched?.find((entry) => isSameVideo(entry, videoId));
}

/**
 * Saved resume position for a video from the local recently-watched copy, or undefined
 * if it isn't stored locally.
 */
export function getLocalProgress(videoId) {
  return findLocalItem(readRecentlyWatchedLocal(), videoId)?.progress?.position;
}

/**
 * Updates the resume position of a video in the local recently-watched copy, so it stays in
 * step with what the player saved to the API. Does nothing if the video isn't stored locally.
 */
export function updateLocalProgress(videoId, position) {
  if (position == 0) return
  const saved = readRecentlyWatchedLocal();
  const item = findLocalItem(saved, videoId);
  if (!item) return;

  item.progress = { ...item.progress, position };
  saveRecentlyWatchedLocal(saved);
}

/**
 * Removes a video from the local recently-watched copy (e.g. when it has been watched to the end).
 */
export function removeLocalRecentlyWatched(videoId) {
  const saved = readRecentlyWatchedLocal();
  const index = saved?.recently_watched?.findIndex((entry) => isSameVideo(entry, videoId)) ?? -1;
  if (index === -1) return;

  saved.recently_watched.splice(index, 1);
  if (typeof saved.total === 'number') saved.total = Math.max(0, saved.total - 1);
  saveRecentlyWatchedLocal(saved);
}

/**
 * @param { keyof typeof defTr } key
 */
export function t(key) {
  const translations = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.SETTINGS)).translation;
  return translations && translations[key] ? translations[key] : defTr[key];
}
