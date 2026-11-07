import { ConfigService } from '../Services/ConfigService';

const ONE_HOUR_MS = 60 * 60 * 1000;
const ONE_DAY_MS = 24 * ONE_HOUR_MS;

// One formatter per time zone: creating them is slow on TVs.
const formatters = {};

/**
 * Offset (ms) of `timeZone`'s wall clock from UTC at `instant`.
 * Falls back to the device's own offset when the browser can't resolve the time zone
 * (no formatToParts before Chrome 57, or an unknown zone name).
 *
 * @param {string} timeZone IANA time zone name, e.g. 'Europe/Berlin'.
 * @param {number} instant Timestamp (ms).
 * @returns {number} Offset in ms; positive east of UTC.
 */
const getTimeZoneOffset = (timeZone, instant) => {
  try {
    if (!formatters[timeZone]) {
      formatters[timeZone] = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hour12: false,
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric',
      });
    }

    const parts = {};
    formatters[timeZone].formatToParts(instant).forEach(({ type, value }) => {
      parts[type] = Number(value);
    });

    // Some engines format midnight as hour 24.
    const wallClock = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour % 24,
      parts.minute,
      parts.second
    );
    return wallClock - (instant - (instant % 1000));
  } catch (error) {
    return -new Date(instant).getTimezoneOffset() * 60 * 1000;
  }
};

/**
 * Hours of the day (in the schedule's time zone) at which the feed refreshes, ascending.
 *
 * @param {{ mode: 'hourly' | 'daily'; everyHours?: number; hours?: number[] }} schedule
 * @returns {number[]} Hours 0–23.
 */
const getBoundaryHours = ({ mode, everyHours, hours }) => {
  if (mode === 'daily') {
    return hours.slice().sort((a, b) => a - b);
  }

  // hourly: every `everyHours` hours, anchored to midnight.
  const boundaryHours = [];
  for (let hour = 0; hour < 24; hour += everyHours) {
    boundaryHours.push(hour);
  }
  return boundaryHours;
};

/**
 * Refresh boundaries around `now`, as timestamps: the last one at or before `now` and the next one
 * after it.
 *
 * @param {number} now Timestamp (ms).
 * @returns {{ last: number; next: number }} Timestamps (ms).
 */
const getFeedRefreshBoundaries = (now) => {
  const { schedule } = ConfigService.contentFeed;
  const { timeZone } = schedule;
  const offset = getTimeZoneOffset(timeZone, now);
  // "Wall-clock" times: timestamps shifted by the offset so that reading them as UTC gives the local
  // time in `timeZone`. That makes local midnight a plain multiple of ONE_DAY_MS.
  const wallNow = now + offset;
  const wallDayStart = wallNow - (wallNow % ONE_DAY_MS);
  const boundaryHours = getBoundaryHours(schedule);

  // Every boundary of yesterday, today and tomorrow, as wall-clock times (ascending), e.g. for
  // daily [6, 19]: yesterday 06:00, yesterday 19:00, today 06:00, today 19:00, tomorrow 06:00, ...
  // Today alone isn't enough: before the first boundary of the day (05:00) the last one was
  // yesterday (19:00), and after the last one (20:00) the next one is tomorrow (06:00).
  const wallBoundaries = [];
  for (let day = -1; day <= 1; day++) {
    boundaryHours.forEach((hour) => {
      // wallDayStart is today's midnight, so shift by whole days, then by the boundary hour.
      wallBoundaries.push(wallDayStart + day * ONE_DAY_MS + hour * ONE_HOUR_MS);
    });
  }

  // Convert the boundaries around `now` to timestamps with the offset at each boundary, so a
  // daylight saving change between now and the boundary keeps the configured local hour.
  let lastIndex = 0;
  wallBoundaries.forEach((wallBoundary, index) => {
    if (wallBoundary <= wallNow) lastIndex = index;
  });
  const boundaries = wallBoundaries
    .slice(Math.max(lastIndex - 1, 0), lastIndex + 3)
    .map((wallBoundary) => {
      const guess = wallBoundary - offset;
      return wallBoundary - getTimeZoneOffset(timeZone, guess);
    });

  let last = boundaries[0];
  let next = boundaries[boundaries.length - 1];
  boundaries.forEach((boundary) => {
    if (boundary <= now) last = boundary;
  });
  for (let i = boundaries.length - 1; i >= 0; i--) {
    if (boundaries[i] > now) next = boundaries[i];
  }

  return { last, next };
};

/**
 * Most recent refresh boundary at or before `now`.
 *
 * @param {number} [now=Date.now()] Timestamp (ms).
 * @returns {number} Timestamp (ms); -Infinity when automatic refresh is disabled, so a fetched feed
 *   never counts as stale.
 */
export const lastFeedRefreshBoundary = (now = Date.now()) =>
  ConfigService.contentFeed.enabled ? getFeedRefreshBoundaries(now).last : -Infinity;

/**
 * Time remaining until the next refresh boundary.
 *
 * @param {number} [now=Date.now()] Timestamp (ms).
 * @returns {number | null} ms until the next boundary; null when automatic refresh is disabled.
 */
export const msToNextFeedRefresh = (now = Date.now()) =>
  ConfigService.contentFeed.enabled ? getFeedRefreshBoundaries(now).next - now : null;
