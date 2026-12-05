// Recipe registry: catalog entry + colour → point cloud, palette and bounds.
import { computeBounds, createCloud } from '../engine/sample.js';
import { hexToRgb } from '../engine/raster.js';
import { buildRose, rosePalette } from './rose.js';
import { buildTulip, tulipPalette } from './tulip.js';
import { buildDaisy, daisyPalette } from './daisy.js';
import { buildSunflower, sunflowerPalette } from './sunflower.js';
import { buildPeony, peonyPalette } from './peony.js';
import { buildRanunculus, ranunculusPalette } from './ranunculus.js';
import { buildLily, lilyPalette } from './lily.js';
import { buildLavender, lavenderPalette } from './lavender.js';
import { buildCherryBlossom, cherryBlossomPalette } from './cherryBlossom.js';
import { PART } from './parts.js';

export { PART, PART_NAMES } from './parts.js';

/**
 * @typedef {object} Recipe
 * @property {(cloud: import('../engine/sample.js').Cloud, o: { detail?: number, obj?: number, stem?: StemParams }) => void} build
 * @property {(petalRgb: number[]) => Array<number[] | null>} palette
 */

/** @type {Record<string, Recipe>} */
export const RECIPES = {
  rose: { build: buildRose, palette: rosePalette },
  tulip: { build: buildTulip, palette: tulipPalette },
  daisy: { build: buildDaisy, palette: daisyPalette },
  sunflower: { build: buildSunflower, palette: sunflowerPalette },
  peony: { build: buildPeony, palette: peonyPalette },
  ranunculus: { build: buildRanunculus, palette: ranunculusPalette },
  lily: { build: buildLily, palette: lilyPalette },
  lavender: { build: buildLavender, palette: lavenderPalette },
  cherryBlossom: { build: buildCherryBlossom, palette: cherryBlossomPalette },
};

/**
 * @typedef {object} CatalogFlower
 * @property {string} id
 * @property {string} name
 * @property {string} recipe
 * @property {{ id: string, hex: string, meaning?: string }[]} colors
 * @property {StemParams} [stem]
 */

/** @typedef {{ wobble?: number, nod?: number }} StemParams  wobble in world units, nod in degrees */

const geometryCache = new Map();

/**
 * Builds one flower: `bounds` covers every point, `focus` is a tighter box
 * around the bloom for framing. Geometry is cached per flower, detail and obj; the
 * returned cloud is shared, so callers must not mutate it.
 * @param {CatalogFlower} entry
 * @param {string} [colorId] defaults to the entry's first colour
 */
export function buildFlower(entry, colorId, { detail = 1, obj = 0 } = {}) {
  const recipe = RECIPES[entry.recipe];
  if (!recipe) throw new Error(`unknown recipe "${entry.recipe}" for flower "${entry.id}"`);
  const color = entry.colors.find((c) => c.id === colorId) ?? entry.colors[0];

  const cacheKey = `${entry.id}|${detail}|${obj}`;
  let geo = geometryCache.get(cacheKey);
  if (!geo) {
    const cloud = createCloud();
    recipe.build(cloud, { detail, obj, stem: entry.stem });
    const bloom = computeBounds(cloud, (p) => p === PART.petal || p === PART.center);
    geo = { cloud, bounds: computeBounds(cloud), focus: focusOn(bloom) };
    geometryCache.set(cacheKey, geo);
  }
  return {
    cloud: geo.cloud,
    bounds: geo.bounds,
    focus: geo.focus,
    palette: recipe.palette(hexToRgb(color.hex)),
    color,
  };
}

/**
 * Framing box for a single flower: the bloom plus a stretch of stem below
 * it, so the head fills most of the view.
 */
function focusOn(bloom) {
  const extra = bloom.size[1] * 1.4;
  const min = [bloom.min[0], bloom.min[1] - extra, bloom.min[2]];
  const max = [...bloom.max];
  return {
    min, max,
    size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
    center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
  };
}
