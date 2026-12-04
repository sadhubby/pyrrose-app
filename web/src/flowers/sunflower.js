// Sunflower: a broad brown disc ringed by two staggered rows of golden ray
// petals whose tips curl back, green pointed bracts behind, on a thick stem
// that nods the heavy head over, with large heart-shaped leaves. The disc's
// seeds follow the two crossing spiral families (21 and 34) of a real seed
// head, as a pattern of darker, raised seeds that shows when zoomed in.
import { DEG, lerp, normalize } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { add, scale } from '../engine/math.js';
import { composeXf, pivotXf, pushPoint, reserve, surface, transformRange, tube } from '../engine/sample.js';
import { PART, growDirection, midrib, naturalStem, placement, ringSteps, sheet, stemWobble, steps } from './parts.js';

/** Palette indices used by this recipe. */
export const PAL = Object.freeze({
  petal: 1, center: 2, sepal: 3, stem: 4, leaf: 5, petalDeep: 6, seed: 7, rim: 8, vein: 9,
});

const DISC = 0.21;
const RAYS = 18;
const STEM_TOP = -0.09;
const RADIUS = 0.05;

/** @param {number[]} petalRgb */
export function sunflowerPalette(petalRgb) {
  const p = [];
  p[PAL.petal] = petalRgb;
  p[PAL.petalDeep] = petalRgb.map((c) => Math.round(c * 0.84));
  // Mid browns rather than the near-black of a real disc: dark browns shade
  // to black on the dark backdrop and the disc vanishes.
  p[PAL.center] = [140, 92, 46];
  p[PAL.seed] = [96, 60, 30];
  p[PAL.rim] = [176, 138, 56]; // the ring of opening disc florets
  p[PAL.sepal] = [88, 122, 58];
  p[PAL.stem] = [104, 132, 70];
  p[PAL.leaf] = [86, 126, 60];
  p[PAL.vein] = [70, 104, 50];
  return p;
}

/** Height of the disc at radius r and angle a: a low dome with raised seeds. */
function discHeight(r, a) {
  const dome = 0.03 * (1 - (r / DISC) ** 2);
  return dome + (isSeed(r, a) ? 0.006 : 0);
}

/** Seeds sit where the 21- and 34-spiral families cross. */
function isSeed(r, a) {
  if (r < 0.008 || r > DISC * 0.86) return false;
  const lr = Math.log(r / DISC);
  return Math.cos(21 * (a - 2.4 * lr)) * Math.cos(34 * (a + 1.5 * lr)) > 0.3;
}

/** The disc, sampled ring by ring so the spacing stays even. */
function disc(cloud, detail, obj) {
  const rings = steps(DISC, detail);
  const eps = 1e-3;
  for (let k = 0; k <= rings; k++) {
    const r = (k / rings) * DISC;
    const around = Math.max(6, steps(2 * Math.PI * r, detail));
    reserve(cloud, around);
    for (let j = 0; j < around; j++) {
      const a = (j / around) * Math.PI * 2;
      const h = discHeight(r, a);
      // Normal from the slope of the height field (smooth dome part only).
      const dr = (0.03 * (1 - ((r + eps) / DISC) ** 2) - 0.03 * (1 - (r / DISC) ** 2)) / eps;
      const n = normalize([-dr * Math.sin(a), 1, -dr * Math.cos(a)]);
      const pal = r > DISC * 0.86 ? PAL.rim : isSeed(r, a) ? PAL.seed : PAL.center;
      pushPoint(cloud, [r * Math.sin(a), h, r * Math.cos(a)], n, { pal, part: PART.center, obj });
    }
  }
}

/** @param {import('../engine/sample.js').Cloud} cloud @param {import('./parts.js').RecipeOptions} [o] */
export function buildSunflower(cloud, {
  detail = 1, obj = 0, variant = obj, stem: stemOpts = {}, length = 3, bindAt, wobbleScale = 1,
} = {}) {
  const rng = createRng(`sunflower:${variant}`);
  const open = 1 + rng.jitter(0.1);

  disc(cloud, detail, obj);

  // Two rows of rays, the back row offset by half a petal and a little deeper.
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < RAYS; i++) {
      const len = (row ? 0.31 : 0.34) * (1 + rng.jitter(0.1));
      const width = 0.1 * (1 + rng.jitter(0.1));
      const fn = sheet({
        length: len, width, widestAt: 0.45, fullness: 0.65, cup: 0.3, curl: 0.06,
        reflex: 0.4 + rng.jitter(0.2), twist: rng.jitter(0.25),
      });
      const xf = placement({
        yaw: ((i + row * 0.5) * 360) / RAYS * DEG + rng.jitter(4 * DEG),
        tilt: Math.min(98, (row ? 90 : 82) * open + rng.jitter(4)) * DEG,
        r0: DISC * 0.95,
        at: [0, row ? -0.012 : 0.004, 0],
      });
      surface(cloud, fn, steps(len, detail), steps(width, detail),
        { pal: row ? PAL.petalDeep : PAL.petal, part: PART.petal, obj }, xf);
    }
  }

  // The back of the head: a green bowl and a ring of pointed bracts.
  const green = { pal: PAL.sepal, part: PART.sepal, obj };
  surface(cloud, (u, v) => {
    const a = v * Math.PI * 2, r = lerp(DISC, 0.06, u);
    return [r * Math.sin(a), -0.02 - 0.08 * u ** 0.7, r * Math.cos(a)];
  }, steps(0.18, detail), steps(2 * Math.PI * DISC, detail), green);
  for (let i = 0; i < 16; i++) {
    const fn = sheet({ length: 0.14, width: 0.05, widestAt: 0.35, fullness: 0.8, curl: 0.2 });
    surface(cloud, fn, steps(0.14, detail), steps(0.05, detail), green, placement({
      yaw: (i * 22.5 + rng.jitter(6)) * DEG, tilt: (104 + rng.jitter(8)) * DEG, r0: DISC * 0.88, at: [0, -0.03, 0],
    }));
  }
  const headEnd = cloud.n;

  const stemLen = length + STEM_TOP;
  const bendUntil = bindAt ? Math.min(1, (bindAt + STEM_TOP) / stemLen) : 1;
  const leaves = rng.int(2, 3);
  const leafAt = Array.from({ length: leaves }, (_, i) =>
    (lerp(0.3, 0.7, leaves === 1 ? 0.5 : i / (leaves - 1)) + rng.jitter(0.04)) * bendUntil);
  const stem = naturalStem({
    top: STEM_TOP, bottom: -length, radius: RADIUS, rng, bendUntil, nodes: leafAt,
    wobble: stemWobble(stemOpts.wobble ?? 0.05, stemLen * bendUntil, wobbleScale),
    nod: (stemOpts.nod ?? 20) * DEG,
  });
  transformRange(cloud, 0, headEnd, stem.headXf);
  const stemTag = { pal: PAL.stem, part: PART.stem, obj };
  tube(cloud, stem.curve, stem.radius, steps(stemLen, detail), ringSteps(RADIUS, detail), stemTag);

  // Large heart-shaped leaves on long petioles, drooping at the tip.
  const leafTag = { pal: PAL.leaf, part: PART.leaf, obj };
  const veinTag = { pal: PAL.vein, part: PART.leaf, obj };
  leafAt.forEach((t, i) => {
    const at = stem.curve(t);
    const onStem = pivotXf(stem.frame(t), at);
    const yaw = (i * 150 + rng.range(0, 50)) * DEG;
    const tilt = (55 + rng.jitter(10)) * DEG;
    const petiole = 0.18;
    const dir = growDirection(yaw, tilt);
    tube(cloud, (u) => add(at, scale(dir, petiole * u)), 0.014, steps(petiole, detail), ringSteps(0.014, detail), stemTag, onStem);
    const len = 0.55 * (1 + rng.jitter(0.1));
    const width = 0.42 * (1 + rng.jitter(0.08));
    const fn = sheet({
      length: len, width, widestAt: 0.3, fullness: 0.55, serration: 0.06, teeth: 12, fold: 0.1, curl: 0.35,
    });
    const xf = composeXf(onStem, placement({ yaw, tilt: tilt + 10 * DEG, at: add(at, scale(dir, petiole)) }));
    surface(cloud, fn, steps(len, detail), steps(width, detail), leafTag, xf);
    midrib(cloud, fn, len, detail, veinTag, xf);
  });
}
