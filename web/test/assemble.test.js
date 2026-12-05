import { describe, expect, it } from 'vitest';
import flowerCatalog from '../src/catalog/flowers.json';
import extrasCatalog from '../src/catalog/extras.json';
import { assemblyPlan, GROW_SECONDS, revealAt } from '../src/bouquet/assemble.js';
import { buildBouquet } from '../src/bouquet/build.js';
import { validateBouquet } from '../src/bouquet/schema.js';
import { createCamera, frameDistance } from '../src/engine/math.js';
import { createGrid, render } from '../src/engine/raster.js';
import { PRESETS } from '../src/lab/presets.js';

const catalogs = { flowers: flowerCatalog.flowers, extras: extrasCatalog.extras };
const valid = (input) => {
  const r = validateBouquet(input, catalogs);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.bouquet;
};
const preset = (id) => valid({ ...PRESETS.find((p) => p.id === id).bouquet, seed: 7 });
const MINIMAL = valid({
  seed: 7, shape: 'round', stems: [{ flower: 'rose', color: 'red', count: 1 }],
  wrap: { id: 'none' }, ribbon: { id: 'none' },
});

const mixed = buildBouquet(preset('mixed'), catalogs, { detail: 0.5 });
const mixedPlan = assemblyPlan(mixed);

/** The reveal contract, evaluated for one point. */
function drawn(reveal, o, p) {
  const md = reveal.mode[o], lim = reveal.limit[o], v = reveal.vec.subarray(o * 3, o * 3 + 3);
  if (!md) return true;
  if (md === 1) return p[0] * v[0] + p[1] * v[1] + p[2] * v[2] <= lim;
  return lim >= 0 && Math.hypot(p[0] - v[0], p[1] - v[1], p[2] - v[2]) <= lim;
}

function draw(scene, reveal) {
  const grid = createGrid(100, 50, 0.5);
  const cam = createCamera({ target: scene.bounds.center, yaw: 0.6, pitch: 0.3 });
  cam.distance = frameDistance(scene.bounds, cam.fov, 1);
  render(scene.cloud, cam, grid, reveal ? { reveal } : {});
  return grid;
}
/** Object ids with at least one drawn point. */
function shownObjs(scene, reveal) {
  const shown = new Set();
  const { cloud } = scene;
  for (let i = 0; i < cloud.n; i++) {
    const o = cloud.obj[i];
    if (!shown.has(o) && drawn(reveal, o, cloud.pos.subarray(i * 3, i * 3 + 3))) shown.add(o);
  }
  return shown;
}

const RANK = { focal: 0, secondary: 1, filler: 2, greenery: 3, trailing: 4, wrap: 5, ribbon: 6, accent: 7 };
const rankOf = (o) => RANK[o.kind === 'flower' ? o.role : o.kind];

describe('assembly plan', () => {
  it('orders objects by role: focal, secondary, filler, greenery, trailing, then wrap, ribbon, accents', () => {
    for (const id of ['mixed', 'garden']) {
      const scene = id === 'mixed' ? mixed : buildBouquet(preset(id), catalogs, { detail: 0.5 });
      const plan = id === 'mixed' ? mixedPlan : assemblyPlan(scene);
      const byStart = [...scene.objects].sort((a, b) => plan.start[a.obj] - plan.start[b.obj] || a.obj - b.obj);
      for (let i = 1; i < byStart.length; i++) {
        expect(rankOf(byStart[i]), `${id}: ${byStart[i].kind} after ${byStart[i - 1].kind}`)
          .toBeGreaterThanOrEqual(rankOf(byStart[i - 1]));
      }
    }
  });

  it('never shrinks an object as time passes', () => {
    let last = revealAt(mixedPlan, 0);
    let prev = { mode: last.mode.slice(), limit: last.limit.slice() };
    for (let t = 0.05; t <= mixedPlan.duration + 0.05; t += 0.05) {
      const r = revealAt(mixedPlan, t);
      for (let o = 1; o < mixedPlan.size; o++) {
        // mode 0 (whole) never goes back to partial; partial limits only grow
        if (prev.mode[o] === 0) expect(r.mode[o]).toBe(0);
        else if (r.mode[o] !== 0) expect(r.limit[o]).toBeGreaterThanOrEqual(prev.limit[o]);
      }
      prev = { mode: r.mode.slice(), limit: r.limit.slice() };
    }
  });

  it('ends whole', () => {
    const r = revealAt(mixedPlan, mixedPlan.duration);
    for (const o of mixed.objects) expect(r.mode[o.obj]).toBe(0);
    expect(Array.from(draw(mixed, r).invZ)).toEqual(Array.from(draw(mixed, null).invZ));
  });

  it('starts empty', () => {
    expect(shownObjs(mixed, revealAt(mixedPlan, 0)).size).toBe(0);
    const grid = draw(mixed, revealAt(mixedPlan, 0));
    expect(grid.invZ.some((z) => z > 0)).toBe(false);
  });

  it('lasts about 3 seconds at any size', () => {
    const small = assemblyPlan(buildBouquet(MINIMAL, catalogs, { detail: 0.5 }));
    for (const plan of [small, mixedPlan]) {
      expect(plan.duration).toBeGreaterThanOrEqual(2);
      expect(plan.duration).toBeLessThanOrEqual(4);
    }
    // and the smallest bouquet ends whole
    const r = revealAt(small, small.duration);
    expect(Array.from(r.mode).every((m) => m === 0)).toBe(true);
  });

  it('grows stems from the cut end up', () => {
    const p = mixed.layout.placements.find((x) => x.kind === 'flower');
    const o = p.obj;
    const t = mixedPlan.start[o] + 0.25 * (mixedPlan.end[o] - mixedPlan.start[o]);
    const r = revealAt(mixedPlan, t);
    expect(r.mode[o]).toBe(1);
    expect(drawn(r, o, p.head)).toBe(false);
    const cut = p.head.map((h, a) => h - p.up[a] * p.stemLength);
    expect(drawn(r, o, cut.map((c, a) => c + p.up[a] * 0.02))).toBe(true);
  });

  it('grows vines out from their head', () => {
    const scene = buildBouquet(preset('cascade'), catalogs, { detail: 0.5 });
    const plan = assemblyPlan(scene);
    const vines = scene.layout.placements.filter((x) => x.kind === 'trailing');
    expect(vines.length).toBeGreaterThan(0);
    for (const v of vines) {
      expect(plan.mode[v.obj]).toBe(2);
      expect(Array.from(plan.vec.subarray(v.obj * 3, v.obj * 3 + 3))).toEqual(v.head.map(Math.fround));
    }
  });

  it('still applies to a cloud built at another detail', () => {
    const fine = buildBouquet(preset('mixed'), catalogs, { detail: 1 });
    const end = revealAt(mixedPlan, mixedPlan.duration);
    expect(Array.from(draw(fine, end).invZ)).toEqual(Array.from(draw(fine, null).invZ));
    const mid = revealAt(mixedPlan, GROW_SECONDS / 4);
    const a = shownObjs(mixed, mid), b = shownObjs(fine, mid);
    expect(a.size).toBeGreaterThan(0);
    expect(a.size).toBeLessThan(mixed.objects.length);
    expect([...b].sort()).toEqual([...a].sort());
  });

  it('skips the check for objects that are whole', () => {
    // a whole object is mode 0, the renderer's cheap path (Task 1 ruling)
    const r = revealAt(mixedPlan, mixedPlan.end[1] + 0.01);
    expect(r.mode[1]).toBe(0);
  });
});
