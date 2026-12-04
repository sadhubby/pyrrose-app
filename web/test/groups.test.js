import { describe, expect, it } from 'vitest';
import flowerCatalog from '../src/catalog/flowers.json';
import extrasCatalog from '../src/catalog/extras.json';
import { buildBouquet } from '../src/bouquet/build.js';
import { groupObjects } from '../src/bouquet/groups.js';
import { validateBouquet } from '../src/bouquet/schema.js';
import { PRESETS } from '../src/lab/presets.js';

const catalogs = { flowers: flowerCatalog.flowers, extras: extrasCatalog.extras };
const groupsOf = (input) => {
  const r = validateBouquet(input, catalogs);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return groupObjects(buildBouquet(r.bouquet, catalogs, { detail: 0.5 }).objects);
};
const preset = (id) => PRESETS.find((p) => p.id === id).bouquet;

describe('groupObjects', () => {
  it('makes one group per entry', () => {
    const groups = groupsOf(preset('classic'));
    expect(groups.map((g) => g.key)).toEqual(['flower|rose|red', 'filler|babys-breath|', 'greenery|eucalyptus|']);
    expect(groups[0].objs).toHaveLength(7);
    expect(groups[0].anchors).toHaveLength(7);
    expect(groups.map((g) => g.index)).toEqual([0, 1, 2]);
  });

  it('splits colours of one flower', () => {
    const groups = groupsOf({ seed: 3, stems: [{ flower: 'rose', color: 'red', count: 2 }, { flower: 'rose', color: 'white', count: 2 }] });
    expect(groups.map((g) => g.key)).toEqual(['flower|rose|red', 'flower|rose|white']);
  });

  it('leaves out wrap, ribbon and accents', () => {
    const kinds = groupsOf(preset('biedermeier')).map((g) => g.kind);
    for (const k of ['wrap', 'ribbon', 'accent']) expect(kinds).not.toContain(k);
  });

  it('names colour first and prefers the colour meaning', () => {
    const groups = groupsOf(preset('classic'));
    expect(groups[0]).toMatchObject({ name: 'Red rose', meaning: 'Romantic love', scientificName: 'Rosa' });
    expect(groups[1]).toMatchObject({ name: "Baby's breath", meaning: 'Everlasting love' });
  });
});
