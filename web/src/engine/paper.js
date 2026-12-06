// The two papers a bouquet can be drawn on: night (dark, the default) and
// cream. On night, colours are drawn as they are and shadows fade into the
// dark. On cream, each colour becomes an ink: deepened until it reads on the
// paper, with whites drawn as a soft warm-grey pencil, and shadows fade into
// the paper instead. DOM-free.
// Contract: docs/architecture/cream-paper-theme.md.

/** @typedef {'night' | 'cream'} Paper */

export const PAPERS = Object.freeze({
  night: Object.freeze({ background: '#14110f', ink: '#e9e1d8' }),
  cream: Object.freeze({ background: '#f2ead9', ink: '#3b3a2c' }),
});

/** @param {{ paper?: string }} bouquet @returns {Paper} */
export const paperOf = (bouquet) => (bouquet?.paper === 'cream' ? 'cream' : 'night');

const CREAM = [242, 234, 217];
/** What whites become on cream: a soft pencil grey, a little warm. */
const PENCIL = [136, 126, 112];
/** Every ink reads at least this well on cream (the reference card's mustard is about 2:1). */
const MIN_CONTRAST = 2.2;
/** Colours this light and this grey count as white. */
const WHITE_L = 0.85;
const WHITE_S = 0.25;
const SATURATE = 1.1;

/** WCAG relative luminance. */
function luminance(rgb) {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const PAPER_LUM = luminance(CREAM);
const contrastOnCream = (rgb) => (PAPER_LUM + 0.05) / (luminance(rgb) + 0.05);

function toHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

function fromHsl([h, s, l]) {
  const f = (n) => {
    const k = (n + h * 12) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255));
}

/**
 * The ink a colour becomes on cream paper: whites become pencil grey; every
 * other colour keeps its hue, gains a little saturation and is deepened until
 * it reads on the paper.
 * @param {number[]} rgb
 * @returns {number[]}
 */
export function inkOf(rgb) {
  const [h, s, l] = toHsl(rgb);
  if (l > WHITE_L && s < WHITE_S) return PENCIL.slice();
  const sat = s < 0.08 ? s : Math.min(1, s * SATURATE);
  let light = l;
  let ink = fromHsl([h, sat, light]);
  while (contrastOnCream(ink) < MIN_CONTRAST && light > 0.05) {
    light -= 0.01;
    ink = fromHsl([h, sat, light]);
  }
  return ink;
}

/** Mixes from the paper toward `rgb` by k (0 = paper, 1 = rgb). */
export const fromPaper = (rgb, k) => rgb.map((c, i) => Math.round(CREAM[i] + (c - CREAM[i]) * k));
