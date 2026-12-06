// The two papers a bouquet can be drawn on: night (dark, the default) and
// cream. On night, colours are drawn as they are and shadows fade into the
// dark. On cream, each colour becomes an ink: mixed toward a deep shade of its
// own hue, warmed by the page's olive-brown ink, until it reads on the paper
// (whites become a warm-grey pencil); shadows fade into the paper instead.
// DOM-free.
// Contract: docs/architecture/cream-paper-theme.md.

/** @typedef {'night' | 'cream'} Paper */

export const PAPERS = Object.freeze({
  night: Object.freeze({ background: '#14110f', ink: '#e9e1d8' }),
  cream: Object.freeze({ background: '#f2ead9', ink: '#3b3a2c' }),
});

/** @param {{ paper?: string }} bouquet @returns {Paper} */
export const paperOf = (bouquet) => (bouquet?.paper === 'cream' ? 'cream' : 'night');

const CREAM = [242, 234, 217];
/** The page's own ink, a dark olive-brown: colours are mixed toward it. */
const INK = [59, 58, 44];
/** Every ink reads at least this well on cream. */
const MIN_CONTRAST = 3;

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
const mix = (a, b, k) => a.map((c, i) => Math.round(c + (b[i] - c) * k));

function hueSat([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0];
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s];
}
function fromHsl([h, s, l]) {
  const f = (n) => {
    const k = (n + h * 12) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255));
}
/** How deep, and how coloured, the shade each colour is mixed toward is. */
const DEEP_L = 0.3;
const DEEP_S = 0.6;

/**
 * The ink a colour becomes on cream paper: mixed, a step at a time, toward a
 * deep shade of its own hue warmed by the page's olive-brown ink, until it reads on the paper. Deep
 * colours stay as they are; pale pinks become a soft dusty rose, yellows a
 * mustard, and whites a warm grey pencil, like the reference card.
 * @param {number[]} rgb
 * @returns {number[]}
 */
export function inkOf(rgb) {
  const [h, sat] = hueSat(rgb);
  const deep = mix(INK, fromHsl([h, Math.min(sat, DEEP_S), DEEP_L]), 0.5);
  let ink = rgb.slice();
  for (let k = 0.02; contrastOnCream(ink) < MIN_CONTRAST && k <= 1; k += 0.02) ink = mix(rgb, deep, k);
  return ink;
}

/** Mixes from the paper toward `rgb` by k (0 = paper, 1 = rgb). */
export const fromPaper = (rgb, k) => rgb.map((c, i) => Math.round(CREAM[i] + (c - CREAM[i]) * k));
