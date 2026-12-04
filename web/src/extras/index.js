// Registry of extras recipes (greenery, filler, wrap, ribbon), keyed by the
// catalog entry's `recipe`. Same shape as flowers/index.js RECIPES. B1.4
// adds the recipes; until then build.js skips extras it cannot draw and
// lists them in `missing`.

/**
 * @typedef {object} ExtraRecipe
 * @property {(cloud: import('../engine/sample.js').Cloud, o: import('../flowers/parts.js').RecipeOptions & { params?: object }) => void} build
 * @property {(rgb?: number[]) => Array<number[] | null>} palette
 */

/** @type {Record<string, ExtraRecipe>} */
export const EXTRA_RECIPES = {};
