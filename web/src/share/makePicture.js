// The share picture as a PNG: drawn in a worker where the browser can draw
// off the page (OffscreenCanvas), else on the page as before. A worker that
// fails or errors falls back to the page too.
// Contract: docs/architecture/small-known-issues.md.
import { bouquetPicture } from './drawPicture.js';

/** Whether a worker can draw the picture here. */
function canDrawOffPage() {
  try {
    return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined'
      && !!new OffscreenCanvas(1, 1).getContext('2d');
  } catch {
    return false;
  }
}

/** A worker that hasn't answered by then is given up on (drawn on the page instead). */
const WORKER_TIMEOUT_MS = 15000;

const aborted = () => new DOMException('The picture was no longer needed.', 'AbortError');

/** @returns {Promise<Blob>} */
function inWorker(bouquet, signal) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./pictureWorker.js', import.meta.url), { type: 'module' });
    const timer = setTimeout(() => {
      done();
      reject(new Error('The picture worker took too long.'));
    }, WORKER_TIMEOUT_MS);
    const done = () => {
      clearTimeout(timer);
      worker.terminate();
      signal?.removeEventListener('abort', stop);
    };
    const stop = () => {
      done();
      reject(aborted());
    };
    signal?.addEventListener('abort', stop, { once: true });
    worker.onmessage = ({ data }) => {
      done();
      if (data.blob) resolve(data.blob);
      else reject(new Error(data.error || 'The picture could not be made.'));
    };
    worker.onerror = (e) => {
      e.preventDefault?.();
      done();
      reject(new Error('The picture worker failed.'));
    };
    worker.postMessage({ bouquet });
  });
}

/**
 * @param {object} bouquet a validated bouquet
 * @param {{ flowers: object[], extras: object[] }} catalogs
 * @param {{ signal?: AbortSignal }} [o] abort when the picture is no longer wanted
 * @returns {Promise<Blob>}
 */
export async function makePicture(bouquet, catalogs, { signal } = {}) {
  if (signal?.aborted) throw aborted();
  if (canDrawOffPage()) {
    try {
      return await inWorker(bouquet, signal);
    } catch (e) {
      if (e?.name === 'AbortError') throw e;
      // Fall through and draw on the page.
    }
  }
  if (signal?.aborted) throw aborted();
  return bouquetPicture(bouquet, catalogs);
}
