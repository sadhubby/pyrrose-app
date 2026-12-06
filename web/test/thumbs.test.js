import { describe, expect, it } from 'vitest';
import flowerCatalog from '../src/catalog/flowers.json';
import extrasCatalog from '../src/catalog/extras.json';
import { validateBouquet } from '../src/bouquet/schema.js';
import { shapeThumb } from '../src/creator/thumbs.js';

const catalogs = { flowers: flowerCatalog.flowers, extras: extrasCatalog.extras };
const bouquet = validateBouquet({ seed: 7, stems: [{ flower: 'rose', color: 'red', count: 3 }] }, catalogs).bouquet;

describe('shapeThumb', () => {
  it("draws a cream bouquet's thumbnail on cream", () => {
    expect(shapeThumb({ ...bouquet, paper: 'cream' }, 'round', catalogs)).toContain('background:#f2ead9');
  });
  it('draws a night bouquet on night, as before', () => {
    expect(shapeThumb(bouquet, 'round', catalogs)).toContain('background:#14110f');
  });
});
