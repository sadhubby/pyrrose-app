// Rasterises a point cloud into a character grid: z-buffer, id-buffer and
// luminance per cell. Characters and colours are derived from the grid at
// draw/export time. No DOM.
import { makeView, NEAR, normalize, projScale } from './math.js';

/** Character ramps, darkest → brightest. */
export const RAMPS = Object.freeze({
  classic: '.,-~:;=!*#$@',
  soft: '.:-=+*#%@',
});

/** Shade levels per palette colour; colour key = pal · SHADES + shade. */
export const SHADES = 8;

/**
 * @typedef {object} Grid
 * @property {number} W columns
 * @property {number} H rows
 * @property {number} cellAspect character width ÷ height
 * @property {Float32Array} invZ 1/depth of the nearest point; 0 = empty cell
 * @property {Float32Array} lum  0..1 brightness of that point
 * @property {Uint8Array} pal    its palette index
 * @property {Uint8Array} part   its part id
 * @property {Uint16Array} obj   its object id
 * @property {Uint16Array} key   colour key (pal · SHADES + shade)
 * @property {Int32Array} fillSrc scratch for the hole-fill and edge passes
 */

/** @returns {Grid} */
export function createGrid(W, H, cellAspect = 0.5) {
  const n = W * H;
  return {
    W, H, cellAspect,
    invZ: new Float32Array(n),
    lum: new Float32Array(n),
    pal: new Uint8Array(n),
    part: new Uint8Array(n),
    obj: new Uint16Array(n),
    key: new Uint16Array(n),
    fillSrc: new Int32Array(n),
  };
}

/**
 * Renders `cloud` seen from `camera` into `grid` (overwriting it).
 *
 * Lighting is camera-relative (a key light behind the viewer's shoulder) so the
 * bouquet reads well from every orbit angle. Shading is two-sided: thin
 * sheets such as petals are lit on whichever face points at the eye.
 *
 * @param {import('./sample.js').Cloud} cloud
 * @param {import('./math.js').Camera} camera
 * @param {Grid} grid
 * Light "wraps" past the terminator (`wrap`), so surfaces turned slightly
 * away from the light fade gradually instead of dropping to ambient.
 *
 * @param {{ ambient?: number, diffuse?: number, wrap?: number, fillHoles?: boolean, edges?: number, light?: number[] }} [opts]
 *   edges: how much to darken cells just behind a nearer surface (0 = off)
 *   light: direction toward the light in camera space [right, up, forward]
 */
export function render(cloud, camera, grid, opts = {}) {
  const ambient = opts.ambient ?? 0.2;
  const diffuse = opts.diffuse ?? 0.8;
  const wrap = opts.wrap ?? 0.35;
  const { W, H, invZ, lum, pal, part, obj, key } = grid;
  invZ.fill(0);

  const { m, eye, right, up, forward } = makeView(camera);
  // Key light from just behind the viewer's left shoulder: brightness mostly
  // tracks how squarely a surface faces you, which reads best as ASCII, and
  // the small above-left offset keeps some modelling in cups and folds.
  const [lr, lu, lf] = opts.light ?? [-0.25, 0.3, -0.92];
  const L = normalize([
    lr * right[0] + lu * up[0] + lf * forward[0],
    lr * right[1] + lu * up[1] + lf * forward[1],
    lr * right[2] + lu * up[2] + lf * forward[2],
  ]);
  const sx = projScale(grid, camera.fov);
  const sy = sx * grid.cellAspect;
  const hw = W / 2, hh = H / 2;
  const [ex, ey, ez] = eye;
  const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = m;
  const { pos, nrm } = cloud;

  for (let i = 0, k = 0; i < cloud.n; i++, k += 3) {
    const dx = pos[k] - ex, dy = pos[k + 1] - ey, dz = pos[k + 2] - ez;
    const zv = m6 * dx + m7 * dy + m8 * dz;
    if (zv < NEAR) continue;
    const iz = 1 / zv;
    const col = Math.floor(hw + (m0 * dx + m1 * dy + m2 * dz) * iz * sx);
    if (col < 0 || col >= W) continue;
    const row = Math.floor(hh - (m3 * dx + m4 * dy + m5 * dz) * iz * sy);
    if (row < 0 || row >= H) continue;
    const c = row * W + col;
    if (iz <= invZ[c]) continue;

    const nx = nrm[k], ny = nrm[k + 1], nz = nrm[k + 2];
    let nl = nx * L[0] + ny * L[1] + nz * L[2];
    if (nx * dx + ny * dy + nz * dz > 0) nl = -nl; // back face: flip toward eye
    nl = (nl + wrap) / (1 + wrap);
    let l = ambient + diffuse * (nl > 0 ? nl : 0);
    if (l > 1) l = 1;

    invZ[c] = iz;
    lum[c] = l;
    pal[c] = cloud.pal[i];
    part[c] = cloud.part[i];
    obj[c] = cloud.obj[i];
    key[c] = cloud.pal[i] * SHADES + Math.min(SHADES - 1, Math.floor(l * SHADES));
  }
  if (opts.fillHoles !== false) fillHoles(grid);
  const edges = opts.edges ?? 0.55;
  if (edges > 0) inkEdges(grid, edges);
}

/** A neighbour this much nearer (in 1/z) than a cell marks an edge. */
const EDGE_DEPTH_RATIO = 1.06;

/**
 * Ink outlines: a cell next to a clearly nearer surface sits just behind
 * that surface's edge, so it is darkened. This draws the rims of
 * overlapping petals and leaves, which flat shading alone loses.
 * @param {Grid} grid @param {number} amount 0..1 fraction of brightness removed
 */
export function inkEdges(grid, amount) {
  const { W, H, invZ, lum, key, pal, fillSrc } = grid;
  fillSrc.fill(0);
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const i = r * W + c;
      const z = invZ[i];
      if (z === 0) continue;
      const limit = z * EDGE_DEPTH_RATIO;
      if ((c > 0 && invZ[i - 1] > limit) || (c < W - 1 && invZ[i + 1] > limit)
        || (r > 0 && invZ[i - W] > limit) || (r < H - 1 && invZ[i + W] > limit)) {
        fillSrc[i] = 1;
      }
    }
  }
  for (let i = 0; i < W * H; i++) {
    if (!fillSrc[i]) continue;
    const l = lum[i] * (1 - amount);
    lum[i] = l;
    key[i] = pal[i] * SHADES + Math.min(SHADES - 1, Math.floor(l * SHADES));
  }
}

/** A neighbour must be this much nearer (in 1/z) to count as "in front". */
const HOLE_DEPTH_RATIO = 1.04;

/**
 * Point sampling leaves pinholes where a near surface's samples straddle a
 * cell; the cell then shows a farther surface (or nothing). A cell whose two
 * opposite neighbours (left/right or up/down) are both drawn and both
 * clearly nearer takes the nearer neighbour's values.
 * @param {Grid} grid
 */
export function fillHoles(grid) {
  const { W, H, invZ, fillSrc } = grid;
  fillSrc.fill(-1);
  for (let r = 1; r < H - 1; r++) {
    for (let c = 1; c < W - 1; c++) {
      const i = r * W + c;
      const limit = invZ[i] * HOLE_DEPTH_RATIO;
      let best = -1;
      for (const [a, b] of [[i - 1, i + 1], [i - W, i + W]]) {
        const za = invZ[a], zb = invZ[b];
        if (za > limit && zb > limit) {
          const n = za >= zb ? a : b;
          if (best < 0 || invZ[n] > invZ[best]) best = n;
        }
      }
      fillSrc[i] = best;
    }
  }
  for (let i = 0; i < W * H; i++) {
    const s = fillSrc[i];
    if (s < 0) continue;
    grid.invZ[i] = invZ[s];
    grid.lum[i] = grid.lum[s];
    grid.pal[i] = grid.pal[s];
    grid.part[i] = grid.part[s];
    grid.obj[i] = grid.obj[s];
    grid.key[i] = grid.key[s];
  }
}

/** Ramp character for a brightness in 0..1. */
export function rampChar(l, ramp) {
  return ramp[Math.min(ramp.length - 1, Math.floor(l * ramp.length))];
}

/** Character for cell `i`, or a space if it is empty. */
export function charAt(grid, i, ramp) {
  return grid.invZ[i] === 0 ? ' ' : rampChar(grid.lum[i], ramp);
}

/** What is drawn at (col, row), or null for empty / out of range. */
export function hitTest(grid, col, row) {
  col = Math.floor(col);
  row = Math.floor(row);
  if (col < 0 || row < 0 || col >= grid.W || row >= grid.H) return null;
  const c = row * grid.W + col;
  if (grid.invZ[c] === 0) return null;
  return { obj: grid.obj[c], part: grid.part[c], pal: grid.pal[c] };
}

/** '#rrggbb' → [r, g, b] (0–255). */
export function hexToRgb(hex) {
  const v = Number.parseInt(hex.replace('#', ''), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/**
 * CSS colour for every colour key. Darker shades fade the base colour toward
 * black but never fully, so dim characters stay readable on a dark page.
 * @param {Array<number[] | null>} palette rgb per palette index
 * @returns {string[]}
 */
export function buildPaletteCss(palette) {
  const out = new Array(palette.length * SHADES).fill('#000');
  palette.forEach((rgb, p) => {
    if (!rgb) return;
    for (let s = 0; s < SHADES; s++) {
      const f = 0.25 + 0.75 * (s / (SHADES - 1));
      out[p * SHADES + s] = `rgb(${Math.round(rgb[0] * f)},${Math.round(rgb[1] * f)},${Math.round(rgb[2] * f)})`;
    }
  });
  return out;
}
