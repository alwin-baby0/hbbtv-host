// The new EPG grid's data store: one for the whole app session, so programmes are fetched once per
// channel and reused by every list (All, genres, a channel opened from Home) and later visits.
import EpgStore from '../../components/EpgGrid/EpgStore.js';
import { epgApi } from './epgApi.js';

export const epgStore = new EpgStore({ api: epgApi });
