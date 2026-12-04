// Reduces each ss×ss block of samples to one character cell, choosing a
// shape character where only part of the block belongs to the front surface
// (a silhouette, or a petal rim in front of another petal). No DOM.
import { SHADES } from './raster.js';

/**
 * Shape characters indexed by the 2×2 front mask.
 * Bits: 1 = top-left, 2 = top-right, 4 = bottom-left, 8 = bottom-right.
 * The full mask (15) uses the brightness ramp instead (0 here).
 */
export const MASK_GLYPHS = Object.freeze([
  0, //  0: empty (never resolved: an empty block is an empty cell)
  '`', //  1: TL
  "'", //  2: TR
  '"', //  3: TL TR      top half
  ',', //  4: BL
  '|', //  5: TL BL      left half
  '/', //  6: TR BL      rising diagonal
  '/', //  7: TL TR BL   missing BR: edge runs bottom-left → top-right
  '.', //  8: BR
  '\\', //  9: TL BR     falling diagonal
  '|', // 10: TR BR      right half
  '\\', // 11: TL TR BR  missing BL
  '_', // 12: BL BR      bottom half
  '\\', // 13: TL BL BR  missing TR
  '/', // 14: TR BL BR   missing TL
  0, // 15: full: brightness ramp
].map((g) => (g ? g.charCodeAt(0) : 0)));

/** Samples within this depth ratio of the nearest one belong to the front surface. */
const FRONT_DEPTH_RATIO = 1.06;

/**
 * @param {import('./raster.js').Grid} grid
 * @param {{ glyphs?: boolean, edgeInk?: number }} [opts]
 */
export function resolveCells(grid, opts = {}) {
  const glyphs = opts.glyphs !== false;
  const edgeInk = opts.edgeInk ?? 0.2;
  const { W, H, ss, sub } = grid;
  const SW = sub.W;
  const sInvZ = sub.invZ, sLum = sub.lum;
  const useMask = glyphs && ss === 2;

  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const cell = r * W + c;
      const base = r * ss * SW + c * ss;
      // Nearest sample in the block.
      let near = 0, nearIdx = -1;
      for (let dy = 0; dy < ss; dy++) {
        for (let dx = 0; dx < ss; dx++) {
          const s = base + dy * SW + dx;
          if (sInvZ[s] > near) { near = sInvZ[s]; nearIdx = s; }
        }
      }
      if (nearIdx < 0) {
        grid.invZ[cell] = 0;
        continue;
      }
      // Front surface: samples within FRONT_DEPTH_RATIO of the nearest.
      const limit = near / FRONT_DEPTH_RATIO;
      let mask = 0, bit = 0, sum = 0, count = 0;
      for (let dy = 0; dy < ss; dy++) {
        for (let dx = 0; dx < ss; dx++, bit++) {
          const s = base + dy * SW + dx;
          if (sInvZ[s] >= limit) {
            mask |= 1 << bit;
            sum += sLum[s];
            count++;
          }
        }
      }
      let l = sum / count;
      let glyph = 0;
      if (useMask && mask !== 15) {
        glyph = MASK_GLYPHS[mask];
        l *= 1 - edgeInk;
      }
      grid.invZ[cell] = near;
      grid.lum[cell] = l;
      grid.pal[cell] = sub.pal[nearIdx];
      grid.part[cell] = sub.part[nearIdx];
      grid.obj[cell] = sub.obj[nearIdx];
      grid.glyph[cell] = glyph;
      grid.key[cell] = sub.pal[nearIdx] * SHADES + Math.min(SHADES - 1, Math.floor(l * SHADES));
    }
  }
}
