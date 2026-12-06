// Draws a bouquet's picture (the one shared with its link): the bouquet in
// its coloured characters on the page's dark ground, "A bouquet from Sam"
// above and "pyrrose" below. Browser only; the layout decisions are in
// picture.js. Contract: docs/architecture/bouquet-sharing.md.
import { buildBouquet } from '../bouquet/build.js';
import { cardTitle } from '../bouquet/words.js';
import { DETAIL_LEVELS, POINT_BUDGET } from '../engine/detail.js';
import { createCamera, frameDistance } from '../engine/math.js';
import { buildPaletteCss, charAt, createGrid, hexToRgb, RAMPS, render } from '../engine/raster.js';
import { FONT_FAMILY } from '../ui/asciiCanvas.js';
import { PAPERS, paperOf } from '../engine/paper.js';
import { fitTitleSize, framingFactor, inkBox, pictureLayout, placeBouquet } from './picture.js';

/** The recipient page's opening angle. */
const YAW = 0.6;
const PITCH = 0.42;
/** Dense enough to read as the page does up close (the approved sample). */
const DETAIL = 2;
/** The sample's starting zoom, before framing to the outline. */
const START_ZOOM = 0.85;
/** At most this many re-renders to bring the outline to its size. */
const FRAMING_STEPS = 4;
/** The title and the small "pyrrose" under the bouquet, per paper. */
const TEXT = {
  night: { title: '#f0e4ce', footer: '#7d7266' },
  cream: { title: '#3b3a2c', footer: '#8a7f6a' },
};

/**
 * The scene at detail 2, or the highest level below it that stays under the
 * point budget (points grow with the square of the detail).
 */
function sceneFor(bouquet, catalogs) {
  const base = buildBouquet(bouquet, catalogs, { detail: 1 });
  const levels = DETAIL_LEVELS.filter((d) => d <= DETAIL).reverse();
  const level = levels.find((d) => base.cloud.n * d * d <= POINT_BUDGET) ?? levels[levels.length - 1];
  return level === 1 ? base : buildBouquet(bouquet, catalogs, { detail: level });
}

/** Draws the grid's cells with cell (0, 0) at (ox, oy), one fillText per same-colour run. */
function drawCells(ctx, grid, palette, { ox, oy }, cellW, cellH) {
  const { W, H, invZ, key } = grid;
  for (let r = 0; r < H; r++) {
    let c = 0;
    while (c < W) {
      if (invZ[r * W + c] === 0) { c++; continue; }
      const colour = palette[key[r * W + c]];
      const start = c;
      let run = '';
      while (c < W && invZ[r * W + c] !== 0 && palette[key[r * W + c]] === colour) {
        run += charAt(grid, r * W + c, RAMPS.classic);
        c++;
      }
      ctx.fillStyle = colour;
      ctx.fillText(run, ox + start * cellW, oy + r * cellH);
    }
  }
}

/** The x of the middle of the drawn pixels in the band, weighted by how far each is from the background. */
function pixelInkX(ctx, band, background) {
  const w = band.right - band.left, h = band.bottom - band.top;
  const { data } = ctx.getImageData(band.left, band.top, w, h);
  const [br, bg, bb] = hexToRgb(background);
  let sum = 0, weight = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const ink = Math.abs(data[i] - br) + Math.abs(data[i + 1] - bg) + Math.abs(data[i + 2] - bb);
      sum += ink * x;
      weight += ink;
    }
  }
  return band.left + (weight ? sum / weight : w / 2);
}

/**
 * @param {HTMLCanvasElement | OffscreenCanvas} canvas resized to width × height
 * @param {object} bouquet a valid bouquet
 * @param {{ flowers: object[], extras: object[] }} catalogs
 */
export function drawBouquetPicture(canvas, bouquet, catalogs, { width = 1080, height = 1080 } = {}) {
  const layout = pictureLayout(width, height);
  const { band } = layout;
  canvas.width = width;
  canvas.height = height;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', { willReadFrequently: true }));
  const paper = paperOf(bouquet);
  const { background } = PAPERS[paper];
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.textBaseline = 'top';

  const scene = sceneFor(bouquet, catalogs);
  const font = `${layout.cellSize}px ${FONT_FAMILY}`;
  ctx.font = font;
  const cellW = ctx.measureText('M').width;
  const cellH = layout.cellSize;
  const cols = Math.floor((band.right - band.left) / cellW);
  const rows = Math.floor((band.bottom - band.top) / cellH);
  const grid = createGrid(cols, rows, cellW / cellH);
  const camera = createCamera({ yaw: YAW, pitch: PITCH });
  camera.target = [...scene.focus.center];
  camera.distance = frameDistance(scene.focus, camera.fov, (cols * cellW) / (rows * cellH)) * START_ZOOM;

  // Render, measure the outline, zoom so it fills the band; repeat while
  // it is still off, since perspective makes one step fall short up close.
  render(scene.cloud, camera, grid);
  let box = inkBox(grid);
  for (let i = 0; box && i < FRAMING_STEPS; i++) {
    const k = framingFactor(box, cols, rows);
    if (Math.abs(k - 1) < 0.02) break;
    camera.distance *= k;
    render(scene.cloud, camera, grid);
    box = inkBox(grid);
  }

  if (box) {
    const placed = placeBouquet(box, cellW, cellH, band);
    const palette = buildPaletteCss(scene.palette, { paper });
    drawCells(ctx, grid, palette, placed, cellW, cellH);
    // Thin and dim characters carry less ink than cells count for, so move
    // the bouquet until the drawn pixels themselves sit on the middle,
    // still keeping the outline inside the band.
    const dx = (band.left + band.right) / 2 - pixelInkX(ctx, band, background);
    const left = placed.ox + box.c0 * cellW, right = placed.ox + (box.c1 + 1) * cellW;
    const shift = Math.min(band.right - right, Math.max(band.left - left, dx));
    if (Math.abs(shift) >= 1) {
      ctx.fillStyle = background;
      ctx.fillRect(band.left, band.top, band.right - band.left, band.bottom - band.top);
      drawCells(ctx, grid, palette, { ox: placed.ox + shift, oy: placed.oy }, cellW, cellH);
    }
  }

  const title = cardTitle(bouquet.note?.from);
  const titleFont = (s) => `600 ${s}px ${FONT_FAMILY}`;
  const size = fitTitleSize((t, s) => {
    ctx.font = titleFont(s);
    return ctx.measureText(t).width;
  }, title, band.right - band.left, layout.titleSize);
  ctx.textAlign = 'center';
  ctx.font = titleFont(size);
  ctx.fillStyle = TEXT[paper].title;
  ctx.fillText(title, width / 2, layout.titleY);
  ctx.font = `${layout.footerSize}px ${FONT_FAMILY}`;
  ctx.fillStyle = TEXT[paper].footer;
  ctx.fillText('pyrrose', width / 2, layout.footerY);
}

/**
 * The picture as a PNG.
 * @param {object} bouquet @param {{ flowers: object[], extras: object[] }} catalogs
 * @param {{ width?: number, height?: number }} [opts]
 * @returns {Promise<Blob>}
 */
export function bouquetPicture(bouquet, catalogs, opts = {}) {
  if (typeof document === 'undefined') {
    const canvas = new OffscreenCanvas(1, 1);
    drawBouquetPicture(canvas, bouquet, catalogs, opts);
    return canvas.convertToBlob({ type: 'image/png' });
  }
  const canvas = document.createElement('canvas');
  drawBouquetPicture(canvas, bouquet, catalogs, opts);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be made.'))), 'image/png');
  });
}
