// Where things go in a bouquet's picture (the one shared with its link):
// the band the bouquet fills, how far to zoom so it fills it, where to put
// it so it looks centred, how big the title can be, and the file's name.
// DOM-free; drawing is in drawPicture.js. Contract: docs/architecture/bouquet-sharing.md.

/** The approved 1080 × 1080 sample; other sizes scale by height. */
const BASE = Object.freeze({
  size: 1080, top: 130, bottom: 1000, side: 40,
  titleY: 56, footerY: 1028, titleSize: 46, footerSize: 22, cellSize: 11,
});

/** The outline fills this share of the band's height (or width), no more. */
const FILL_HEIGHT = 0.9;
const FILL_WIDTH = 0.96;

/**
 * @typedef {{ top: number, bottom: number, left: number, right: number }} Band
 * @typedef {{ c0: number, c1: number, r0: number, r1: number, inkCol: number }} InkBox
 */

/**
 * @param {number} width @param {number} height pixels
 * @returns {{ width: number, height: number, band: Band, titleY: number, footerY: number, titleSize: number, footerSize: number, cellSize: number }}
 */
export function pictureLayout(width, height) {
  const k = height / BASE.size;
  const px = (v) => Math.round(v * k);
  const side = px(BASE.side);
  return {
    width,
    height,
    band: { top: px(BASE.top), bottom: px(BASE.bottom), left: side, right: width - side },
    titleY: px(BASE.titleY),
    footerY: px(BASE.footerY),
    titleSize: px(BASE.titleSize),
    footerSize: px(BASE.footerSize),
    cellSize: BASE.cellSize * k,
  };
}

/**
 * The drawn outline in cells, and the middle of the drawn cells (their ink).
 * @param {{ W: number, H: number, invZ: ArrayLike<number> }} grid
 * @returns {InkBox | null} null when nothing is drawn
 */
export function inkBox(grid) {
  const { W, H, invZ } = grid;
  let c0 = W, c1 = -1, r0 = H, r1 = -1, sum = 0, n = 0;
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      if (invZ[r * W + c] === 0) continue;
      if (c < c0) c0 = c;
      if (c > c1) c1 = c;
      if (r < r0) r0 = r;
      r1 = r;
      sum += c + 0.5;
      n++;
    }
  }
  return n ? { c0, c1, r0, r1, inkCol: sum / n } : null;
}

/**
 * What to multiply the camera distance by so the outline fills the grid as
 * the sample does: 90% of its height, or 96% of its width if that's tighter.
 * @param {{ c0: number, c1: number, r0: number, r1: number }} box
 */
export function framingFactor(box, cols, rows) {
  return Math.max((box.r1 - box.r0 + 1) / (FILL_HEIGHT * rows), (box.c1 - box.c0 + 1) / (FILL_WIDTH * cols));
}

/**
 * Pixel position of cell (0, 0). Across, the ink sits on the band's middle
 * (a thin sprig on one side mustn't pull the flowers off-centre), moved back
 * only as far as keeps the outline inside the band. Down, the outline is
 * centred, so the gaps above and below are even.
 * @param {InkBox} box @param {Band} band
 */
export function placeBouquet(box, cellW, cellH, band) {
  const midX = (band.left + band.right) / 2;
  const midY = (band.top + band.bottom) / 2;
  const left = box.c0 * cellW, right = (box.c1 + 1) * cellW;
  let ox = midX - box.inkCol * cellW;
  if (right - left > band.right - band.left) ox = midX - (left + right) / 2;
  else ox = Math.min(band.right - right, Math.max(band.left - left, ox));
  const oy = midY - (box.r0 + (box.r1 - box.r0 + 1) / 2) * cellH;
  return { ox, oy };
}

/**
 * The largest whole font size, from `start` down to `min`, at which the
 * title fits `maxWidth`.
 * @param {(text: string, size: number) => number} measure width in pixels
 */
export function fitTitleSize(measure, text, maxWidth, start = 46, min = 20) {
  let size = start;
  while (size > min && measure(text, size) > maxWidth) size--;
  return size;
}

/** "bouquet-from-sam.png", or "bouquet.png" when the name has no letters or digits. */
export function pictureFileName(from) {
  const slug = (from ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug ? `bouquet-from-${slug}.png` : 'bouquet.png';
}
