// The creator's draft: the bouquet being made and the step the sender is on,
// kept on the device so a reload, a closed tab or going offline loses
// nothing. Storage is passed in (localStorage in the page, a fake in tests)
// and every storage call may fail (Safari private mode, quota): the creator
// then works, it just doesn't save. DOM-free.
// Contract: docs/architecture/bouquet-creator.md.
import { validateBouquet } from '../bouquet/schema.js';

export const DRAFT_KEY = 'pyrrose:draft:v1';
/** Steps are 0..LAST_STEP: shape, flowers, greenery, finishing, note, send. */
const LAST_STEP = 5;
const FLOWERS_STEP = 1;

/** What a new draft starts from, so the preview has something to show on step 1. */
export const STARTER = deepFreeze({
  shape: 'round',
  stems: [{ flower: 'rose', color: 'red', count: 3 }],
  filler: [{ id: 'babys-breath', count: 3 }],
  greenery: [{ id: 'eucalyptus', count: 3 }],
  wrap: { id: 'kraft' },
  ribbon: { id: 'satin', style: 'bow' },
});

/**
 * @typedef {{ step: number, visited: number, bouquet: object }} Draft
 *   bouquet is a validated v2 bouquet, or one whose only fault is having no
 *   flowers yet; visited is the furthest step reached
 */

function deepFreeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}

const tryGet = (storage, key) => { try { return storage.getItem(key); } catch { return null; } };
const trySet = (storage, key, value) => { try { storage.setItem(key, value); } catch { /* not saved */ } };

/** A stored draft, if it is one this build can use; null otherwise. */
function readDraft(raw, catalogs) {
  let d;
  try { d = JSON.parse(raw); } catch { return null; }
  if (!d || typeof d !== 'object') return null;
  const stepOk = (n) => Number.isInteger(n) && n >= 0 && n <= LAST_STEP;
  if (!stepOk(d.step) || !stepOk(d.visited) || d.step > d.visited) return null;
  const r = validateBouquet(d.bouquet, catalogs);
  if (r.ok) return { step: d.step, visited: d.visited, bouquet: r.bouquet };
  // Every flower removed, to choose others: keep the rest (the note, the
  // seed) and open on the flowers step, which asks for one.
  if (Array.isArray(d.bouquet?.stems) && d.bouquet.stems.length === 0) {
    const withFlower = validateBouquet({ ...d.bouquet, stems: STARTER.stems }, catalogs);
    if (withFlower.ok) {
      return { step: Math.min(d.step, FLOWERS_STEP), visited: d.visited, bouquet: { ...withFlower.bouquet, stems: [] } };
    }
  }
  return null;
}

/** A new draft: the starter bouquet with a fresh random seed. */
const starterDraft = (catalogs) => ({ step: 0, visited: 0, bouquet: validateBouquet(STARTER, catalogs).bouquet });

/**
 * @param {{ storage: Pick<Storage, 'getItem' | 'setItem'>, catalogs: object, delay?: number }} o
 */
export function createDraftStore({ storage, catalogs, delay = 300 }) {
  const raw = tryGet(storage, DRAFT_KEY);
  /** @type {Readonly<Draft>} */
  let draft = deepFreeze((raw && readDraft(raw, catalogs)) ?? starterDraft(catalogs));
  const listeners = new Set();
  let timer = null;

  const save = () => {
    clearTimeout(timer);
    timer = null;
    trySet(storage, DRAFT_KEY, JSON.stringify(draft));
  };
  const set = (next) => {
    draft = deepFreeze(next);
    for (const fn of listeners) fn(draft);
  };

  return {
    /** The current draft; frozen, so change it only through update. */
    get: () => draft,
    /**
     * @param {(d: Draft) => Draft | void} fn gets a copy; return a new draft or change the copy
     */
    update(fn) {
      const copy = structuredClone(draft);
      set(fn(copy) ?? copy);
      clearTimeout(timer);
      timer = setTimeout(save, delay);
    },
    /** @param {(d: Draft) => void} fn @returns {() => void} unsubscribe */
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /** A new starter draft, saved at once. */
    reset() {
      set(starterDraft(catalogs));
      save();
    },
    /** Saves now (call on pagehide). */
    flush: save,
  };
}

/** Whether a draft has been saved on this device. */
export const hasDraft = (storage) => tryGet(storage, DRAFT_KEY) !== null;
