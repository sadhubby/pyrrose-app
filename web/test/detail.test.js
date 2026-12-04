import { describe, expect, it } from 'vitest';
import { DETAIL_LEVELS, requiredDetail } from '../src/engine/detail.js';
import { createCamera } from '../src/engine/math.js';
import { createRng, hashSeed } from '../src/engine/random.js';
import { createCloud } from '../src/engine/sample.js';
import { buildRose } from '../src/flowers/rose.js';

const grid = { H: 46, ss: 2, cellAspect: 0.55 };

describe('requiredDetail', () => {
  it('only returns allowed levels', () => {
    for (let d = 0.5; d < 40; d *= 1.3) {
      expect(DETAIL_LEVELS).toContain(requiredDetail({ camera: createCamera({ distance: d }), grid }));
    }
  });

  it('rises as the camera gets closer', () => {
    const far = requiredDetail({ camera: createCamera({ distance: 20 }), grid });
    const near = requiredDetail({ camera: createCamera({ distance: 2 }), grid });
    expect(near).toBeGreaterThan(far);
  });

  it('is capped by the point budget', () => {
    const camera = createCamera({ distance: 0.5 });
    expect(requiredDetail({ camera, grid })).toBe(6);
    // 100k points at detail 1 with a 400k budget allows at most detail 2.
    expect(requiredDetail({ camera, grid, basePoints: 100_000, budget: 400_000 })).toBe(2);
  });

  it('scales with bias', () => {
    const camera = createCamera({ distance: 8 });
    const lo = requiredDetail({ camera, grid, bias: 0.5 });
    const hi = requiredDetail({ camera, grid, bias: 1.5 });
    expect(hi).toBeGreaterThan(lo);
  });
});

describe('random', () => {
  it('is deterministic per seed and differs between seeds', () => {
    const a = createRng(42), b = createRng(42), c = createRng(43);
    const seq = (r) => Array.from({ length: 5 }, () => r.next());
    const sa = seq(a);
    expect(seq(b)).toEqual(sa);
    expect(seq(c)).not.toEqual(sa);
    for (const v of sa) expect(v >= 0 && v < 1).toBe(true);
  });

  it('accepts string seeds via a stable hash', () => {
    expect(hashSeed('rose:3')).toBe(hashSeed('rose:3'));
    expect(hashSeed('rose:3')).not.toBe(hashSeed('rose:4'));
    expect(createRng('x').next()).toBe(createRng(hashSeed('x')).next());
  });

  it('keeps helpers in range', () => {
    const r = createRng(7);
    for (let i = 0; i < 200; i++) {
      const v = r.int(2, 4);
      expect(v >= 2 && v <= 4 && Number.isInteger(v)).toBe(true);
      expect(Math.abs(r.jitter(0.1))).toBeLessThanOrEqual(0.1);
    }
  });
});

describe('recipe variation', () => {
  const build = (obj, detail = 1) => {
    const c = createCloud();
    buildRose(c, { obj, detail });
    return c;
  };

  it('gives different objects different petals, and the same object the same petals', () => {
    const a = build(1), b = build(1), c = build(2);
    expect(a.pos.subarray(0, 300)).toEqual(b.pos.subarray(0, 300));
    expect(a.pos.subarray(0, 300)).not.toEqual(c.pos.subarray(0, 300));
  });

  it('keeps the same variation at every detail level', () => {
    // The first point of the first petal (its base corner) depends only on the jitter.
    const lo = build(5, 0.5), hi = build(5, 2);
    for (let k = 0; k < 3; k++) expect(lo.pos[k]).toBeCloseTo(hi.pos[k], 5);
  });
});
