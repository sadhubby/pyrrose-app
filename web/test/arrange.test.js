import { describe, expect, it } from 'vitest';
import flowerCatalog from '../src/catalog/flowers.json';
import extrasCatalog from '../src/catalog/extras.json';
import { arrange, LAYOUT_VERSION } from '../src/bouquet/arrange.js';
import { validateBouquet } from '../src/bouquet/schema.js';
import { DEG, mat3Apply } from '../src/engine/math.js';

const catalogs = { flowers: flowerCatalog.flowers, extras: extrasCatalog.extras };
const SIZES = { rose: 0.45, tulip: 0.33, 'babys-breath': 0.22, eucalyptus: 0.3, fern: 0.32 };
const sizes = (_kind, id) => SIZES[id];

function bouquet(overrides = {}) {
  const r = validateBouquet({
    seed: 7,
    stems: [{ flower: 'rose', color: 'red', count: 3 }, { flower: 'tulip', color: 'yellow', count: 6 }],
    filler: [{ id: 'babys-breath', count: 5 }],
    greenery: [{ id: 'eucalyptus', count: 4 }, { id: 'fern', count: 2 }],
    ...overrides,
  }, catalogs);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.bouquet;
}

const BIG = {
  stems: [
    { flower: 'rose', color: 'red', count: 6 },
    { flower: 'rose', color: 'white', count: 6 },
    { flower: 'tulip', color: 'red', count: 9 },
    { flower: 'tulip', color: 'purple', count: 9 },
  ],
  filler: [{ id: 'babys-breath', count: 12 }],
  greenery: [{ id: 'eucalyptus', count: 6 }, { id: 'fern', count: 6 }],
};

const layout = (o) => arrange(bouquet(o), { ...catalogs, sizes });
/** Angle of a head from the bouquet's vertical axis, seen from the dome centre. */
const polar = (l, p) => {
  const d = p.head.map((v, i) => v - l.dome.center[i]);
  return Math.acos(d[1] / Math.hypot(...d));
};
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

describe('arrange', () => {
  it('is deterministic for a seed and changes with the seed', () => {
    expect(layout()).toEqual(layout());
    const a = layout().placements.map((p) => p.head);
    const b = layout({ seed: 8 }).placements.map((p) => p.head);
    expect(b).not.toEqual(a);
  });

  it('numbers every stem once, in entry order', () => {
    const l = layout();
    expect(l.placements.map((p) => p.obj)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(l.placements.slice(0, 3).every((p) => p.id === 'rose' && p.colorId === 'red')).toBe(true);
    expect(l.placements.slice(9, 14).every((p) => p.kind === 'filler')).toBe(true);
    expect(l.placements.slice(14).every((p) => p.kind === 'greenery')).toBe(true);
  });

  it('puts focal flowers nearer the crown than the median secondary flower', () => {
    for (const seed of [1, 2, 3, 99]) {
      const l = layout({ seed });
      const focal = l.placements.filter((p) => p.role === 'focal').map((p) => polar(l, p));
      const secondary = l.placements.filter((p) => p.role === 'secondary').map((p) => polar(l, p));
      expect(Math.max(...focal)).toBeLessThan(median(secondary));
    }
  });

  it('spreads filler among the secondary flowers instead of ringing them', () => {
    // Focal flowers own the crown by design; outside it, filler should be
    // both inside and outside the secondary flowers' median ring.
    for (const seed of [1, 2, 3]) {
      const l = layout({ ...BIG, seed });
      const of = (role) => l.placements.filter((p) => p.role === role).map((p) => polar(l, p));
      const filler = of('filler'), mid = median(of('secondary'));
      expect(Math.min(...filler)).toBeLessThan(mid);
      expect(Math.max(...filler)).toBeGreaterThan(mid);
    }
  });

  it('runs every stem axis through the binding point', () => {
    for (const p of layout(BIG).placements) {
      // Distance from the binding (origin) to the line head + s·up.
      const h = p.head, u = p.up;
      const s = -(h[0] * u[0] + h[1] * u[1] + h[2] * u[2]);
      const closest = [h[0] + s * u[0], h[1] + s * u[1], h[2] + s * u[2]];
      expect(Math.hypot(...closest)).toBeLessThan(1e-6);
      expect(s).toBeCloseTo(-p.bindDistance, 9);
    }
  });

  it('aligns each recipe with its axis and cuts stems level', () => {
    const l = layout();
    for (const p of l.placements) {
      const y = mat3Apply(p.xf.m, [0, 1, 0]);
      for (let a = 0; a < 3; a++) expect(y[a]).toBeCloseTo(p.up[a], 9);
      if (p.kind === 'greenery' || p.kind === 'trailing') {
        // Foliage stems are short: they end just past the binding, above the cut.
        expect(p.stemLength).toBeCloseTo(p.bindDistance + 0.3, 9);
        expect(p.head[1] - p.up[1] * p.stemLength).toBeGreaterThan(l.cutY);
      } else {
        expect(p.head[1] - p.up[1] * p.stemLength).toBeCloseTo(l.cutY, 9);
      }
    }
  });

  it('crosses stems at a hand-tied angle, not flat', () => {
    const l = layout(BIG);
    for (const p of l.placements.filter((q) => q.inDome)) {
      expect(Math.acos(p.up[1]) / DEG).toBeLessThan(45);
    }
  });

  it('keeps heads apart', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      for (const o of [{}, BIG, { ...BIG, shape: 'posy' }]) {
        const dome = layout({ ...o, seed }).placements.filter((p) => p.inDome);
        for (let i = 0; i < dome.length; i++) {
          for (let j = i + 1; j < dome.length; j++) {
            const d = Math.hypot(...dome[i].head.map((v, k) => v - dome[j].head[k]));
            expect(d, `seed ${seed}: ${dome[i].obj}↔${dome[j].obj}`)
              .toBeGreaterThan(0.55 * (dome[i].radius + dome[j].radius));
          }
        }
      }
    }
  });

  it('tucks greenery between the flowers in a posy but not in a round bouquet', () => {
    const inside = (l) => l.placements.filter((p) => p.kind === 'greenery' && polar(l, p) <= l.dome.thetaMax + 1e-9);
    expect(inside(layout({ shape: 'round' }))).toHaveLength(0);
    expect(inside(layout({ shape: 'posy' })).length).toBeGreaterThan(0);
  });

  it('makes a posy smaller and a big bouquet larger', () => {
    expect(layout(BIG).dome.radius).toBeGreaterThan(layout().dome.radius);
    expect(layout({ shape: 'posy' }).dome.thetaMax).toBeLessThan(layout().dome.thetaMax);
  });

  it('calms stem wobble as the bouquet fills up', () => {
    expect(layout({ stems: [{ flower: 'rose' }] }).wobbleScale).toBe(1);
    expect(layout(BIG).wobbleScale).toBe(0.5);
  });

  it('gives the wrap an hourglass that clears the stems', () => {
    const l = layout(BIG);
    const { waist, top, bottom } = l.wrapFrame;
    expect(top.y).toBeGreaterThan(waist.y);
    expect(bottom.y).toBeLessThan(waist.y);
    expect(top.r).toBeGreaterThan(waist.r);
    expect(bottom.r).toBeGreaterThan(waist.r);
    for (const p of l.placements) {
      // Where each stem that reaches it crosses the wrap's bottom edge, it is inside the paper.
      if (p.head[1] - p.up[1] * p.stemLength > bottom.y) continue;
      const s = (bottom.y - p.head[1]) / p.up[1];
      expect(Math.hypot(p.head[0] + s * p.up[0], p.head[2] + s * p.up[2])).toBeLessThan(bottom.r);
    }
  });

  it('handles a single stem', () => {
    const l = layout({ stems: [{ flower: 'rose' }], filler: [], greenery: [] });
    expect(l.placements).toHaveLength(1);
    expect(l.placements[0].bindDistance).toBeGreaterThan(0.6);
  });

  it('reads head sizes from the catalogs', () => {
    for (const f of flowerCatalog.flowers) expect(f.headRadius).toBeGreaterThan(0);
    for (const e of extrasCatalog.extras.filter((x) => x.kind === 'filler' || x.kind === 'greenery')) {
      expect(e.headRadius).toBeGreaterThan(0);
    }
    const l = arrange(bouquet(), catalogs);
    expect(l.placements.find((p) => p.id === 'rose').radius).toBe(flowerCatalog.flowers.find((f) => f.id === 'rose').headRadius);
  });

  describe('biedermeier', () => {
    const RINGS = {
      shape: 'biedermeier',
      stems: [
        { flower: 'rose', color: 'red', count: 1 },
        { flower: 'tulip', color: 'yellow', count: 6 },
        { flower: 'rose', color: 'white', count: 10 },
      ],
      filler: [{ id: 'babys-breath', count: 10 }],
    };

    it('gives each entry its own ring, outward in entry order, with a lone first flower in the middle', () => {
      const l = layout(RINGS);
      const rings = ['s0', 's1', 's2', 'f0'].map((key, i) => {
        const id = ['rose', 'tulip', 'rose', 'babys-breath'][i];
        const colorId = ['red', 'yellow', 'white', undefined][i];
        return l.placements.filter((p) => p.id === id && p.colorId === colorId).map((p) => polar(l, p));
      });
      expect(rings.map((r) => r.length)).toEqual([1, 6, 10, 10]);
      expect(rings[0][0]).toBeLessThan(1e-6);
      for (let k = 1; k < rings.length; k++) {
        expect(Math.min(...rings[k]), `ring ${k}`).toBeGreaterThan(Math.max(...rings[k - 1]));
      }
    });

    it('lifts smaller heads so the rings meet in an even dome', () => {
      const l = layout(RINGS);
      const rho = (p) => Math.hypot(...p.head.map((v, i) => v - l.dome.center[i]));
      const tulip = l.placements.find((p) => p.id === 'tulip'), rose = l.placements.find((p) => p.colorId === 'white');
      expect(rho(tulip)).toBeGreaterThan(rho(rose) + 0.05);
    });

    it('keeps the greenery as a collar at the rim', () => {
      const l = layout({ ...RINGS, greenery: [{ id: 'fern', count: 6 }] });
      for (const p of l.placements.filter((q) => q.kind === 'greenery')) expect(p.inDome).toBe(false);
    });
  });

  describe('trailing vines', () => {
    const VINES = { trailing: [{ id: 'ivy', count: 3 }, { id: 'amaranthus', count: 2 }] };

    it('never move the flowers: they draw from their own random stream', () => {
      const without = layout(), withVines = layout(VINES);
      without.placements.forEach((p, i) => {
        const q = withVines.placements[i];
        expect(q.head).toEqual(p.head);
        expect([q.variant, q.spin]).toEqual([p.variant, p.spin]);
      });
      expect(withVines.wrapFrame).toEqual(without.wrapFrame);
    });

    it('come last, and leave the rim at the front, beyond the dome', () => {
      const l = layout(VINES);
      const vines = l.placements.filter((p) => p.kind === 'trailing');
      expect(vines.map((p) => p.obj)).toEqual([21, 22, 23, 24, 25]);
      for (const p of vines) {
        expect(p.inDome).toBe(false);
        expect(polar(l, p)).toBeGreaterThanOrEqual(l.dome.thetaMax - 1e-9);
        expect(p.head[2]).toBeGreaterThan(0); // the bow's side
        expect(p.stemLength).toBeCloseTo(p.bindDistance + 0.3, 9);
      }
    });

    it('tell the recipe which way is down, and arch out past the wrap', () => {
      const l = layout(VINES);
      for (const p of l.placements.filter((q) => q.kind === 'trailing')) {
        const down = mat3Apply(p.xf.m, p.down);
        for (let a = 0; a < 3; a++) expect(down[a]).toBeCloseTo([0, -1, 0][a], 9);
        expect(Math.hypot(p.head[0], p.head[2]) + p.reach).toBeGreaterThan(l.wrapFrame.top.r);
        expect(p.trail).toBeGreaterThan(0.5);
      }
    });

    it('make a cascade\'s teardrop: much longer trails, longest in the middle', () => {
      const vines = (l) => l.placements.filter((p) => p.kind === 'trailing');
      const six = { trailing: [{ id: 'ivy', count: 4 }, { id: 'jasmine', count: 2 }] };
      const round = vines(layout(six)), cascade = vines(layout({ ...six, shape: 'cascade' }));
      const mean = (vs) => vs.reduce((s, p) => s + p.trail, 0) / vs.length;
      expect(mean(cascade)).toBeGreaterThan(mean(round) * 1.8);
      // Sorted by how far round from the front (+z) each vine leaves the rim.
      const byAngle = [...cascade].sort((a, b) => Math.abs(Math.atan2(a.head[0], a.head[2])) - Math.abs(Math.atan2(b.head[0], b.head[2])));
      const middle = byAngle.slice(0, 2), sides = byAngle.slice(-2);
      expect(Math.min(...middle.map((p) => p.trail))).toBeGreaterThan(Math.max(...sides.map((p) => p.trail)));
    });

    it('hang shorter from a posy than from a round bouquet', () => {
      const mean = (l) => {
        const t = l.placements.filter((p) => p.kind === 'trailing').map((p) => p.trail);
        return t.reduce((s, v) => s + v, 0) / t.length;
      };
      expect(mean(layout({ ...VINES, shape: 'posy' }))).toBeLessThan(mean(layout(VINES)));
    });
  });

  it('refuses layout versions it does not know', () => {
    expect(() => arrange({ ...bouquet(), layoutVersion: LAYOUT_VERSION + 1 }, catalogs)).toThrow(/layout version/);
  });
});
