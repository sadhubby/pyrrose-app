import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import flowerCatalog from '../src/catalog/flowers.json';
import extrasCatalog from '../src/catalog/extras.json';
import { validateBouquet } from '../src/bouquet/schema.js';
import { createDraftStore, DRAFT_KEY, hasDraft, STARTER } from '../src/creator/draft.js';

const catalogs = { flowers: flowerCatalog.flowers, extras: extrasCatalog.extras };

function memoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}
const throwing = {
  getItem() { throw new Error('denied'); },
  setItem() { throw new Error('quota'); },
  removeItem() { throw new Error('denied'); },
};

/** The starter bouquet as the store holds it: validated, with some seed. */
const starterLike = () => ({ ...validateBouquet({ ...STARTER, seed: 1 }, catalogs).bouquet, seed: expect.any(Number) });

describe('draft store', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('starts from the starter bouquet', () => {
    expect(validateBouquet(STARTER, catalogs).ok).toBe(true);
    const store = createDraftStore({ storage: memoryStorage(), catalogs });
    expect(store.get()).toEqual({ step: 0, visited: 0, bouquet: starterLike() });
    expect(store.get().bouquet.stems).toEqual([{ flower: 'rose', color: 'red', count: 3 }]);
  });

  it('saves after the debounce and restores', () => {
    const storage = memoryStorage();
    const store = createDraftStore({ storage, catalogs });
    store.update((d) => { d.step = 2; d.visited = 2; d.bouquet.shape = 'posy'; });
    expect(storage.getItem(DRAFT_KEY)).toBe(null);
    vi.advanceTimersByTime(300);
    expect(createDraftStore({ storage, catalogs }).get()).toEqual(store.get());
  });

  it('keeps the cream paper choice in the draft', () => {
    const storage = memoryStorage();
    const store = createDraftStore({ storage, catalogs });
    store.update((d) => { d.bouquet.paper = 'cream'; });
    store.flush();
    expect(createDraftStore({ storage, catalogs }).get().bouquet.paper).toBe('cream');
  });

  it('flush saves at once', () => {
    const storage = memoryStorage();
    const store = createDraftStore({ storage, catalogs });
    store.update((d) => ({ ...d, step: 1 }));
    store.flush();
    expect(JSON.parse(storage.getItem(DRAFT_KEY)).step).toBe(1);
  });

  it('notifies subscribers once per update', () => {
    const store = createDraftStore({ storage: memoryStorage(), catalogs });
    const seen = [];
    const off = store.subscribe((d) => seen.push(d.step));
    store.update((d) => { d.step = 1; });
    store.update((d) => { d.step = 2; });
    off();
    store.update((d) => { d.step = 3; });
    expect(seen).toEqual([1, 2]);
  });

  it('does not let a caller change the stored draft without update', () => {
    const store = createDraftStore({ storage: memoryStorage(), catalogs });
    expect(() => { store.get().bouquet.shape = 'posy'; }).toThrow(TypeError);
    store.update((d) => { d.bouquet.shape = 'posy'; });
    expect(store.get().bouquet.shape).toBe('posy');
  });

  it.each([
    ['broken JSON', '{'],
    ['null', 'null'],
    ['a count of 99', JSON.stringify({ step: 1, visited: 1, bouquet: { ...STARTER, stems: [{ flower: 'rose', color: 'red', count: 99 }] } })],
    ['a step out of range', JSON.stringify({ step: 9, visited: 9, bouquet: STARTER })],
  ])('replaces a stored draft with %s', (_name, raw) => {
    const storage = memoryStorage();
    storage.setItem(DRAFT_KEY, raw);
    expect(createDraftStore({ storage, catalogs }).get()).toEqual({ step: 0, visited: 0, bouquet: starterLike() });
  });

  it('keeps a draft whose flowers were all removed', () => {
    const storage = memoryStorage();
    const store = createDraftStore({ storage, catalogs });
    store.update((d) => { d.step = 4; d.visited = 4; d.bouquet.note = { to: 'Alex', message: 'hi' }; });
    store.update((d) => { d.step = 1; d.bouquet.stems = []; });
    store.flush();
    const again = createDraftStore({ storage, catalogs }).get();
    expect(again.bouquet.stems).toEqual([]);
    expect(again.bouquet.note).toEqual({ to: 'Alex', message: 'hi' });
    expect(again.bouquet.seed).toBe(store.get().bouquet.seed);
    expect([again.step, again.visited]).toEqual([1, 4]);
  });

  it('opens a flowerless draft on the flowers step', () => {
    const storage = memoryStorage();
    const bouquet = { ...validateBouquet(STARTER, catalogs).bouquet, stems: [] };
    storage.setItem(DRAFT_KEY, JSON.stringify({ step: 5, visited: 5, bouquet }));
    expect(createDraftStore({ storage, catalogs }).get().step).toBe(1);
  });

  it('still replaces a draft that is invalid in other ways', () => {
    const storage = memoryStorage();
    const bouquet = { ...validateBouquet(STARTER, catalogs).bouquet, stems: [], shape: 'pyramid' };
    storage.setItem(DRAFT_KEY, JSON.stringify({ step: 1, visited: 1, bouquet }));
    expect(createDraftStore({ storage, catalogs }).get()).toEqual({ step: 0, visited: 0, bouquet: starterLike() });
  });

  it('works when storage throws', () => {
    const store = createDraftStore({ storage: throwing, catalogs });
    const seen = [];
    store.subscribe((d) => seen.push(d.step));
    store.update((d) => { d.step = 1; });
    vi.advanceTimersByTime(300);
    store.flush();
    store.reset();
    expect(seen).toEqual([1, 0]);
    expect(hasDraft(throwing)).toBe(false);
  });

  it('reset gives a new starter draft and saves it', () => {
    const storage = memoryStorage();
    const store = createDraftStore({ storage, catalogs });
    store.update((d) => { d.step = 4; d.bouquet.shape = 'cascade'; });
    store.reset();
    expect(store.get()).toEqual({ step: 0, visited: 0, bouquet: starterLike() });
    expect(JSON.parse(storage.getItem(DRAFT_KEY)).step).toBe(0);
  });

  it('hasDraft is true only after a save', () => {
    const storage = memoryStorage();
    const store = createDraftStore({ storage, catalogs });
    expect(hasDraft(storage)).toBe(false);
    store.update((d) => { d.step = 1; });
    store.flush();
    expect(hasDraft(storage)).toBe(true);
  });
});
