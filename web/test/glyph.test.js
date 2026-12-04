import { describe, expect, it } from 'vitest';
import { MASK_GLYPHS, resolveCells } from '../src/engine/glyph.js';
import { createGrid, SHADES } from '../src/engine/raster.js';

const ch = (code) => (code ? String.fromCharCode(code) : null);

// Bits: 1 = top-left, 2 = top-right, 4 = bottom-left, 8 = bottom-right.
const EXPECTED = {
  1: '`', 2: "'", 3: '"', 4: ',', 5: '|', 6: '/', 7: '/', 8: '.',
  9: '\\', 10: '|', 11: '\\', 12: '_', 13: '\\', 14: '/', 15: null,
};

describe('MASK_GLYPHS', () => {
  it.each(Object.entries(EXPECTED))('mask %s → %s', (mask, glyph) => {
    expect(ch(MASK_GLYPHS[Number(mask)])).toBe(glyph);
  });
});

/** 1×1-cell grid whose 4 samples are set from a mask (depth 1/2 for "front"). */
function oneCell(mask, { backDepth = 0 } = {}) {
  const g = createGrid(1, 1, 0.5, { ss: 2 });
  for (let bit = 0; bit < 4; bit++) {
    const front = mask & (1 << bit);
    g.sub.invZ[(bit >> 1) * 2 + (bit & 1)] = front ? 0.5 : backDepth;
    g.sub.lum[(bit >> 1) * 2 + (bit & 1)] = 0.8;
    g.sub.pal[(bit >> 1) * 2 + (bit & 1)] = front ? 3 : 5;
  }
  resolveCells(g, { edgeInk: 0.25 });
  return g;
}

describe('resolveCells', () => {
  it('uses the ramp (glyph 0) for a fully covered cell', () => {
    const g = oneCell(15);
    expect(g.glyph[0]).toBe(0);
    expect(g.lum[0]).toBeCloseTo(0.8, 5);
    expect(g.key[0]).toBe(3 * SHADES + Math.floor(0.8 * SHADES));
  });

  it('draws a diagonal silhouette as / or \\', () => {
    expect(ch(oneCell(14).glyph[0])).toBe('/');
    expect(ch(oneCell(13).glyph[0])).toBe('\\');
  });

  it('treats a rim in front of a farther surface like a silhouette', () => {
    // Bottom half is a petal (near), top half a petal behind it (far).
    const g = oneCell(12, { backDepth: 0.3 });
    expect(ch(g.glyph[0])).toBe('_');
    expect(g.pal[0]).toBe(3); // the near surface owns the cell
  });

  it('inks shape characters slightly darker', () => {
    expect(oneCell(12).lum[0]).toBeCloseTo(0.8 * 0.75, 5);
  });

  it('leaves an empty block empty', () => {
    expect(oneCell(0).invZ[0]).toBe(0);
  });

  it('falls back to the ramp everywhere when glyphs are off', () => {
    const g = createGrid(1, 1, 0.5);
    g.sub.invZ[0] = 1;
    g.sub.lum[0] = 0.5;
    resolveCells(g, { glyphs: false });
    expect(g.glyph[0]).toBe(0);
    expect(g.invZ[0]).toBe(1);
  });
});
