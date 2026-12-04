// Registry of extras recipes (greenery, filler, wrap, ribbon), keyed by the
// catalog entry's `recipe`. Greenery and filler are placed like flowers and
// take RecipeOptions; wrap and ribbon are built in world space from the
// layout's wrapFrame.
import { buildBabysBreath, babysBreathPalette } from './babysBreath.js';
import { buildEucalyptus, eucalyptusPalette } from './eucalyptus.js';
import { buildFern, fernPalette } from './fern.js';
import { buildRibbon, ribbonPalette } from './ribbon.js';
import { buildWrap, wrapPalette } from './wrap.js';

/**
 * @typedef {object} ExtraRecipe
 * @property {(cloud: import('../engine/sample.js').Cloud, o: any) => void} build
 * @property {(rgb?: number[]) => Array<number[] | null>} palette
 * @property {boolean} [finishing]  built from wrapFrame in world space (wrap, ribbon)
 */

/** @type {Record<string, ExtraRecipe>} */
export const EXTRA_RECIPES = {
  eucalyptus: { build: buildEucalyptus, palette: eucalyptusPalette },
  fern: { build: buildFern, palette: fernPalette },
  'babys-breath': { build: buildBabysBreath, palette: babysBreathPalette },
  wrap: { build: buildWrap, palette: wrapPalette, finishing: true },
  ribbon: { build: buildRibbon, palette: ribbonPalette, finishing: true },
};
