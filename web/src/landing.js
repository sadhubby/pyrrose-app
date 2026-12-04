// Landing page: "Make a bouquet", or "Continue your bouquet" when a draft is
// saved on this device, with a way to start over.
import catalog from './catalog/flowers.json';
import extrasCatalog from './catalog/extras.json';
import { createDraftStore, hasDraft } from './creator/draft.js';

let storage = null;
try { storage = window.localStorage; } catch { /* no saved drafts */ }

if (storage && hasDraft(storage)) {
  const make = document.getElementById('make');
  const over = document.getElementById('start-over');
  make.textContent = 'Continue your bouquet';
  over.hidden = false;
  over.onclick = () => {
    if (!confirm('Start a new bouquet? The one you were making will be cleared.')) return;
    createDraftStore({ storage, catalogs: { flowers: catalog.flowers, extras: extrasCatalog.extras } }).reset();
    location.href = make.href;
  };
}
