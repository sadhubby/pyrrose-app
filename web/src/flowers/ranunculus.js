// Ranunculus (Persian buttercup): a compact rosette of many thin, papery,
// round petals packed in tight spiral layers. The innermost petals are
// small cups closed over a green eye; each layer out is a little larger and
// opens a little flatter, so from above the bloom shows concentric rings and
// from the side a dense dome. A thin, hollow stem carries a few narrow,
// deeply divided leaves. Petals, openness and the stem are seeded per flower.
import { DEG, lerp } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { composeXf, pivotXf, sphere, surface, transformRange, tube } from '../engine/sample.js';
import { GOLDEN, PART, naturalStem, placement, ringSteps, sheet, stemWobble, steps } from './parts.js';

/** Palette indices used by this recipe. */
export const PAL = Object.freeze({
  petal: 1, center: 2, sepal: 3, stem: 4, leaf: 5, petalInner: 6, petalMid: 7,
});

const PETALS = 56;
const STEM_TOP = -0.04;
const RADIUS = 0.024;

/** @param {number[]} petalRgb */
export function ranunculusPalette(petalRgb) {
  const p = [];
  p[PAL.petal] = petalRgb;
  // Deeper toward the middle, so the layers read as rings.
  p[PAL.petalMid] = petalRgb.map((c) => Math.round(c * 0.86));
  p[PAL.petalInner] = petalRgb.map((c) => Math.round(c * 0.7));
  p[PAL.center] = [104, 132, 62];
  p[PAL.sepal] = [80, 120, 62];
  p[PAL.stem] = [88, 130, 66];
  p[PAL.leaf] = [76, 122, 60];
  return p;
}

/** @param {import('../engine/sample.js').Cloud} cloud @param {import('./parts.js').RecipeOptions} [o] */
export function buildRanunculus(cloud, {
  detail = 1, obj = 0, variant = obj, stem: stemOpts = {}, length = 3, bindAt, wobbleScale = 1,
} = {}) {
  const rng = createRng(`ranunculus:${variant}`);
  const open = 1 + rng.jitter(0.1);

  // The green eye, mostly hidden by the innermost cups.
  sphere(cloud, [0, 0.15, 0], 0.03, steps(0.05, detail), { pal: PAL.center, part: PART.center, obj });

  for (let i = 0; i < PETALS; i++) {
    const t = i / (PETALS - 1);
    const len = lerp(0.1, 0.24, t ** 0.8) * (1 + rng.jitter(0.06));
    const width = lerp(0.12, 0.25, t ** 0.8) * (1 + rng.jitter(0.06));
    const fn = sheet({
      length: len, width, widestAt: 0.6, fullness: 0.3,
      cup: lerp(1.2, 0.7, t), curl: lerp(-0.5, -0.45, t), curlPower: 2,
    });
    const xf = placement({
      yaw: i * GOLDEN + rng.jitter(5 * DEG),
      tilt: (lerp(10, 80, t ** 1.1) * open + rng.jitter(3)) * DEG,
      r0: lerp(0.02, 0.08, t),
      // Inner layers start higher, so the rosette domes.
      at: [0, lerp(0.12, 0, t), 0],
    });
    const pal = t < 0.3 ? PAL.petalInner : t < 0.65 ? PAL.petalMid : PAL.petal;
    surface(cloud, fn, steps(len, detail), steps(width, detail), { pal, part: PART.petal, obj }, xf);
  }

  // Five small sepals folded back under the bloom.
  const green = { pal: PAL.sepal, part: PART.sepal, obj };
  sphere(cloud, [0, -0.02, 0], 0.045, steps(0.08, detail), green);
  for (let i = 0; i < 5; i++) {
    const fn = sheet({ length: 0.1, width: 0.05, widestAt: 0.4, curl: 0.1 });
    surface(cloud, fn, steps(0.1, detail), steps(0.05, detail), green,
      placement({ yaw: (i * 72 + rng.jitter(10)) * DEG, tilt: (125 + rng.jitter(8)) * DEG, r0: 0.04, at: [0, -0.02, 0] }));
  }
  const headEnd = cloud.n;

  const stemLen = length + STEM_TOP;
  const bendUntil = bindAt ? Math.min(1, (bindAt + STEM_TOP) / stemLen) : 1;
  const leaves = rng.int(1, 2);
  const leafAt = Array.from({ length: leaves }, (_, i) =>
    (lerp(0.4, 0.68, leaves === 1 ? 0.5 : i / (leaves - 1)) + rng.jitter(0.05)) * bendUntil);
  const stem = naturalStem({
    top: STEM_TOP, bottom: -length, radius: RADIUS, rng, bendUntil, nodes: leafAt,
    wobble: stemWobble(stemOpts.wobble ?? 0.14, stemLen * bendUntil, wobbleScale),
    nod: (stemOpts.nod ?? 12) * DEG,
  });
  transformRange(cloud, 0, headEnd, stem.headXf);
  tube(cloud, stem.curve, stem.radius, steps(stemLen, detail), ringSteps(RADIUS, detail), { pal: PAL.stem, part: PART.stem, obj });

  // Each leaf is a fan of three narrow, toothed segments straight off the stem.
  const leafTag = { pal: PAL.leaf, part: PART.leaf, obj };
  leafAt.forEach((t, i) => {
    const at = stem.curve(t);
    const onStem = pivotXf(stem.frame(t), at);
    const yaw = (i * 170 + rng.range(0, 60)) * DEG;
    for (const off of [-34, 0, 34]) {
      const len = (off ? 0.2 : 0.26) * (1 + rng.jitter(0.1));
      const fn = sheet({ length: len, width: 0.05, widestAt: 0.55, fullness: 0.8, serration: 0.3, teeth: 4, fold: 0.15, curl: 0.12 });
      const xf = composeXf(onStem, placement({ yaw: yaw + off * DEG, tilt: (40 + Math.abs(off) * 0.4 + rng.jitter(6)) * DEG, at }));
      surface(cloud, fn, steps(len, detail), steps(0.05, detail), leafTag, xf);
    }
  });
}
