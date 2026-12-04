import { describe, expect, it } from 'vitest';
import catalog from '../src/catalog/flowers.json';
import { alignY, DEG, mat3Apply } from '../src/engine/math.js';
import { createRng } from '../src/engine/random.js';
import { buildFlower, PART } from '../src/flowers/index.js';
import { naturalStem } from '../src/flowers/parts.js';

const make = (seed, o = {}) =>
  naturalStem({ top: 0, bottom: -3, radius: 0.04, rng: createRng(seed), wobble: 0.1, nod: 10 * DEG, ...o });

/** Largest sideways distance of the centreline from the straight axis. */
function maxDeviation(stem) {
  let max = 0;
  for (let i = 0; i <= 200; i++) {
    const [x, , z] = stem.curve(i / 200);
    max = Math.max(max, Math.hypot(x, z));
  }
  return max;
}

const flower = (id) => catalog.flowers.find((f) => f.id === id);

describe('alignY', () => {
  it('turns +y onto the target and keeps lengths', () => {
    for (const u of [[0, 1, 0], [0.6, 0.8, 0], [-0.3, 0.9, 0.3162]]) {
      const n = Math.hypot(...u);
      const v = u.map((c) => c / n);
      const r = mat3Apply(alignY(v), [0, 1, 0]);
      for (let a = 0; a < 3; a++) expect(r[a]).toBeCloseTo(v[a], 6);
      expect(Math.hypot(...mat3Apply(alignY(v), [1, 0, 0]))).toBeCloseTo(1, 6);
    }
  });
});

describe('naturalStem', () => {
  it('never moves its ends', () => {
    for (let seed = 0; seed < 20; seed++) {
      const s = make(seed, { nod: 30 * DEG });
      const [x0, y0, z0] = s.curve(0), [x1, y1, z1] = s.curve(1);
      expect(Math.hypot(x0, z0)).toBeLessThan(1e-9);
      expect(Math.hypot(x1, z1)).toBeLessThan(1e-9);
      expect(y0).toBe(0);
      expect(y1).toBe(-3);
    }
  });

  it('is the same for the same seed and different between seeds', () => {
    expect(make(1).curve(0.4)).toEqual(make(1).curve(0.4));
    expect(make(1).curve(0.4)).not.toEqual(make(2).curve(0.4));
  });

  it('stays within its wobble bound', () => {
    // Σ wobble / k^1.3 for k = 1..3, plus the crook's peak (L·tanθ·max t(1−t)^6).
    const wobble = 0.1, nod = 10 * DEG;
    const bound = wobble * (1 + 2 ** -1.3 + 3 ** -1.3) + 3 * Math.tan(nod) * (1 / 7) * (6 / 7) ** 6;
    for (let seed = 0; seed < 20; seed++) {
      expect(maxDeviation(make(seed, { wobble, nod }))).toBeLessThanOrEqual(bound + 1e-9);
    }
  });

  it('is straight with no wobble or nod', () => {
    expect(maxDeviation(make(3, { wobble: 0, nod: 0 }))).toBe(0);
  });

  it('leans the head with the top of the stem', () => {
    const s = make(4, { wobble: 0, nod: 20 * DEG });
    const up = mat3Apply(s.headXf.m, [0, 1, 0]);
    expect(Math.acos(up[1]) / DEG).toBeCloseTo(20, 4);
    // The head pivots about the stem's top, which stays put.
    expect(s.headXf.t.map((v) => Math.abs(v) < 1e-12)).toEqual([true, true, true]);
  });

  it('tapers toward the head and swells at nodes', () => {
    const s = make(5, { nodes: [0.5] });
    expect(s.radius(0)).toBeLessThan(s.radius(1));
    expect(s.radius(0.5)).toBeGreaterThan(s.radius(0.45) * 1.2);
  });
});

describe('stem character per flower', () => {
  const meanDeviation = (id) => {
    const { wobble, nod } = flower(id).stem;
    let sum = 0;
    for (let seed = 0; seed < 30; seed++) {
      sum += maxDeviation(naturalStem({
        top: 0, bottom: -3, radius: 0.04, rng: createRng(seed), wobble, nod: nod * DEG,
      }));
    }
    return sum / 30;
  };

  it('bends tulips more than roses', () => {
    expect(meanDeviation('tulip')).toBeGreaterThan(meanDeviation('rose') * 1.3);
  });

  it.each(catalog.flowers.map((f) => f.id))('gives every %s a different stem', (id) => {
    const stemX = (obj) => {
      const { cloud } = buildFlower(flower(id), undefined, { detail: 0.5, obj });
      let sum = 0, n = 0;
      for (let i = 0; i < cloud.n; i++) {
        if (cloud.part[i] === PART.stem && cloud.pos[i * 3 + 1] < -1) { sum += cloud.pos[i * 3]; n++; }
      }
      return sum / n;
    };
    expect(stemX(1)).not.toBeCloseTo(stemX(2), 3);
  });

  it.each(catalog.flowers.map((f) => f.id))('keeps every %s leaf near the stem', (id) => {
    // Leaves follow the bent stem: no leaf point is far from the nearest stem point.
    const { cloud } = buildFlower(flower(id), undefined, { detail: 0.5, obj: 7 });
    const stem = [];
    for (let i = 0; i < cloud.n; i++) if (cloud.part[i] === PART.stem) stem.push(i);
    for (let i = 0; i < cloud.n; i += 7) {
      if (cloud.part[i] !== PART.leaf) continue;
      let best = Infinity;
      for (const j of stem) {
        const d = Math.hypot(
          cloud.pos[i * 3] - cloud.pos[j * 3],
          cloud.pos[i * 3 + 1] - cloud.pos[j * 3 + 1],
          cloud.pos[i * 3 + 2] - cloud.pos[j * 3 + 2],
        );
        if (d < best) best = d;
      }
      expect(best).toBeLessThan(1.6);
    }
  });
});
