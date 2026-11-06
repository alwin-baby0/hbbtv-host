// TEMP: fixed full-hour interval (UTC). Will be replaced by the contentFeed schedule from ConfigService.
// Lower it (e.g. 2 * 60 * 1000) to test refreshes without waiting an hour.
const FEED_REFRESH_INTERVAL_MS = 60 * 60 * 1000;

// Most recent refresh boundary at or before `now`.
export const lastFeedRefreshBoundary = (now = Date.now()) =>
  now - (now % FEED_REFRESH_INTERVAL_MS);

// ms remaining until the next refresh boundary.
export const msToNextFeedRefresh = (now = Date.now()) =>
  FEED_REFRESH_INTERVAL_MS - (now % FEED_REFRESH_INTERVAL_MS);
