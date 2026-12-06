import { describe, expect, it } from 'vitest';
import flowerCatalog from '../src/catalog/flowers.json';
import extrasCatalog from '../src/catalog/extras.json';
import { buildBouquet } from '../src/bouquet/build.js';
import { validateBouquet } from '../src/bouquet/schema.js';
import { inkOf, PAPERS, paperOf } from '../src/engine/paper.js';
import { hexToRgb } from '../src/engine/raster.js';

const CREAM = hexToRgb(PAPERS.cream.background);
const lum = (rgb) => {
  const [r, g, b] = rgb.map((c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const hueOf = ([r, g, b]) => {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return 0;
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return h / 6;
};

describe('paper', () => {
  it('has night and cream', () => {
    expect(PAPERS.night.background).toBe('#14110f');
    expect(PAPERS.cream.background).toBe('#f2ead9');
  });
  it('reads the paper from a bouquet', () => {
    expect(paperOf({})).toBe('night');
    expect(paperOf({ paper: 'cream' })).toBe('cream');
  });
  it('turns white into a warm grey pencil', () => {
    const [r, g, b] = inkOf([242, 240, 234]);
    expect(r).toBeGreaterThanOrEqual(g);
    expect(g).toBeGreaterThanOrEqual(b);
    expect(contrast([r, g, b], CREAM)).toBeGreaterThanOrEqual(3);
  });
  it('keeps a pink pink', () => {
    const pink = [244, 160, 191];
    const ink = inkOf(pink);
    expect(Math.abs(hueOf(ink) - hueOf(pink))).toBeLessThan(0.03);
    expect(ink[0]).toBeGreaterThan(ink[1]);
  });
  it('keeps pale pinks soft, like the reference card, not hot', () => {
    for (const pale of [[250, 214, 226], [244, 160, 191]]) {
      const [r, g, b] = inkOf(pale).map((c) => c / 255);
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
      const sat = (mx - mn) / (1 - Math.abs(2 * l - 1));
      expect(sat, `rgb(${pale})`).toBeLessThan(0.55);
    }
  });
  it('makes every colour in the catalogs readable on cream', () => {
    const catalogs = { flowers: flowerCatalog.flowers, extras: extrasCatalog.extras };
    const paletteOf = (input) => buildBouquet(validateBouquet(input, catalogs).bouquet, catalogs, { detail: 0.3 }).palette;
    const palette = [
      ...paletteOf({ seed: 3, stems: flowerCatalog.flowers.flatMap((f) => f.colors.map((c) => ({ flower: f.id, color: c.id, count: 1 }))) }),
      ...paletteOf({
        seed: 3, shape: 'cascade', stems: [{ flower: 'rose' }],
        filler: [{ id: 'babys-breath' }, { id: 'waxflower' }, { id: 'statice' }],
        greenery: [{ id: 'eucalyptus' }, { id: 'fern' }, { id: 'ruscus' }],
        trailing: [{ id: 'ivy' }, { id: 'jasmine' }, { id: 'amaranthus' }],
        wrap: { id: 'tissue' }, ribbon: { id: 'twine', style: 'tails' }, accents: ['pearls', 'brooch', 'charm'],
      }),
      ...paletteOf({ seed: 3, stems: [{ flower: 'rose' }], wrap: { id: 'kraft' }, ribbon: { id: 'satin', style: 'bow' } }),
    ];
    for (const rgb of palette.filter(Boolean)) {
      expect(contrast(inkOf(rgb), CREAM), `rgb(${rgb})`).toBeGreaterThanOrEqual(3);
    }
  });
});
