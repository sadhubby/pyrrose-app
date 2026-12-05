// Draws the share picture off the page, so the send step stays smooth.
// Answers { bouquet } with { blob } or { error }. Its caches (the
// high-detail flower shapes the picture needs) go when it is closed.
// Contract: docs/architecture/small-known-issues.md.
import flowerCatalog from '../catalog/flowers.json';
import extrasCatalog from '../catalog/extras.json';
import { bouquetPicture } from './drawPicture.js';

const catalogs = { flowers: flowerCatalog.flowers, extras: extrasCatalog.extras };

self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ blob: await bouquetPicture(data.bouquet, catalogs) });
  } catch (e) {
    self.postMessage({ error: String(e?.message ?? e) });
  }
};
