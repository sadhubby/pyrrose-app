// Assembly: a validated bouquet → one point cloud with a shared palette and
// a list of the objects in it (what Phase C's labels and tap-to-info read).
// No DOM; runs wherever the engine runs.
import { createCloud, appendCloud, computeBounds } from '../engine/sample.js';
import { hexToRgb } from '../engine/raster.js';
import { RECIPES } from '../flowers/index.js';
import { PART } from '../flowers/parts.js';
import { EXTRA_RECIPES } from '../extras/index.js';
import { arrange } from './arrange.js';

/** Palette indices are Uint8 in the cloud. */
const MAX_PALETTE = 256;

/**
 * @typedef {object} BouquetObject
 * @property {number} obj
 * @property {'flower' | 'filler' | 'greenery' | 'trailing' | 'wrap' | 'ribbon' | 'accent'} kind
 * @property {string} id
 * @property {string} name
 * @property {string} [colorId]
 * @property {string} [colorMeaning]
 * @property {string} [meaning]
 * @property {string} [scientificName]
 * @property {string} role
 * @property {number[]} anchor   world centre of the bloom, or of the object's
 *   foliage, paper or ribbon (label leader-line target)
 */

/** Per-stem geometry, keyed by everything that shapes it. Shared between bouquets. */
const stemCache = new Map();
const STEM_CACHE_MAX = 600;

/**
 * @param {import('./schema.js').Bouquet} bouquet  already validated
 * @param {{ flowers: object[], extras: object[] }} catalogs
 * @param {{ detail?: number }} [opts]
 * @returns {{ cloud: import('../engine/sample.js').Cloud, palette: Array<number[] | null>,
 *   bounds: ReturnType<typeof computeBounds>, focus: ReturnType<typeof computeBounds>,
 *   objects: BouquetObject[], layout: import('./arrange.js').Layout, missing: string[] }}
 */
export function buildBouquet(bouquet, catalogs, { detail = 1 } = {}) {
  const layout = arrange(bouquet, catalogs);
  const cloud = createCloud(64 * 1024);
  /** @type {Array<number[] | null>} */
  const palette = [null];
  const blocks = new Map();
  const objects = [];
  const missing = new Set();

  /** One palette block per key (recipe + colour), shared by every stem that uses it. */
  const paletteBlock = (key, make) => {
    let offset = blocks.get(key);
    if (offset === undefined) {
      const block = make();
      offset = palette.length - 1; // index 0 of every block is unused
      if (offset + block.length > MAX_PALETTE) {
        throw new Error(`bouquet needs more than ${MAX_PALETTE} palette entries`);
      }
      for (let i = 1; i < block.length; i++) palette[offset + i] = block[i] ?? null;
      blocks.set(key, offset);
    }
    return offset;
  };

  for (const p of layout.placements) {
    const entry = p.kind === 'flower'
      ? catalogs.flowers.find((f) => f.id === p.id)
      : catalogs.extras.find((e) => e.id === p.id);
    const recipe = p.kind === 'flower' ? RECIPES[entry.recipe] : EXTRA_RECIPES[entry.recipe];
    if (!recipe) {
      missing.add(p.id);
      continue;
    }
    const color = p.kind === 'flower' ? entry.colors.find((c) => c.id === p.colorId) : null;

    const offset = paletteBlock(`${p.kind}|${p.id}|${p.colorId ?? ''}`,
      () => (color ? recipe.palette(hexToRgb(color.hex)) : recipe.palette()));

    const src = stemCloud(entry, recipe, p, layout, detail);
    const before = cloud.n;
    // Vines hang below the cut line on purpose; only the stems are cut level.
    const clip = p.kind === 'trailing' ? {} : { clipBelowY: layout.cutY };
    appendCloud(cloud, src, { xf: p.xf, palOffset: offset, obj: p.obj, ...clip });

    objects.push({
      obj: p.obj,
      kind: p.kind,
      id: p.id,
      name: entry.name ?? p.id,
      ...(color && { colorId: color.id, colorMeaning: color.meaning }),
      ...(entry.meaning && { meaning: entry.meaning }),
      ...(entry.scientificName && { scientificName: entry.scientificName }),
      role: p.role,
      anchor: centreOf(cloud, before, cloud.n) ?? [...p.head],
    });
  }

  // Wrap, ribbon and accents, built in world space around the binding,
  // numbered after the stems.
  let nextObj = layout.placements.length + 1;
  const finishing = [
    ['wrap', bouquet.wrap], ['ribbon', bouquet.ribbon],
    ...(bouquet.accents ?? []).map((id) => ['accent', { id }]),
  ];
  for (const [kind, spec] of finishing) {
    if (!spec || spec.id === 'none') continue;
    const entry = catalogs.extras.find((e) => e.kind === kind && e.id === spec.id);
    const recipe = EXTRA_RECIPES[entry.recipe];
    if (!recipe) {
      missing.add(spec.id);
      continue;
    }
    const obj = nextObj++;
    const offset = paletteBlock(`${kind}|${spec.id}|${spec.color}`, () => recipe.palette(spec.color && hexToRgb(spec.color)));
    const wrapped = bouquet.wrap.id !== 'none';
    const params = { id: spec.id,
      ...(kind === 'ribbon' && { style: spec.style, wrapped }),
      ...(kind === 'accent' && { wrapped, ribbon: bouquet.ribbon.id }) };
    const src = finishingCloud(recipe, kind, params, layout, bouquet.seed, detail);
    const before = cloud.n;
    appendCloud(cloud, src, { palOffset: offset, obj, clipBelowY: layout.cutY });
    objects.push({
      obj, kind, id: spec.id, name: entry.name ?? spec.id, role: kind,
      anchor: centreOf(cloud, before, cloud.n) ?? [0, 0, 0],
    });
  }

  // Frame the bouquet from the stems' cut ends up; the view zooms from there.
  const bounds = computeBounds(cloud);
  return { cloud, palette, bounds, focus: bounds, objects, layout, missing: [...missing] };
}

function stemCloud(entry, recipe, p, layout, detail) {
  // Which way the sky is in the recipe's own space: the row of the placement's
  // rotation that gives world y. Sprays (cherry blossom) bend toward it.
  const up = [p.xf.m[3], p.xf.m[4], p.xf.m[5]];
  const key = [
    entry.id, detail, p.variant, p.stemLength.toFixed(4), p.bindDistance.toFixed(4), layout.wobbleScale,
    p.trail?.toFixed(4) ?? '', p.reach?.toFixed(4) ?? '', p.down?.map((v) => v.toFixed(4)).join(',') ?? '',
    up.map((v) => v.toFixed(4)).join(','),
  ].join('|');
  let cloud = stemCache.get(key);
  if (!cloud) {
    cloud = createCloud();
    recipe.build(cloud, {
      detail,
      obj: 0,
      variant: p.variant,
      stem: entry.stem,
      length: p.stemLength,
      bindAt: p.bindDistance,
      wobbleScale: layout.wobbleScale,
      up,
      ...(p.down && { down: p.down, trail: p.trail, reach: p.reach }),
    });
    if (stemCache.size >= STEM_CACHE_MAX) stemCache.delete(stemCache.keys().next().value);
    stemCache.set(key, cloud);
  }
  return cloud;
}

function finishingCloud(recipe, kind, params, layout, seed, detail) {
  const key = [kind, JSON.stringify(params), detail, seed, JSON.stringify(layout.wrapFrame)].join('|');
  let cloud = stemCache.get(key);
  if (!cloud) {
    cloud = createCloud();
    recipe.build(cloud, { detail, obj: 0, variant: seed, frame: layout.wrapFrame, params });
    if (stemCache.size >= STEM_CACHE_MAX) stemCache.delete(stemCache.keys().next().value);
    stemCache.set(key, cloud);
  }
  return cloud;
}

/**
 * Where a label should point: the mean of the bloom's petal and centre
 * points; for foliage, paper and ribbon (no petals), the mean of everything
 * except stems. Null for an empty range.
 */
function centreOf(cloud, from, to) {
  const mean = (keep) => {
    const sum = [0, 0, 0];
    let n = 0;
    for (let i = from; i < to; i++) {
      if (!keep(cloud.part[i])) continue;
      sum[0] += cloud.pos[i * 3];
      sum[1] += cloud.pos[i * 3 + 1];
      sum[2] += cloud.pos[i * 3 + 2];
      n++;
    }
    return n ? sum.map((v) => v / n) : null;
  };
  return mean((part) => part === PART.petal || part === PART.center) ?? mean((part) => part !== PART.stem);
}
