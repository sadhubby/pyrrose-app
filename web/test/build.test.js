import { describe, expect, it } from 'vitest';
import flowerCatalog from '../src/catalog/flowers.json';
import extrasCatalog from '../src/catalog/extras.json';
import { buildBouquet } from '../src/bouquet/build.js';
import { validateBouquet } from '../src/bouquet/schema.js';
import { POINT_BUDGET } from '../src/engine/detail.js';
import { appendCloud, createCloud, pushPoint } from '../src/engine/sample.js';
import { createGrid, RAMPS, render } from '../src/engine/raster.js';
import { createCamera, DEG } from '../src/engine/math.js';
import { toText } from '../src/engine/export.js';
import { PART } from '../src/flowers/parts.js';
import { PRESETS } from '../src/lab/presets.js';

const catalogs = { flowers: flowerCatalog.flowers, extras: extrasCatalog.extras };
const valid = (input) => {
  const r = validateBouquet(input, catalogs);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.bouquet;
};

const FLOWERS_ONLY = valid({
  seed: 11,
  stems: [{ flower: 'rose', color: 'red', count: 3 }, { flower: 'tulip', color: 'yellow', count: 5 }],
});
// Every catalog flower in up to two colours, filled to the 30-stem limit, so
// new recipes are checked here automatically.
const fullStems = flowerCatalog.flowers.flatMap((f) => f.colors.slice(0, 2).map((c) => ({ flower: f.id, color: c.id, count: 1 })));
for (let i = 0; fullStems.reduce((s, e) => s + e.count, 0) < 30; i = (i + 1) % fullStems.length) {
  if (fullStems[i].count < 12) fullStems[i].count++;
}
const FULL = valid({ seed: 12, stems: fullStems });
const FULL_COUNT = 30;

describe('appendCloud clipping', () => {
  it('drops points below clipBelowY in world space', () => {
    const src = createCloud();
    for (const y of [-2, -0.5, 0.5]) pushPoint(src, [0, y, 0], [0, 1, 0], { pal: 1, part: 4, obj: 0 });
    const dst = appendCloud(createCloud(), src, { xf: { m: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 1, 0] }, clipBelowY: 0 });
    expect(Array.from(dst.pos.subarray(0, dst.n * 3)).filter((_, i) => i % 3 === 1)).toEqual([0.5, 1.5]);
  });
});

describe('buildBouquet', () => {
  it('builds the same cloud every time, and a different one for another seed', () => {
    const a = buildBouquet(FLOWERS_ONLY, catalogs, { detail: 0.5 }).cloud;
    const b = buildBouquet(FLOWERS_ONLY, catalogs, { detail: 0.5 }).cloud;
    expect(a.n).toBe(b.n);
    expect(a.pos.subarray(0, a.n * 3)).toEqual(b.pos.subarray(0, b.n * 3));
    const c = buildBouquet({ ...FLOWERS_ONLY, seed: 99 }, catalogs, { detail: 0.5 }).cloud;
    expect(c.pos.subarray(0, 300)).not.toEqual(a.pos.subarray(0, 300));
  });

  it('lists one object per stem, then the wrap and ribbon, each with an anchor inside the bouquet', () => {
    const { objects, bounds } = buildBouquet(FLOWERS_ONLY, catalogs, { detail: 0.5 });
    expect(objects.map((o) => o.obj)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(objects[0]).toMatchObject({ kind: 'flower', id: 'rose', name: 'Rose', colorId: 'red', colorMeaning: 'Romantic love', role: 'focal' });
    expect(objects[7]).toMatchObject({ id: 'tulip', colorId: 'yellow', role: 'secondary' });
    expect(objects[8]).toMatchObject({ kind: 'wrap', id: 'kraft', name: 'Kraft paper' });
    expect(objects[9]).toMatchObject({ kind: 'ribbon', id: 'satin', name: 'Satin ribbon' });
    for (const o of objects) {
      for (let a = 0; a < 3; a++) {
        expect(o.anchor[a]).toBeGreaterThanOrEqual(bounds.min[a]);
        expect(o.anchor[a]).toBeLessThanOrEqual(bounds.max[a]);
      }
      if (o.kind === 'flower') expect(o.anchor[1]).toBeGreaterThan(0.5); // a bloom, up in the dome
    }
  });

  it('leaves out a wrap or ribbon of "none"', () => {
    const r = buildBouquet({ ...FLOWERS_ONLY, wrap: { id: 'none' }, ribbon: { id: 'none' } }, catalogs, { detail: 0.5 });
    expect(r.objects.map((o) => o.kind)).not.toContain('wrap');
    expect(r.objects.map((o) => o.kind)).not.toContain('ribbon');
  });

  it('draws greenery and filler with their own objects and meanings', () => {
    const b = valid({ seed: 4, stems: [{ flower: 'rose' }], filler: [{ id: 'babys-breath', count: 2 }], greenery: [{ id: 'eucalyptus' }, { id: 'fern' }] });
    const { objects, missing } = buildBouquet(b, catalogs, { detail: 0.5 });
    expect(missing).toEqual([]);
    expect(objects.slice(1, 5)).toMatchObject([
      { kind: 'filler', id: 'babys-breath', meaning: 'Everlasting love' },
      { kind: 'filler', id: 'babys-breath' },
      { kind: 'greenery', id: 'eucalyptus', meaning: 'Protection' },
      { kind: 'greenery', id: 'fern', meaning: 'Fascination' },
    ]);
  });

  it('draws waxflower with its meaning', () => {
    const b = valid({ seed: 5, stems: [{ flower: 'rose' }], filler: [{ id: 'waxflower', count: 2 }] });
    const { objects, missing } = buildBouquet(b, catalogs, { detail: 0.5 });
    expect(missing).toEqual([]);
    expect(objects.filter((o) => o.kind === 'filler').map((o) => [o.id, o.meaning]))
      .toEqual([['waxflower', 'Lasting success'], ['waxflower', 'Lasting success']]);
  });

  it('keeps every flower colour and every extra within the palette', () => {
    const b = valid({
      seed: 21, shape: 'cascade',
      stems: flowerCatalog.flowers.flatMap((f) => f.colors.map((c) => ({ flower: f.id, color: c.id, count: 1 }))),
      filler: [{ id: 'babys-breath' }, { id: 'waxflower' }, { id: 'statice' }],
      greenery: [{ id: 'eucalyptus' }, { id: 'fern' }, { id: 'ruscus' }],
      trailing: [{ id: 'ivy' }, { id: 'jasmine' }, { id: 'amaranthus' }],
    });
    const { cloud, palette, missing } = buildBouquet(b, catalogs, { detail: 0.4 });
    expect(missing).toEqual([]);
    expect(palette.length).toBeLessThanOrEqual(256);
    for (let i = 0; i < cloud.n; i++) expect(palette[cloud.pal[i]], `pal ${cloud.pal[i]}`).toBeTruthy();
  });

  it('builds a full filler mix at the extras limit', () => {
    const b = valid({
      seed: 22, stems: [{ flower: 'rose' }],
      filler: [{ id: 'babys-breath', count: 4 }, { id: 'waxflower', count: 4 }, { id: 'statice', count: 4 }],
      greenery: [{ id: 'eucalyptus', count: 4 }, { id: 'fern', count: 4 }, { id: 'ruscus', count: 4 }],
    });
    const { cloud, palette, objects, missing } = buildBouquet(b, catalogs, { detail: 0.5 });
    expect(missing).toEqual([]);
    expect(objects.filter((o) => o.kind === 'filler' || o.kind === 'greenery')).toHaveLength(24);
    for (let i = 0; i < cloud.n; i++) expect(palette[cloud.pal[i]], `pal ${cloud.pal[i]}`).toBeTruthy();
  });

  it('draws trailing vines in front, with their meanings, uncut by the cut line', () => {
    const b = valid({ seed: 9, stems: [{ flower: 'rose', count: 5 }], trailing: [{ id: 'ivy', count: 2 }, { id: 'jasmine' }, { id: 'amaranthus' }] });
    const { objects, cloud, missing } = buildBouquet(b, catalogs, { detail: 0.5 });
    expect(missing).toEqual([]);
    const vines = objects.filter((o) => o.kind === 'trailing');
    expect(vines.map((o) => [o.id, o.meaning])).toEqual([
      ['ivy', 'Fidelity'], ['ivy', 'Fidelity'], ['jasmine', 'Amiability'], ['amaranthus', 'Undying love'],
    ]);
    for (const o of vines) {
      expect(o.anchor[2]).toBeGreaterThan(0);
      // The trail hangs well below where it leaves the rim.
      let low = Infinity;
      for (let i = 0; i < cloud.n; i++) if (cloud.obj[i] === o.obj && cloud.part[i] !== PART.stem) low = Math.min(low, cloud.pos[i * 3 + 1]);
      expect(low).toBeLessThan(o.anchor[1] - 0.2);
    }
  });

  it('tags every point with its stem and gives every palette index a colour', () => {
    const { cloud, palette } = buildBouquet(FULL, catalogs, { detail: 0.5 });
    expect(palette.length).toBeLessThanOrEqual(256);
    const seen = new Set();
    for (let i = 0; i < cloud.n; i++) {
      expect(palette[cloud.pal[i]], `pal ${cloud.pal[i]}`).toBeTruthy();
      seen.add(cloud.obj[i]);
    }
    // Stems, then the wrap and the ribbon.
    expect([...seen].sort((a, b) => a - b)).toEqual(Array.from({ length: FULL_COUNT + 2 }, (_, i) => i + 1));
  });

  it('shares one palette block per flower and colour', () => {
    const one = buildBouquet(valid({ seed: 1, stems: [{ flower: 'rose', color: 'red', count: 1 }] }), catalogs, { detail: 0.5 });
    const many = buildBouquet(valid({ seed: 1, stems: [{ flower: 'rose', color: 'red', count: 9 }] }), catalogs, { detail: 0.5 });
    expect(many.palette.length).toBe(one.palette.length);
    const two = buildBouquet(valid({ seed: 1, stems: [{ flower: 'rose', color: 'red' }, { flower: 'rose', color: 'white' }] }), catalogs, { detail: 0.5 });
    expect(two.palette.length).toBeGreaterThan(one.palette.length);
  });

  it('cuts stems level at the cut line', () => {
    const { cloud, layout } = buildBouquet(FULL, catalogs, { detail: 0.5 });
    let low = Infinity;
    for (let i = 0; i < cloud.n; i++) low = Math.min(low, cloud.pos[i * 3 + 1]);
    expect(low).toBeGreaterThanOrEqual(layout.cutY);
    expect(low).toBeLessThan(layout.cutY + 0.05);
  });

  it('ties every stem at the binding point: bends stop there', () => {
    const { cloud, layout } = buildBouquet(FULL, catalogs, { detail: 1 });
    for (const p of layout.placements) {
      // Stem points of this object within a thin slice through the binding.
      let worst = 0, n = 0;
      for (let i = 0; i < cloud.n; i++) {
        if (cloud.obj[i] !== p.obj || cloud.part[i] !== PART.stem) continue;
        const y = cloud.pos[i * 3 + 1];
        if (Math.abs(y) > 0.01) continue;
        worst = Math.max(worst, Math.hypot(cloud.pos[i * 3], cloud.pos[i * 3 + 2]));
        n++;
      }
      expect(n, `obj ${p.obj}`).toBeGreaterThan(0);
      expect(worst, `obj ${p.obj}`).toBeLessThan(0.07); // stem radius + the slice's slant
    }
  });

  it('strips leaves below the binding point', () => {
    const { cloud } = buildBouquet(FULL, catalogs, { detail: 0.5 });
    for (let i = 0; i < cloud.n; i++) {
      if (cloud.part[i] === PART.leaf) expect(cloud.pos[i * 3 + 1]).toBeGreaterThan(-0.05);
    }
  });

  it('stays within the point budget at bouquet detail', () => {
    const { cloud } = buildBouquet(FULL, catalogs, { detail: 0.6 });
    expect(cloud.n).toBeLessThan(POINT_BUDGET / 2);
  });

  it('lists extras it cannot draw yet instead of failing', () => {
    const moss = { id: 'moss', name: 'Moss', kind: 'greenery', headRadius: 0.2, recipe: 'moss' };
    const withMoss = { ...catalogs, extras: [...catalogs.extras, moss] };
    const b = validateBouquet({ seed: 3, stems: [{ flower: 'rose' }], greenery: [{ id: 'moss', count: 2 }] }, withMoss).bouquet;
    const r = buildBouquet(b, withMoss, { detail: 0.5 });
    expect(r.objects.map((o) => o.kind)).toEqual(['flower', 'wrap', 'ribbon']);
    expect(r.missing).toEqual(['moss']);
  });
});

describe('presets', () => {
  it.each(PRESETS.map((p) => [p.id, p]))('%s is a valid bouquet', (_id, p) => {
    expect(validateBouquet(p.bouquet, catalogs).errors).toEqual([]);
  });

  // Text snapshots of whole bouquets: any change to the look shows up as a diff.
  it.each(PRESETS.flatMap((p) => [[p.id, 'front', 0, 0.15], [p.id, 'high', 2.2, 0.75]]))(
    'renders %s from the %s',
    (id, _view, yaw, pitch) => {
      const preset = PRESETS.find((p) => p.id === id);
      const { cloud, bounds } = buildBouquet(valid(preset.bouquet), catalogs, { detail: 0.6 });
      const grid = createGrid(100, 50, 0.5);
      render(cloud, createCamera({ target: bounds.center, yaw, pitch, distance: Math.max(...bounds.size) * 2 }), grid);
      expect(`\n${toText(grid, RAMPS.classic)}\n`).toMatchSnapshot();
    },
  );
});

describe('accents', () => {
  const withAccents = (wrap, ribbon = { id: 'satin', style: 'bow' }) => valid({
    seed: 5, stems: [{ flower: 'rose', color: 'red', count: 5 }], wrap, ribbon, accents: ['pearls', 'brooch', 'charm'],
  });
  const pointsOf = (built, obj) => {
    const out = [];
    for (let i = 0; i < built.cloud.n; i++) if (built.cloud.obj[i] === obj) out.push([...built.cloud.pos.subarray(i * 3, i * 3 + 3)]);
    return out;
  };

  it('numbers each accent after the ribbon, in the order given', () => {
    const { objects } = buildBouquet(withAccents({ id: 'kraft' }), catalogs, { detail: 0.5 });
    expect(objects.slice(-3).map((o) => [o.kind, o.id, o.obj])).toEqual([['accent', 'pearls', 8], ['accent', 'brooch', 9], ['accent', 'charm', 10]]);
  });

  it('pins the brooch in front of the bow, and rests pearls and charm outside the wrap below the binding', () => {
    const built = buildBouquet(withAccents({ id: 'kraft' }), catalogs, { detail: 0.5 });
    const frame = built.layout.wrapFrame;
    const ribbonFront = Math.max(...pointsOf(built, 7).filter((p) => Math.abs(p[0]) < 0.03 && Math.abs(p[1]) < 0.03).map((p) => p[2]));
    expect(Math.max(...pointsOf(built, 9).map((p) => p[2]))).toBeGreaterThan(ribbonFront);
    for (const obj of [8, 10]) {
      for (const [x, y, z] of pointsOf(built, obj)) {
        expect(y).toBeLessThan(-0.05);
        expect(y).toBeGreaterThan(frame.bottom.y);
        // Outside the smooth wrap outline (pleats aside).
        const t = Math.min(1, y / frame.bottom.y) ** 1.4;
        expect(Math.hypot(x, z)).toBeGreaterThan(frame.waist.r + (frame.bottom.r - frame.waist.r) * t - 0.01);
      }
    }
  });

  it('winds the pearls round the binding when there is no wrap', () => {
    const built = buildBouquet(withAccents({ id: 'none' }), catalogs, { detail: 0.5 });
    const pearls = built.objects.find((o) => o.id === 'pearls').obj;
    for (const [, y] of pointsOf(built, pearls)) expect(Math.abs(y)).toBeLessThan(0.08);
  });

  it('adds one palette block per accent', () => {
    const plain = buildBouquet(valid({ seed: 5, stems: [{ flower: 'rose', color: 'red', count: 5 }] }), catalogs, { detail: 0.5 });
    const built = buildBouquet(withAccents({ id: 'kraft' }), catalogs, { detail: 0.5 });
    expect(built.palette.length).toBeGreaterThan(plain.palette.length);
    for (let i = 0; i < built.cloud.n; i++) expect(built.palette[built.cloud.pal[i]]).toBeTruthy();
  });
});

describe('cherry blossom', () => {
  const cherry = (extra = {}) => valid({
    seed: 21,
    stems: [{ flower: 'cherry-blossom', color: 'pink', count: 5 }, { flower: 'cherry-blossom', color: 'deep pink', count: 2 }],
    wrap: { id: 'none' }, ribbon: { id: 'satin', style: 'tails' },
    ...(extra.shape === 'cascade' ? { trailing: [{ id: 'ivy' }] } : {}),
    ...extra,
  });

  it.each(['round', 'posy', 'cascade', 'biedermeier'])('builds a cherry-only %s bouquet, every stem tied at the binding', (shape) => {
    const { cloud, layout, objects } = buildBouquet(cherry({ shape }), catalogs, { detail: 1 });
    const flowers = new Set(objects.filter((o) => o.kind === 'flower').map((o) => o.obj));
    expect(flowers.size).toBe(7);
    for (const p of layout.placements.filter((q) => flowers.has(q.obj))) {
      let n = 0;
      for (let i = 0; i < cloud.n; i++) {
        if (cloud.obj[i] !== p.obj || cloud.part[i] !== PART.stem) continue;
        if (Math.abs(cloud.pos[i * 3 + 1]) > 0.01) continue;
        expect(Math.hypot(cloud.pos[i * 3], cloud.pos[i * 3 + 2]), `obj ${p.obj}`).toBeLessThan(0.07);
        n++;
      }
      expect(n, `obj ${p.obj}`).toBeGreaterThan(0);
    }
  });

  it('bends each spray back up toward the sky, even from the rim of a mixed bouquet', () => {
    const b = valid({ seed: 515, stems: [{ flower: 'rose', color: 'red', count: 5 }, { flower: 'cherry-blossom', color: 'pink', count: 4 }] });
    const { cloud, layout, objects } = buildBouquet(b, catalogs, { detail: 0.5 });
    const cherries = objects.filter((o) => o.id === 'cherry-blossom').map((o) => o.obj);
    expect(cherries).toHaveLength(4);
    for (const obj of cherries) {
      const head = layout.placements.find((q) => q.obj === obj).xf.t;
      const c = [0, 0, 0];
      let n = 0;
      for (let i = 0; i < cloud.n; i++) {
        if (cloud.obj[i] !== obj || cloud.part[i] !== PART.petal) continue;
        for (let a = 0; a < 3; a++) c[a] += cloud.pos[i * 3 + a] - head[a];
        n++;
      }
      const lean = Math.acos(c[1] / Math.hypot(...c)) / DEG;
      expect(lean, `obj ${obj}`).toBeLessThan(30);
    }
  });

  it('keeps all three cherry colours plus every other flower within the palette', () => {
    const stems = [
      ...['pink', 'deep pink', 'white'].map((color) => ({ flower: 'cherry-blossom', color, count: 1 })),
      ...flowerCatalog.flowers.filter((f) => f.id !== 'cherry-blossom').map((f) => ({ flower: f.id, color: f.colors[0].id, count: 1 })),
    ];
    const { cloud, palette } = buildBouquet(valid({ seed: 3, stems }), catalogs, { detail: 0.5 });
    for (let i = 0; i < cloud.n; i++) expect(palette[cloud.pal[i]]).toBeTruthy();
  });
});
