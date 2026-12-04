import { describe, expect, it } from 'vitest';
import extrasCatalog from '../src/catalog/extras.json';
import { createCamera } from '../src/engine/math.js';
import { createCloud, computeBounds } from '../src/engine/sample.js';
import { createGrid, hexToRgb, RAMPS, render } from '../src/engine/raster.js';
import { toText } from '../src/engine/export.js';
import { EXTRA_RECIPES } from '../src/extras/index.js';
import { PART } from '../src/flowers/parts.js';

// A wrapFrame like a seven-rose round bouquet's.
const FRAME = { waist: { y: 0, r: 0.13 }, top: { y: 1.5, r: 1.4 }, bottom: { y: -0.55, r: 0.58 } };

/** Builds an extra on its own, the way build.js would. */
function build(entry, { detail = 1, obj = 0, variant = 1, style = 'bow' } = {}) {
  const recipe = EXTRA_RECIPES[entry.recipe];
  const cloud = createCloud();
  if (recipe.finishing) {
    const params = { id: entry.id,
      ...(entry.kind === 'ribbon' && { style, wrapped: true }),
      ...(entry.kind === 'accent' && { wrapped: true, ribbon: 'satin' }) };
    recipe.build(cloud, { detail, obj, variant, frame: FRAME, params });
  } else {
    recipe.build(cloud, { detail, obj, variant, stem: entry.stem });
  }
  const palette = recipe.palette(entry.defaultColor ? hexToRgb(entry.defaultColor) : undefined);
  return { cloud, palette };
}

const sameCloud = (a, b) => {
  expect(a.n).toBe(b.n);
  expect(a.pos.subarray(0, a.n * 3)).toEqual(b.pos.subarray(0, b.n * 3));
};

describe.each(extrasCatalog.extras)('$name ($kind)', (entry) => {
  it('has a registered recipe', () => {
    expect(EXTRA_RECIPES[entry.recipe]).toBeDefined();
  });

  it('builds the same points every time, and varies with the variant', () => {
    sameCloud(build(entry).cloud, build(entry).cloud);
    const a = build(entry).cloud, b = build(entry, { variant: 2 }).cloud;
    expect(b.pos.subarray(0, b.n * 3)).not.toEqual(a.pos.subarray(0, a.n * 3));
  });

  it('has unit normals and a modest point count', () => {
    const { cloud } = build(entry);
    expect(cloud.n).toBeGreaterThan(100);
    // A wrap is a big surface; it renders at bouquet detail (0.5–0.75), about a quarter of this.
    expect(cloud.n).toBeLessThanOrEqual(entry.kind === 'wrap' ? 48000 : 8000);
    for (let i = 0; i < cloud.n; i++) {
      const l = Math.hypot(cloud.nrm[i * 3], cloud.nrm[i * 3 + 1], cloud.nrm[i * 3 + 2]);
      expect(Math.abs(l - 1)).toBeLessThan(1e-3);
    }
  });

  it('gives every palette index used by its points a colour', () => {
    const { cloud, palette } = build(entry);
    for (let i = 0; i < cloud.n; i++) expect(palette[cloud.pal[i]], `pal ${cloud.pal[i]}`).toBeTruthy();
  });

  it('tags its points with the object id', () => {
    const { cloud } = build(entry, { obj: 7 });
    for (let i = 0; i < cloud.n; i++) expect(cloud.obj[i]).toBe(7);
  });

  if (entry.kind === 'greenery' || entry.kind === 'filler') {
    it('puts its foliage or florets on top of a stem that reaches down to y ≈ -3', () => {
      const { cloud } = build(entry);
      const bounds = computeBounds(cloud);
      const top = computeBounds(cloud, (p) => p !== PART.stem);
      expect(bounds.min[1]).toBeCloseTo(-3, 1);
      expect(top.max[1]).toBeGreaterThan(0);
      expect(top.min[1]).toBeGreaterThan(-1.5);
    });
  }

  if (entry.kind === 'wrap') {
    it('follows the wrap frame: gathered at the waist, open at the top', () => {
      const { cloud } = build(entry);
      let waist = 0, top = 0;
      for (let i = 0; i < cloud.n; i++) {
        const y = cloud.pos[i * 3 + 1], r = Math.hypot(cloud.pos[i * 3], cloud.pos[i * 3 + 2]);
        if (Math.abs(y) < 0.02) waist = Math.max(waist, r);
        if (y > FRAME.top.y * 0.9) top = Math.max(top, r);
      }
      expect(waist).toBeLessThan(FRAME.waist.r * 1.4);
      expect(top).toBeGreaterThan(FRAME.top.r * 0.8);
    });
  }

  if (entry.kind === 'ribbon') {
    it('sits outside the wrap at the binding, with the bow in front', () => {
      const { cloud } = build(entry);
      let front = -Infinity;
      for (let i = 0; i < cloud.n; i++) {
        const y = cloud.pos[i * 3 + 1];
        if (Math.abs(y) < 0.03) expect(Math.hypot(cloud.pos[i * 3], cloud.pos[i * 3 + 2])).toBeGreaterThan(FRAME.waist.r);
        front = Math.max(front, cloud.pos[i * 3 + 2]);
      }
      expect(front).toBeGreaterThan(FRAME.waist.r + 0.05);
    });

    it('hangs long tails lower than a bow\'s', () => {
      const low = (style) => computeBounds(build(entry, { style }).cloud).min[1];
      expect(low('tails')).toBeLessThan(low('bow') - 0.4);
    });
  }

  // Text snapshot: any change to the look shows up as a diff.
  it('renders the expected ASCII', () => {
    const { cloud } = build(entry, { detail: 1 });
    const b = computeBounds(cloud, ['wrap', 'ribbon', 'accent'].includes(entry.kind) ? undefined : (p) => p !== PART.stem);
    const grid = createGrid(72, 32, 0.5);
    render(cloud, createCamera({ target: b.center, yaw: 0.5, pitch: 0.3, distance: Math.max(...b.size) * 2.4 }), grid);
    expect(`\n${toText(grid, RAMPS.classic)}\n`).toMatchSnapshot();
  });
});
