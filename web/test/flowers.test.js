import { describe, expect, it } from 'vitest';
import catalog from '../src/catalog/flowers.json';
import { createCamera } from '../src/engine/math.js';
import { computeBounds, createCloud } from '../src/engine/sample.js';
import { createGrid, RAMPS, render } from '../src/engine/raster.js';
import { toText } from '../src/engine/export.js';
import { requiredDetail } from '../src/engine/detail.js';
import { buildFlower, PART, RECIPES } from '../src/flowers/index.js';

const POINT_BUDGET = 14000; // per flower at detail 1

describe.each(catalog.flowers)('$name recipe', (entry) => {
  it('is registered and has colours', () => {
    expect(RECIPES[entry.recipe]).toBeDefined();
    expect(entry.colors.length).toBeGreaterThan(0);
    for (const c of entry.colors) expect(c.hex).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('builds the same points every time', () => {
    const a = createCloud(), b = createCloud();
    RECIPES[entry.recipe].build(a, {});
    RECIPES[entry.recipe].build(b, {});
    expect(a.n).toBe(b.n);
    expect(a.pos.subarray(0, a.n * 3)).toEqual(b.pos.subarray(0, b.n * 3));
    expect(a.pal.subarray(0, a.n)).toEqual(b.pal.subarray(0, b.n));
  });

  it('has unit normals and stays within the point budget', () => {
    const { cloud } = buildFlower(entry);
    expect(cloud.n).toBeLessThanOrEqual(POINT_BUDGET);
    for (let i = 0; i < cloud.n; i++) {
      const l = Math.hypot(cloud.nrm[i * 3], cloud.nrm[i * 3 + 1], cloud.nrm[i * 3 + 2]);
      expect(Math.abs(l - 1)).toBeLessThan(1e-3);
    }
  });

  it('scales point count with detail', () => {
    const lo = buildFlower(entry, undefined, { detail: 0.5 }).cloud.n;
    const hi = buildFlower(entry, undefined, { detail: 1 }).cloud.n;
    expect(lo).toBeLessThan(hi * 0.5);
  });

  it('puts the bloom on top of a stem that reaches down to y ≈ -3', () => {
    const { cloud, bounds, focus } = buildFlower(entry);
    let petalTop = -Infinity, stemTop = -Infinity;
    for (let i = 0; i < cloud.n; i++) {
      const y = cloud.pos[i * 3 + 1];
      if (cloud.part[i] === PART.petal) petalTop = Math.max(petalTop, y);
      if (cloud.part[i] === PART.stem) stemTop = Math.max(stemTop, y);
    }
    // Cupped blooms (rose, tulip) are tall, flat ones (daisy, sunflower) wide:
    // either way the bloom is at least 0.3 across in some direction.
    const bloom = computeBounds(cloud, (p) => p === PART.petal || p === PART.center);
    expect(Math.max(...bloom.size)).toBeGreaterThan(0.3);
    expect(petalTop).toBeGreaterThan(stemTop);
    expect(bounds.min[1]).toBeCloseTo(-3, 1);
    expect(focus.max[1]).toBeCloseTo(bounds.max[1], 5);
    expect(focus.min[1]).toBeGreaterThan(bounds.min[1]);
  });

  it('gives every palette index used by its points a colour', () => {
    const { cloud, palette } = buildFlower(entry);
    for (let i = 0; i < cloud.n; i++) expect(palette[cloud.pal[i]], `pal ${cloud.pal[i]}`).toBeTruthy();
  });

  // Text snapshots: any change to a recipe or the engine's look shows up as
  // a diff. Accept intended changes with `npx vitest -u`.
  it.each([
    ['front', 0, 0.1],
    ['three-quarter', 0.7, 0.45],
  ])('renders the expected ASCII (%s view)', (_name, yaw, pitch) => {
    const grid = createGrid(80, 40, 0.5);
    const { focus } = buildFlower(entry);
    const cam = createCamera({ target: focus.center, yaw, pitch, distance: 3.2 });
    // Sample at the density the view would pick for this zoom.
    const detail = requiredDetail({ camera: cam, grid, radius: Math.max(...focus.size) / 2 });
    const { cloud } = buildFlower(entry, undefined, { detail });
    render(cloud, cam, grid);
    expect(`\n${toText(grid, RAMPS.classic)}\n`).toMatchSnapshot();
  });
});

it('grows the cherry blossom spray up from its origin and spreads it out', () => {
  const entry = catalog.flowers.find((f) => f.id === 'cherry-blossom');
  const { cloud } = buildFlower(entry);
  const spray = computeBounds(cloud, (p) => p === PART.petal);
  expect(spray.max[1]).toBeGreaterThan(0.35);
  expect(Math.max(spray.size[0], spray.size[2])).toBeGreaterThan(0.3);
});

it('rejects unknown recipes', () => {
  expect(() => buildFlower({ id: 'x', name: 'X', recipe: 'nope', colors: [{ id: 'a', hex: '#000000' }] }))
    .toThrow(/unknown recipe/);
});

it('falls back to the first colour for an unknown colour id', () => {
  const rose = catalog.flowers.find((f) => f.id === 'rose');
  expect(buildFlower(rose, 'chartreuse').color.id).toBe(rose.colors[0].id);
});
