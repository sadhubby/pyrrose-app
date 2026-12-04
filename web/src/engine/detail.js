// Picks how densely to sample a scene so that, at the current zoom, points
// land no further apart than about one sample cell (the hole-fill pass
// closes single-sample gaps). No DOM.

/** Allowed detail levels; scenes are cached per level. */
export const DETAIL_LEVELS = Object.freeze([0.5, 0.75, 1, 1.5, 2, 3, 4, 6]);

/** World spacing between samples at detail 1 (matches flowers/parts.js SPACING). */
export const BASE_SPACING = 0.022;

/** Target point spacing in sample cells. */
const SPACING_IN_SAMPLES = 1.2;

/** Default cap on points in one scene. */
export const POINT_BUDGET = 600_000;

/**
 * @param {object} o
 * @param {import('./math.js').Camera} o.camera
 * @param {{ H: number, ss: number, cellAspect: number }} o.grid
 * @param {number} [o.radius]      rough radius of the scene (its near side sets the scale)
 * @param {number} [o.basePoints]  points in the scene at detail 1 (for the budget)
 * @param {number} [o.budget]
 * @param {number} [o.bias]        multiplies the required detail (user "detail" knob)
 * @returns {number} one of DETAIL_LEVELS
 */
export function requiredDetail({ camera, grid, radius = 0, basePoints = 0, budget = POINT_BUDGET, bias = 1 }) {
  const dist = Math.max(0.1, camera.distance - radius * 0.5);
  const rowWorld = (2 * dist * Math.tan(camera.fov / 2)) / grid.H;
  const sampleWorld = (rowWorld / grid.ss) * grid.cellAspect; // sample width (the smaller side)
  const needed = (BASE_SPACING / (SPACING_IN_SAMPLES * sampleWorld)) * bias;

  // Point count grows with detail² (surfaces are 2-D).
  const maxByBudget = basePoints > 0 ? Math.sqrt(budget / basePoints) : Infinity;

  let level = DETAIL_LEVELS[0];
  for (const l of DETAIL_LEVELS) {
    if (l > maxByBudget) break;
    level = l;
    if (l >= needed) break;
  }
  return level;
}
