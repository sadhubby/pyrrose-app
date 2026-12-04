// Lavender (English): a slim spike of whorls of small purple buds, packed
// tight near the tip and spaced out further down, on a long, wiry,
// grey-green stem. A few buds have opened into a paler floret. Pairs of
// narrow grey leaves sit low on the stem, so in a bouquet they are mostly
// stripped. The spike rises from the flower's origin, so in a bouquet it
// stands above the dome the way real lavender does. Whorls, buds and the
// stem are seeded per flower.
import { DEG, add, lerp, normalize, scale } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { composeXf, pivotXf, sphere, surface, transformRange, tube } from '../engine/sample.js';
import { PART, naturalStem, placement, ringSteps, sheet, stemWobble, steps } from './parts.js';

/** Palette indices used by this recipe. */
export const PAL = Object.freeze({ petal: 1, sepal: 3, stem: 4, leaf: 5, bud: 6, floret: 7 });

const SPIKE = 0.46; // from the lowest whorl (the origin) up to the tip
const WHORLS = 9;
const RADIUS = 0.014;

/** @param {number[]} petalRgb */
export function lavenderPalette(petalRgb) {
  const p = [];
  p[PAL.petal] = petalRgb;
  // Buds are deeper than the open florets, which are a lighter take on the colour.
  p[PAL.bud] = petalRgb.map((c) => Math.round(c * 0.86));
  p[PAL.floret] = petalRgb.map((c) => Math.round(c + (255 - c) * 0.35));
  p[PAL.sepal] = [108, 116, 120];
  p[PAL.stem] = [112, 138, 104];
  p[PAL.leaf] = [126, 148, 120];
  return p;
}

/** @param {import('../engine/sample.js').Cloud} cloud @param {import('./parts.js').RecipeOptions} [o] */
export function buildLavender(cloud, {
  detail = 1, obj = 0, variant = obj, stem: stemOpts = {}, length = 3, bindAt, wobbleScale = 1,
} = {}) {
  const rng = createRng(`lavender:${variant}`);
  const budTag = { pal: PAL.bud, part: PART.petal, obj };
  const calyxTag = { pal: PAL.petal, part: PART.petal, obj };
  const floretTag = { pal: PAL.floret, part: PART.petal, obj };

  // Whorls from the tip down; the gaps between them widen toward the base.
  for (let w = 0; w < WHORLS; w++) {
    const f = w / (WHORLS - 1);
    const y = SPIKE * (1 - f ** 1.5);
    const ring = lerp(0.022, 0.034, Math.min(1, f * 2)); // the tip tapers
    const buds = w === 0 ? 5 : rng.int(9, 11);
    for (let b = 0; b < buds; b++) {
      const yaw = (b / buds) * Math.PI * 2 + rng.jitter(0.25) + w * 0.6;
      const out = [Math.sin(yaw), 0, Math.cos(yaw)];
      const dir = normalize(add(scale(out, 0.55 + rng.jitter(0.15)), [0, 1, 0]));
      const base = add([0, y + rng.jitter(0.008), 0], scale(out, ring * 0.5));
      const len = 0.05 * (1 + rng.jitter(0.15));
      // An elongated bud: a tube that swells and closes at both ends.
      tube(cloud, (u) => add(base, scale(dir, len * u)), (u) => 0.012 * Math.sin(Math.PI * (0.08 + 0.84 * u)) ** 0.7,
        steps(len, detail * 2), ringSteps(0.012, detail * 2), b % 3 ? budTag : calyxTag);
      // About one in six has opened into a small floret.
      if (rng.next() < 0.17) sphere(cloud, add(base, scale(dir, len + 0.006)), 0.012, steps(0.03, detail * 1.5), floretTag);
    }
  }
  const headEnd = cloud.n;

  const top = SPIKE * 0.9; // the stem runs up inside the spike
  const stemLen = length + top;
  const bendUntil = bindAt ? Math.min(1, (bindAt + top) / stemLen) : 1;
  const leafAt = [0.62, 0.74, 0.86].map((t) => t + rng.jitter(0.03)).filter((t) => t < bendUntil - 0.02);
  const stem = naturalStem({
    top, bottom: -length, radius: RADIUS, rng, bendUntil, nodes: leafAt,
    wobble: stemWobble(stemOpts.wobble ?? 0.12, stemLen * bendUntil, wobbleScale),
    nod: (stemOpts.nod ?? 6) * DEG,
  });
  transformRange(cloud, 0, headEnd, stem.headXf);
  tube(cloud, stem.curve, stem.radius, steps(stemLen, detail), ringSteps(RADIUS, detail), { pal: PAL.stem, part: PART.stem, obj });

  // Opposite pairs of narrow, grey leaves.
  const leafTag = { pal: PAL.leaf, part: PART.leaf, obj };
  leafAt.forEach((t, i) => {
    const at = stem.curve(t);
    for (const side of [0, 180]) {
      const len = 0.24 * (1 + rng.jitter(0.12));
      const fn = sheet({ length: len, width: 0.03, widestAt: 0.5, fullness: 0.95, fold: 0.15, curl: 0.18 });
      const xf = composeXf(pivotXf(stem.frame(t), at), placement({ yaw: (side + i * 90 + rng.jitter(12)) * DEG, tilt: (30 + rng.jitter(8)) * DEG, at }));
      surface(cloud, fn, steps(len, detail), steps(0.03, detail), leafTag, xf);
    }
  });
}
