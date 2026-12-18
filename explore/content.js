// Snapshot for the venues that consume their projection at startup.
import {fetchReleases} from './release-feed.js';
export {asset} from './release-feed.js';

const entries = await fetchReleases().catch(() => []);
export const released = type => entries.filter(entry => entry.type === type);
