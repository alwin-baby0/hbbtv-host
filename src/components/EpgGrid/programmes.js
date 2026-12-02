// API answers into plain objects, and lookups in a channel's programmes. No Lightning, no fetching.
//
// A channel's programmes are an array of { id, title, summary, start, end } (times in ms), sorted by
// start. A programme is on air from `start` (included) to `end` (excluded).

/** A channel of the `channels` endpoint: { id, title, icon, url } */
export const parseChannel = (raw) => ({
  id: raw.id,
  title: raw.title,
  icon: raw.images?.[0]?.logo,
  url: raw.files?.[0]?.url,
});

/**
 * The `channels` endpoint's answer: a list (`entry.items`, with `entry.has_more`) or, for
 * `channel_id`, one channel (`entry`).
 * @returns {{ channels: object[], hasMore: boolean }}
 */
export const parseChannels = (data) => {
  const entry = data?.entry;
  if (!entry) return { channels: [], hasMore: false };
  if (Array.isArray(entry.items)) {
    return { channels: entry.items.map(parseChannel), hasMore: !!entry.has_more };
  }
  return { channels: [parseChannel(entry)], hasMore: false };
};

/** The `getEPG` answer: the channel's programmes, sorted by start, without invalid entries */
export const parseProgrammes = (data) => {
  const items = data?.entry?.items;
  if (!Array.isArray(items)) return [];
  const programmes = [];
  for (const item of items) {
    const start = item.start_timestamp?.ms;
    const end = item.end_timestamp?.ms;
    if (typeof start !== 'number' || typeof end !== 'number' || end <= start) continue;
    programmes.push({ id: item.id, title: item.title, summary: item.description, start, end });
  }
  // The API sends them in order; sorting only costs a pass when it does
  for (let i = 1; i < programmes.length; i++) {
    if (programmes[i].start < programmes[i - 1].start) {
      programmes.sort((a, b) => a.start - b.start);
      break;
    }
  }
  return programmes;
};

/** Index of the last programme starting at or before `time`, or -1 (binary search) */
const lastStartingBy = (programmes, time) => {
  let low = 0;
  let high = programmes.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (programmes[mid].start <= time) {
      found = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return found;
};

/** Index of the programme on air at `time`, or -1 (in a gap, before the first or after the last) */
export const indexAt = (programmes, time) => {
  const index = lastStartingBy(programmes, time);
  return index >= 0 && time < programmes[index].end ? index : -1;
};

/**
 * Index of the programme on air at `time`, or else the one nearest to it in time (in a gap: the one
 * that ended last or starts next, whichever is closer). -1 only for no programmes.
 */
export const nearestIndex = (programmes, time) => {
  if (!programmes.length) return -1;
  const before = lastStartingBy(programmes, time);
  if (before >= 0 && time < programmes[before].end) return before;
  if (before < 0) return 0;
  if (before === programmes.length - 1) return before;
  const after = before + 1;
  return time - programmes[before].end <= programmes[after].start - time ? before : after;
};

/**
 * The programmes overlapping the time [from, to): indexes [first, end) (end excluded), empty when
 * first === end. Binary searches, assuming programmes don't overlap each other (as the API sends them).
 */
export const rangeOverlapping = (programmes, from, to) => {
  // first: the first programme ending after `from`
  let low = 0;
  let high = programmes.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (programmes[mid].end > from) high = mid;
    else low = mid + 1;
  }
  const first = low;
  // end: the first programme starting at or after `to`
  high = programmes.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (programmes[mid].start < to) low = mid + 1;
    else high = mid;
  }
  return [first, Math.max(first, low)];
};

/** The programme on air at `now`, or null */
export const liveProgramme = (programmes, now) => {
  const index = indexAt(programmes, now);
  return index >= 0 ? programmes[index] : null;
};
