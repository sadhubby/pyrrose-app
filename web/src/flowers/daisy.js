// Daisy (oxeye): about 21 narrow white ray petals spread almost flat around
// a small domed yellow disc, deeper yellow at its middle, with a green cup
// of bracts underneath. A thin, wiry stem carries a few narrow, toothed
// leaves. Petals, openness and the stem are seeded per flower.
import { DEG, lerp } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { composeXf, pivotXf, surface, transformRange, tube } from '../engine/sample.js';
import { PART, midrib, naturalStem, placement, ringSteps, sheet, stemWobble, steps } from './parts.js';

/** Palette indices used by this recipe. */
export const PAL = Object.freeze({ petal: 1, center: 2, sepal: 3, stem: 4, leaf: 5, centerDeep: 6, vein: 7 });

const PETALS = 21;
const DISC = 0.085;
const STEM_TOP = -0.03;
const RADIUS = 0.02;

/** @param {number[]} petalRgb */
export function daisyPalette(petalRgb) {
  const p = [];
  p[PAL.petal] = petalRgb;
  p[PAL.center] = [238, 190, 52];
  p[PAL.centerDeep] = [206, 148, 30];
  p[PAL.sepal] = [90, 128, 68];
  p[PAL.stem] = [96, 138, 76];
  p[PAL.leaf] = [84, 132, 70];
  p[PAL.vein] = [68, 108, 58];
  return p;
}

/** @param {import('../engine/sample.js').Cloud} cloud @param {import('./parts.js').RecipeOptions} [o] */
export function buildDaisy(cloud, {
  detail = 1, obj = 0, variant = obj, stem: stemOpts = {}, length = 3, bindAt, wobbleScale = 1,
} = {}) {
  const rng = createRng(`daisy:${variant}`);
  const open = 1 + rng.jitter(0.1);

  // Ray petals: one ring, alternate petals a touch higher so they overlap.
  for (let i = 0; i < PETALS; i++) {
    const len = 0.29 * (1 + rng.jitter(0.08));
    const width = 0.062 * (1 + rng.jitter(0.1));
    const fn = sheet({ length: len, width, widestAt: 0.6, fullness: 0.5, cup: 0.25, curl: -0.04 + rng.jitter(0.06) });
    const xf = placement({
      yaw: (i * 360) / PETALS * DEG + rng.jitter(4 * DEG),
      tilt: Math.min(88, (74 + (i % 2) * 5) * open + rng.jitter(4)) * DEG,
      r0: DISC * 0.85,
      at: [0, (i % 2) * 0.004, 0],
    });
    surface(cloud, fn, steps(len, detail), steps(width, detail), { pal: PAL.petal, part: PART.petal, obj }, xf);
  }

  // The disc: a low dome, deeper yellow in the middle.
  const dome = (from, to) => (u, v) => {
    const r = lerp(from, to, u) * DISC, a = v * Math.PI * 2;
    return [r * Math.sin(a), 0.012 + 0.04 * (1 - (r / DISC) ** 2), r * Math.cos(a)];
  };
  surface(cloud, dome(0, 0.5), steps(DISC * 0.5, detail), steps(Math.PI * DISC, detail), { pal: PAL.centerDeep, part: PART.center, obj });
  surface(cloud, dome(0.5, 1), steps(DISC * 0.5, detail), steps(2 * Math.PI * DISC, detail), { pal: PAL.center, part: PART.center, obj });

  // Green cup of bracts under the head.
  surface(cloud, (u, v) => {
    const a = v * Math.PI * 2, r = lerp(DISC, RADIUS, u);
    return [r * Math.sin(a), -0.04 * u ** 0.7, r * Math.cos(a)];
  }, steps(0.06, detail), steps(2 * Math.PI * DISC, detail), { pal: PAL.sepal, part: PART.sepal, obj });
  const headEnd = cloud.n;

  const stemLen = length + STEM_TOP;
  const bendUntil = bindAt ? Math.min(1, (bindAt + STEM_TOP) / stemLen) : 1;
  const leaves = rng.int(2, 3);
  const leafAt = Array.from({ length: leaves }, (_, i) =>
    (lerp(0.45, 0.8, leaves === 1 ? 0.5 : i / (leaves - 1)) + rng.jitter(0.04)) * bendUntil);
  const stem = naturalStem({
    top: STEM_TOP, bottom: -length, radius: RADIUS, rng, bendUntil, nodes: leafAt,
    wobble: stemWobble(stemOpts.wobble ?? 0.13, stemLen * bendUntil, wobbleScale),
    nod: (stemOpts.nod ?? 10) * DEG,
  });
  transformRange(cloud, 0, headEnd, stem.headXf);
  const stemTag = { pal: PAL.stem, part: PART.stem, obj };
  tube(cloud, stem.curve, stem.radius, steps(stemLen, detail), ringSteps(RADIUS, detail), stemTag);

  // Narrow, toothed leaves, wider toward the tip (oblanceolate).
  const leafTag = { pal: PAL.leaf, part: PART.leaf, obj };
  const veinTag = { pal: PAL.vein, part: PART.leaf, obj };
  leafAt.forEach((t, i) => {
    const len = 0.36 * (1 + rng.jitter(0.1));
    const fn = sheet({ length: len, width: 0.075, widestAt: 0.7, fullness: 0.7, serration: 0.35, teeth: 6, fold: 0.2, curl: 0.15 });
    const at = stem.curve(t);
    const xf = composeXf(pivotXf(stem.frame(t), at), placement({
      yaw: (i * 160 + rng.range(0, 60)) * DEG, tilt: (38 + rng.jitter(10)) * DEG, at,
    }));
    surface(cloud, fn, steps(len, detail), steps(0.075, detail), leafTag, xf);
    midrib(cloud, fn, len, detail, veinTag, xf);
  });
}
