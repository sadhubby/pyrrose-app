import { describe, expect, it } from 'vitest';
import flowerCatalog from '../src/catalog/flowers.json';
import extrasCatalog from '../src/catalog/extras.json';
import { validateBouquet } from '../src/bouquet/schema.js';
import { STARTER } from '../src/creator/draft.js';
import {
  balanceHint, blocker, canAdd, canDecrease, canIncrease, cascadeHint, describeBouquet, extrasTotal, fillerHint,
  meaningLine, stemTotal, SWATCHES, textLength, trailingTotal, withShape,
} from '../src/creator/rules.js';
import { shapeThumb } from '../src/creator/thumbs.js';

const catalogs = { flowers: flowerCatalog.flowers, extras: extrasCatalog.extras };
const b = (over = {}) => ({ ...STARTER, filler: [], greenery: [], trailing: [], ...over });
const roses = (count) => ({ flower: 'rose', color: 'red', count });
const tulips = (count) => ({ flower: 'tulip', color: 'yellow', count });

describe('totals and caps', () => {
  it('adds up each list', () => {
    const x = b({ stems: [roses(3), tulips(4)], filler: [{ id: 'babys-breath', count: 5 }], greenery: [{ id: 'fern', count: 2 }], trailing: [{ id: 'ivy', count: 2 }] });
    expect([stemTotal(x), extrasTotal(x), trailingTotal(x)]).toEqual([7, 7, 2]);
  });

  it('stops one entry at 12', () => {
    expect(canIncrease(b({ stems: [roses(12)] }), 'stems', 0)).toEqual({ ok: false, reason: '12 is the most for one kind' });
    expect(canIncrease(b({ stems: [roses(11)] }), 'stems', 0)).toEqual({ ok: true });
  });

  it('stops flowers at 30 in total', () => {
    const full = b({ stems: [roses(12), tulips(12), { flower: 'daisy', color: 'white', count: 6 }] });
    expect(canIncrease(full, 'stems', 2)).toEqual({ ok: false, reason: '30 flowers is the most for one bouquet' });
    expect(canAdd(full, 'stems')).toEqual({ ok: false, reason: '30 flowers is the most for one bouquet' });
    expect(canAdd(b({ stems: [roses(3)] }), 'stems')).toEqual({ ok: true });
  });

  it('stops filler and greenery at 24 together, and vines at 8', () => {
    const green = b({ filler: [{ id: 'babys-breath', count: 12 }], greenery: [{ id: 'fern', count: 12 }] });
    expect(canIncrease(green, 'greenery', 0).ok).toBe(false);
    expect(canAdd(green, 'filler').reason).toBe('24 is the most greenery and filler for one bouquet');
    const vines = b({ trailing: [{ id: 'ivy', count: 8 }] });
    expect(canIncrease(vines, 'trailing', 0)).toEqual({ ok: false, reason: '8 vines is the most for one bouquet' });
  });
});

describe('blockers and hints', () => {
  it('blocks the flowers step with no flowers', () => {
    expect(blocker('flowers', b({ stems: [] }))).toBe('Add at least one flower');
    for (const step of ['shape', 'flowers', 'greenery', 'finishing', 'note', 'send']) expect(blocker(step, STARTER)).toBe(null);
  });

  it('suggests a focal flower when there is none', () => {
    expect(balanceHint(b({ stems: [tulips(4)] }), catalogs)).toMatch(/rose/i);
  });

  it('suggests about twice as many secondary flowers', () => {
    expect(balanceHint(b({ stems: [roses(3), tulips(2)] }), catalogs)).toMatch(/about twice as many/);
    expect(balanceHint(b({ stems: [roses(3), tulips(6)] }), catalogs)).toBe(null);
  });

  it('suggests filler under twice the focal stems', () => {
    expect(fillerHint(b({ stems: [roses(3)], filler: [{ id: 'babys-breath', count: 5 }] }), catalogs)).toMatch(/baby's breath/i);
    expect(fillerHint(b({ stems: [roses(3)], filler: [{ id: 'babys-breath', count: 6 }] }), catalogs)).toBe(null);
  });

  it('points a cascade at its vines', () => {
    expect(cascadeHint(b({ shape: 'cascade', trailing: [{ id: 'ivy', count: 2 }] }))).toMatch(/step 3/);
    expect(cascadeHint(b({ shape: 'round' }))).toBe(null);
  });
});

describe('cascade keeps its vines', () => {
  // The schema refuses a cascade with no trailing vine, and an invalid draft
  // is dropped on reload, so the creator must never make one.
  const starter = validateBouquet(STARTER, catalogs).bouquet;

  it('adds ivy when a cascade is picked with no vines', () => {
    const c = withShape(starter, 'cascade');
    expect(c.shape).toBe('cascade');
    expect(c.trailing).toEqual([{ id: 'ivy', count: 2 }]);
    expect(validateBouquet(c, catalogs).ok).toBe(true);
    expect(starter.trailing).toEqual([]); // the input is not changed
  });

  it('keeps vines already chosen, and adds none for other shapes', () => {
    const jasmine = { ...starter, trailing: [{ id: 'jasmine', count: 1 }] };
    expect(withShape(jasmine, 'cascade').trailing).toEqual([{ id: 'jasmine', count: 1 }]);
    expect(withShape(starter, 'posy')).toEqual({ ...starter, shape: 'posy' });
  });

  it("won't take a cascade's last vine away", () => {
    const one = b({ shape: 'cascade', trailing: [{ id: 'ivy', count: 1 }] });
    expect(canDecrease(one, 'trailing', 0)).toEqual({ ok: false, reason: 'A cascade needs at least one vine' });
    const two = b({ shape: 'cascade', trailing: [{ id: 'ivy', count: 1 }, { id: 'jasmine', count: 1 }] });
    expect(canDecrease(two, 'trailing', 0)).toEqual({ ok: true });
    expect(canDecrease(b({ trailing: [{ id: 'ivy', count: 1 }] }), 'trailing', 0)).toEqual({ ok: true });
    expect(canDecrease(b({ stems: [roses(1)] }), 'stems', 0)).toEqual({ ok: true });
  });
});

describe('words', () => {
  it('gives a meaning line, colour meaning first', () => {
    // The row's title already names it, so the line is the meaning alone.
    expect(meaningLine({ flower: 'rose', color: 'red', count: 1 }, catalogs)).toBe('Romantic love');
    expect(meaningLine({ flower: 'peony', color: 'blush', count: 1 }, catalogs)).toBe('Bashfulness');
    expect(meaningLine({ id: 'eucalyptus', count: 1 }, catalogs)).toBe('Protection');
  });

  it('describes the starter bouquet', () => {
    expect(describeBouquet(validateBouquet(STARTER, catalogs).bouquet, catalogs))
      .toBe("3 red roses, 3 baby's breath, 3 eucalyptus, kraft paper, satin ribbon (bow)");
  });

  it('makes plurals', () => {
    const words = describeBouquet(b({
      stems: [{ flower: 'daisy', color: 'white', count: 2 }, { flower: 'ranunculus', color: 'coral', count: 2 },
        { flower: 'lavender', color: 'purple', count: 2 }, { flower: 'lily', color: 'white', count: 1 }],
      wrap: { id: 'none' }, ribbon: { id: 'none' }, accents: ['pearls'],
    }), catalogs);
    expect(words).toBe('2 white daisies, 2 coral ranunculus, 2 purple lavender, 1 white lily, bare stems, pearl strand');
  });

  it('counts text the way the schema does', () => {
    expect(textLength('🌹ab')).toBe(3);
    const r = validateBouquet({ ...STARTER, note: { message: '🌹'.repeat(501) } }, catalogs);
    expect(r.errors[0].message).toContain(`is ${textLength('🌹'.repeat(501))} characters`);
  });

  it('has five swatches each, led by the catalog default', () => {
    const def = (id) => catalogs.extras.find((e) => e.id === id).defaultColor;
    expect(SWATCHES.wrap[0]).toBe(def('kraft'));
    expect(SWATCHES.ribbon[0]).toBe(def('satin'));
    for (const list of Object.values(SWATCHES)) {
      expect(list).toHaveLength(5);
      for (const c of list) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe('shape thumbnails', () => {
  const starter = validateBouquet(STARTER, catalogs).bouquet;

  it('draws each shape as coloured text', () => {
    const round = shapeThumb(starter, 'round', catalogs);
    expect(round.startsWith('<pre')).toBe(true);
    expect(round).toContain('<span style="color:');
    expect(shapeThumb(starter, 'cascade', catalogs)).not.toBe(round);
  });

  it('is quick', () => {
    shapeThumb(starter, 'posy', catalogs); // first call builds the recipes' caches
    for (const shape of ['round', 'posy', 'cascade', 'biedermeier']) {
      const t0 = performance.now();
      shapeThumb(starter, shape, catalogs);
      expect(performance.now() - t0).toBeLessThan(150);
    }
  });
});
