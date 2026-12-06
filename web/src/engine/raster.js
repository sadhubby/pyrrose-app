// Rasterises a point cloud into a character grid. Points land in a
// supersampled sub-grid (ss × ss samples per character cell) with a z-buffer
// and id-buffer; post passes fill pinholes and darken cavities; then
// `resolveCells` (glyph.js) turns each block of samples into one character
// cell. Characters and colours are derived from the grid at draw/export time.
// No DOM.
import { fromPaper, inkOf } from './paper.js';
import { makeView, NEAR, normalize } from './math.js';
import { resolveCells } from './glyph.js';
import { DIM, HIGHLIGHT, LABEL_STYLE } from './labels.js';

/** Character ramps, darkest → brightest. */
export const RAMPS = Object.freeze({
  classic: '.,-~:;=!*#$@',
  soft: '.:-=+*#%@',
});

/** Shade levels per palette colour; colour key = pal · SHADES + shade. */
export const SHADES = 16;

/**
 * @typedef {object} Grid
 * @property {number} W columns
 * @property {number} H rows
 * @property {number} cellAspect character width ÷ height
 * @property {number} ss samples per cell along each axis
 * Cell level (what is drawn; see glyph.js):
 * @property {Float32Array} invZ 1/depth of the nearest sample; 0 = empty cell
 * @property {Float32Array} lum  0..1 brightness of the cell's front surface
 * @property {Uint8Array} pal    palette index of the nearest sample
 * @property {Uint8Array} part   its part id
 * @property {Uint16Array} obj   its object id
 * @property {Uint16Array} key   colour key (pal · SHADES + shade)
 * @property {Uint16Array} glyph char code of a shape character; 0 = use the ramp
 * Sample level (ss·W × ss·H):
 * @property {{ W: number, H: number, invZ: Float32Array, lum: Float32Array,
 *   pal: Uint8Array, part: Uint8Array, obj: Uint16Array, scratch: Int32Array }} sub
 */

/** @returns {Grid} */
export function createGrid(W, H, cellAspect = 0.5, { ss = 2 } = {}) {
  const n = W * H;
  const SW = W * ss, SH = H * ss, sn = SW * SH;
  return {
    W, H, cellAspect, ss,
    invZ: new Float32Array(n),
    lum: new Float32Array(n),
    pal: new Uint8Array(n),
    part: new Uint8Array(n),
    obj: new Uint16Array(n),
    key: new Uint16Array(n),
    glyph: new Uint16Array(n),
    sub: {
      W: SW, H: SH,
      invZ: new Float32Array(sn),
      lum: new Float32Array(sn),
      pal: new Uint8Array(sn),
      part: new Uint8Array(sn),
      obj: new Uint16Array(sn),
      scratch: new Int32Array(sn),
    },
  };
}

/**
 * @typedef {object} RenderOptions
 * @property {number} [ambient]   floor brightness (0.2)
 * @property {number} [diffuse]   key-light strength (0.8)
 * @property {number} [wrap]      light wraps this far past the terminator (0.35)
 * @property {number[]} [light]   direction toward the light, camera space [right, up, forward]
 * @property {number} [rim]       silhouette rim-light strength (0.22; 0 = off)
 * @property {number} [cavity]    darkening of samples surrounded by nearer ones (0.45; 0 = off)
 * @property {boolean} [fillHoles] close sampling pinholes (true)
 * @property {boolean} [glyphs]   shape characters on partial cells (true)
 * @property {number} [edgeInk]   darkening of shape characters (0.2)
 * @property {number} [edges]     legacy whole-cell ink edges (0 = off)
 * @property {Reveal} [reveal]    draw objects only partly (the assembly); absent = whole
 */

/**
 * Per object id (arrays indexed by obj; vec holds 3 per id). mode 0: drawn
 * whole; 1: points with p·vec ≤ limit (vec a unit axis); 2: points within
 * limit of vec (a centre). limit Infinity draws all, -Infinity none.
 * @typedef {{ mode: Uint8Array, vec: Float32Array, limit: Float32Array }} Reveal
 */

/**
 * Renders `cloud` seen from `camera` into `grid` (overwriting it).
 *
 * Lighting is camera-relative (a key light behind the viewer's shoulder) so
 * the bouquet reads well from every orbit angle. Shading is two-sided: thin
 * sheets such as petals are lit on whichever face points at the eye. Light
 * "wraps" past the terminator so cups fade gradually, and a rim term lifts
 * silhouettes off the dark page.
 *
 * @param {import('./sample.js').Cloud} cloud
 * @param {import('./math.js').Camera} camera
 * @param {Grid} grid
 * @param {RenderOptions} [opts]
 */
export function render(cloud, camera, grid, opts = {}) {
  const ambient = opts.ambient ?? 0.2;
  const diffuse = opts.diffuse ?? 0.8;
  const wrap = opts.wrap ?? 0.35;
  const rim = opts.rim ?? 0.22;
  const sub = grid.sub;
  const { W, H, invZ, lum, pal, part, obj } = sub;
  invZ.fill(0);

  const { m, eye, right, up, forward } = makeView(camera);
  const [lr, lu, lf] = opts.light ?? [-0.25, 0.3, -0.92];
  const L = normalize([
    lr * right[0] + lu * up[0] + lf * forward[0],
    lr * right[1] + lu * up[1] + lf * forward[1],
    lr * right[2] + lu * up[2] + lf * forward[2],
  ]);
  // Same projection as projectToCell, at sample resolution (cell aspect is
  // unchanged because both axes are subdivided by ss).
  const sx = H / (2 * Math.tan(camera.fov / 2) * grid.cellAspect);
  const sy = sx * grid.cellAspect;
  const hw = W / 2, hh = H / 2;
  const [ex, ey, ez] = eye;
  const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = m;
  const { pos, nrm } = cloud;
  // Partial reveal (the assembly): per object id, mode 1 draws points with
  // p·axis ≤ limit, mode 2 points within limit of a centre; mode 0 draws all.
  const reveal = opts.reveal;
  const rMode = reveal?.mode, rVec = reveal?.vec, rLimit = reveal?.limit;
  const objOf = cloud.obj;

  for (let i = 0, k = 0; i < cloud.n; i++, k += 3) {
    if (reveal) {
      const o = objOf[i], md = rMode[o];
      if (md !== 0 && md !== undefined) {
        const lim = rLimit[o], v = o * 3;
        if (md === 1) {
          if (pos[k] * rVec[v] + pos[k + 1] * rVec[v + 1] + pos[k + 2] * rVec[v + 2] > lim) continue;
        } else {
          if (lim < 0) continue;
          const ax = pos[k] - rVec[v], ay = pos[k + 1] - rVec[v + 1], az = pos[k + 2] - rVec[v + 2];
          if (ax * ax + ay * ay + az * az > lim * lim) continue;
        }
      }
    }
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
    const nd = nx * dx + ny * dy + nz * dz;
    let nl = nx * L[0] + ny * L[1] + nz * L[2];
    if (nd > 0) nl = -nl; // back face: flip toward eye
    nl = (nl + wrap) / (1 + wrap);
    let l = ambient + diffuse * (nl > 0 ? nl : 0);
    if (rim > 0) {
      const facing = Math.abs(nd) / Math.sqrt(dx * dx + dy * dy + dz * dz);
      const edge = 1 - facing;
      l += rim * edge * edge * edge;
    }
    if (l > 1) l = 1;

    invZ[c] = iz;
    lum[c] = l;
    pal[c] = cloud.pal[i];
    part[c] = cloud.part[i];
    obj[c] = cloud.obj[i];
  }

  if (opts.fillHoles !== false) fillHoles(sub);
  const cavityAmount = opts.cavity ?? 0.45;
  if (cavityAmount > 0) cavity(sub, cavityAmount);
  resolveCells(grid, { glyphs: opts.glyphs !== false, edgeInk: opts.edgeInk ?? 0.2 });
  const edges = opts.edges ?? 0;
  if (edges > 0) inkEdges(grid, edges);
}

/** Shade index (0..SHADES-1) for a brightness. */
export const shadeOf = (l) => Math.min(SHADES - 1, Math.floor(l * SHADES));

/** A neighbour must be this much nearer (in 1/z) to count as "in front". */
const HOLE_DEPTH_RATIO = 1.04;

/**
 * Point sampling leaves pinholes where a near surface's samples straddle a
 * sample cell; that cell then shows a farther surface (or nothing). A sample
 * whose two opposite neighbours (left/right or up/down) are both drawn and
 * both clearly nearer takes the nearer neighbour's values.
 * @param {Grid['sub']} s
 */
export function fillHoles(s) {
  const { W, H, invZ, scratch } = s;
  scratch.fill(-1);
  for (let r = 1; r < H - 1; r++) {
    for (let c = 1; c < W - 1; c++) {
      const i = r * W + c;
      const limit = invZ[i] * HOLE_DEPTH_RATIO;
      let best = -1;
      const la = invZ[i - 1], ra = invZ[i + 1];
      if (la > limit && ra > limit) best = la >= ra ? i - 1 : i + 1;
      const ua = invZ[i - W], da = invZ[i + W];
      if (ua > limit && da > limit) {
        const n = ua >= da ? i - W : i + W;
        if (best < 0 || invZ[n] > invZ[best]) best = n;
      }
      scratch[i] = best;
    }
  }
  for (let i = 0; i < W * H; i++) {
    const src = scratch[i];
    if (src < 0) continue;
    s.invZ[i] = invZ[src];
    s.lum[i] = s.lum[src];
    s.pal[i] = s.pal[src];
    s.part[i] = s.part[src];
    s.obj[i] = s.obj[src];
  }
}

/** How much nearer (in 1/z) a neighbour must be to "overhang" a sample. */
const CAVITY_DEPTH_RATIO = 1.05;
const CAVITY_RADIUS = 2; // 5×5 neighbourhood
const CAVITY_START = 0.35; // fraction of overhanging neighbours before darkening begins

/**
 * Screen-space ambient occlusion, cheap version: a sample whose neighbourhood
 * is mostly nearer than it sits in a cavity (inside a rose's bowl, between
 * flowers) and is darkened.
 * @param {Grid['sub']} s @param {number} amount 0..1
 */
export function cavity(s, amount) {
  const { W, H, invZ, lum } = s;
  const R = CAVITY_RADIUS;
  const total = (2 * R + 1) ** 2 - 1;
  for (let r = R; r < H - R; r++) {
    for (let c = R; c < W - R; c++) {
      const i = r * W + c;
      const z = invZ[i];
      if (z === 0) continue;
      const limit = z * CAVITY_DEPTH_RATIO;
      let over = 0;
      for (let dr = -R; dr <= R; dr++) {
        const row = i + dr * W;
        for (let dc = -R; dc <= R; dc++) if (invZ[row + dc] > limit) over++;
      }
      const f = over / total;
      if (f > CAVITY_START) lum[i] *= 1 - (amount * (f - CAVITY_START)) / (1 - CAVITY_START);
    }
  }
}

/** A neighbour this much nearer (in 1/z) than a cell marks an edge. */
const EDGE_DEPTH_RATIO = 1.06;

/**
 * Legacy whole-cell ink outlines (Phase A look, off by default now that
 * shape characters draw rims): a cell next to a clearly nearer cell is
 * darkened.
 * @param {Grid} grid @param {number} amount 0..1 fraction of brightness removed
 */
export function inkEdges(grid, amount) {
  const { W, H, invZ, lum, key, pal } = grid;
  const marks = new Uint8Array(W * H);
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const i = r * W + c;
      const z = invZ[i];
      if (z === 0) continue;
      const limit = z * EDGE_DEPTH_RATIO;
      if ((c > 0 && invZ[i - 1] > limit) || (c < W - 1 && invZ[i + 1] > limit)
        || (r > 0 && invZ[i - W] > limit) || (r < H - 1 && invZ[i + W] > limit)) {
        marks[i] = 1;
      }
    }
  }
  for (let i = 0; i < W * H; i++) {
    if (!marks[i]) continue;
    lum[i] *= 1 - amount;
    key[i] = pal[i] * SHADES + shadeOf(lum[i]);
  }
}

/** Ramp character for a brightness in 0..1. */
export function rampChar(l, ramp) {
  return ramp[Math.min(ramp.length - 1, Math.floor(l * ramp.length))];
}

/** Character for cell `i`: a shape character, a ramp character, or a space. */
export function charAt(grid, i, ramp) {
  if (grid.invZ[i] === 0) return ' ';
  const g = grid.glyph[i];
  return g ? String.fromCharCode(g) : rampChar(grid.lum[i], ramp);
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

/** Shadows drift toward this tint (per-channel multiplier) instead of grey. */
export const COOL_TINT = Object.freeze([0.82, 0.88, 1.08]);

/**
 * CSS colour for every colour key. Darker shades fade the base colour toward
 * black but never fully, so dim characters stay readable on a dark page, and
 * (with `cool`) drift toward a cool tint the way real shadows do. On cream
 * paper each colour becomes its ink (`inkOf`) and shadows fade toward the
 * paper instead.
 * @param {Array<number[] | null>} palette rgb per palette index
 * @param {{ cool?: boolean, paper?: import('./paper.js').Paper }} [o]
 * @returns {string[]}
 */
export function buildPaletteCss(palette, { cool = true, paper = 'night' } = {}) {
  const out = new Array(palette.length * SHADES).fill('#000');
  palette.forEach((rgb, p) => {
    if (!rgb) return;
    if (paper === 'cream') {
      const ink = inkOf(rgb);
      for (let s = 0; s < SHADES; s++) out[p * SHADES + s] = css(fromPaper(ink, CREAM_SHADE_MIN + (1 - CREAM_SHADE_MIN) * (s / (SHADES - 1))));
      return;
    }
    for (let s = 0; s < SHADES; s++) {
      const t = s / (SHADES - 1);
      const f = 0.25 + 0.75 * t;
      const shadow = cool ? (1 - t) ** 1.5 * 0.7 : 0;
      const ch = (i) => {
        const tint = 1 + (COOL_TINT[i] - 1) * shadow;
        return Math.min(255, Math.round(rgb[i] * f * tint));
      };
      out[p * SHADES + s] = `rgb(${ch(0)},${ch(1)},${ch(2)})`;
    }
  });
  return out;
}

/** On cream, the darkest shade is this far from the paper toward the ink. */
const CREAM_SHADE_MIN = 0.35;

/** The page background the dim colours fade toward. */
const BG = [20, 17, 15];
const fade = (rgb, k) => rgb.map((c, i) => Math.round(BG[i] + (c - BG[i]) * k));
const css = ([r, g, b]) => `rgb(${r},${g},${b})`;

/**
 * Warm greys, one per shade, for bouquet cells outside a highlight: the
 * bouquet keeps its shape but steps back.
 * @returns {string[]}
 */
export function buildDimCss(paper = 'night') {
  if (paper === 'cream') {
    const top = [176, 166, 150];
    return Array.from({ length: SHADES }, (_, s) => css(fromPaper(top, CREAM_SHADE_MIN + (1 - CREAM_SHADE_MIN) * (s / (SHADES - 1)))));
  }
  const top = [92, 84, 76];
  return Array.from({ length: SHADES }, (_, s) => css(fade(top, 0.25 + 0.75 * (s / (SHADES - 1)))));
}

/**
 * Colour for every label overlay style, with its DIM and HIGHLIGHT variants.
 * @returns {Record<number, string>}
 */
export function buildOverlayCss() {
  const base = {
    [LABEL_STYLE.line]: [150, 132, 112],
    [LABEL_STYLE.name]: [240, 228, 206],
    [LABEL_STYLE.meaning]: [201, 168, 104],
    [LABEL_STYLE.marker]: [255, 244, 220],
  };
  const out = {};
  for (const [k, rgb] of Object.entries(base)) {
    const style = Number(k);
    out[style] = css(rgb);
    out[style | DIM] = css(fade(rgb, 0.45));
    // A highlighted line is drawn as bright as a name.
    out[style | HIGHLIGHT] = css(style === LABEL_STYLE.line ? [232, 214, 180] : rgb);
    // The open group's label when its flowers are all hidden: plain, not dim,
    // since it is the one the reader picked.
    out[style | DIM | HIGHLIGHT] = css(rgb);
  }
  return out;
}

/**
 * CSS colour of bouquet cell i: its own, or a dim grey when a highlight is
 * on and the cell's object isn't in it.
 * @param {Set<number> | null} highlightObjs
 */
export function cellCss(grid, i, paletteCss, dimCss, highlightObjs) {
  if (highlightObjs && highlightObjs.size && !highlightObjs.has(grid.obj[i])) {
    return dimCss[grid.key[i] % SHADES];
  }
  return paletteCss[grid.key[i]];
}
