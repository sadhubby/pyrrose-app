// Small ASCII pictures of the draft in each shape, for the shape step.
// DOM-free: returns the HTML <pre> from toHtml.
// Contract: docs/architecture/bouquet-creator.md.
import { buildBouquet } from '../bouquet/build.js';
import { createCamera, frameDistance } from '../engine/math.js';
import { buildPaletteCss, createGrid, RAMPS, render } from '../engine/raster.js';
import { toHtml } from '../engine/export.js';
import { PAPERS, paperOf } from '../engine/paper.js';

/** Characters are about twice as tall as wide. */
const CELL_ASPECT = 0.5;

/**
 * @param {object} bouquet a validated bouquet
 * @param {'round' | 'posy' | 'cascade' | 'biedermeier'} shape drawn in place of the bouquet's own
 * @param {{ flowers: object[], extras: object[] }} catalogs
 * @returns {string} `<pre>` with coloured spans
 */
export function shapeThumb(bouquet, shape, catalogs, { cols = 24, rows = 12 } = {}) {
  const { cloud, palette, bounds } = buildBouquet({ ...bouquet, shape }, catalogs, { detail: 0.5 });
  const grid = createGrid(cols, rows, CELL_ASPECT);
  // A fixed three-quarter view from slightly above, framed to fit.
  const camera = createCamera({ target: bounds.center, yaw: 0.5, pitch: 0.25 });
  camera.distance = frameDistance(bounds, camera.fov, (cols * CELL_ASPECT) / rows);
  render(cloud, camera, grid);
  const paper = paperOf(bouquet);
  return toHtml(grid, RAMPS.classic, buildPaletteCss(palette, { paper }), { background: PAPERS[paper].background });
}
