// Tulip: six tall, deeply cupped petals in two whorls of three that close
// into a cup with slightly pointed tips, on a straight stem with two long
// strap leaves from the base. Petals, openness and the stem's bends are
// seeded by obj; tulip stems bend and lean more than most.
import { DEG } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { composeXf, pivotXf, sphere, surface, transformRange, tube } from '../engine/sample.js';
import { PART, midrib, naturalStem, placement, ringSteps, sheet, stemWobble, steps } from './parts.js';

/** Palette indices used by this recipe. */
export const PAL = Object.freeze({ petal: 1, stem: 4, leaf: 5, petalInner: 6, vein: 8 });

/** @param {number[]} petalRgb */
export function tulipPalette(petalRgb) {
  const p = [];
  p[PAL.petal] = petalRgb;
  p[PAL.petalInner] = petalRgb.map((c) => Math.round(c * 0.78));
  p[PAL.stem] = [86, 135, 70];
  p[PAL.leaf] = [104, 150, 96];
  p[PAL.vein] = [80, 122, 74];
  return p;
}

/**
 * @param {import('../engine/sample.js').Cloud} cloud
 * @param {import('./parts.js').RecipeOptions} [o]
 */
export function buildTulip(cloud, {
  detail = 1, obj = 0, variant = obj, stem: stemOpts = {}, length = 3, bindAt, wobbleScale = 1,
} = {}) {
  const rng = createRng(`tulip:${variant}`);
  const bendUntil = bindAt ? Math.min(1, bindAt / length) : 1;
  const open = 1 + rng.jitter(0.1);

  for (let whorl = 0; whorl < 2; whorl++) {
    const inner = whorl === 1;
    for (let k = 0; k < 3; k++) {
      const length = (inner ? 0.8 : 0.86) * (1 + rng.jitter(0.05));
      const width = 0.62 * (1 + rng.jitter(0.04));
      // fullness > 0.7 narrows the outline toward the tip: a soft point.
      const fn = sheet({ length, width, widestAt: 0.52, fullness: 0.85, cup: 0.75, curl: -0.18 });
      const xf = placement({
        yaw: (k * 120 + (inner ? 60 : 0) + rng.jitter(5)) * DEG,
        tilt: ((inner ? 10 : 15) * open + rng.jitter(3)) * DEG,
        r0: inner ? 0.02 : 0.05,
      });
      surface(cloud, fn, steps(length, detail), steps(width, detail),
        { pal: inner ? PAL.petalInner : PAL.petal, part: PART.petal, obj }, xf);
    }
  }
  const stemTag = { pal: PAL.stem, part: PART.stem, obj };
  sphere(cloud, [0, 0.0, 0], 0.06, steps(0.1, detail), stemTag);
  const headEnd = cloud.n;

  // Two strap leaves from near the base, `at` world units below the head.
  // Below a bouquet's binding they are stripped, as florists do.
  const leaves = [
    { yaw: 30, tilt: 16, at: 2.75, length: 1.5, twist: 0.45 },
    { yaw: 205, tilt: 22, at: 2.35, length: 1.25, twist: -0.4 },
  ].map((l) => ({ ...l, t: l.at / length, stripped: bindAt !== undefined && l.at > bindAt - 0.05 }));
  const stem = naturalStem({
    top: 0, bottom: -length, radius: 0.044, rng, bendUntil,
    nodes: leaves.filter((l) => !l.stripped).map((l) => l.t),
    wobble: stemWobble(stemOpts.wobble ?? 0.2, length * bendUntil, wobbleScale),
    nod: (stemOpts.nod ?? 18) * DEG,
  });
  transformRange(cloud, 0, headEnd, stem.headXf);
  tube(cloud, stem.curve, stem.radius, steps(length, detail), ringSteps(0.044, detail), stemTag);

  const leafTag = { pal: PAL.leaf, part: PART.leaf, obj };
  const veinTag = { pal: PAL.vein, part: PART.leaf, obj };
  for (const l of leaves) {
    // Draw every jitter even for a stripped leaf, so the stream stays aligned.
    const leafLength = l.length * (1 + rng.jitter(0.08));
    const curl = 0.32 + rng.jitter(0.08);
    const yaw = (l.yaw + rng.jitter(10)) * DEG, tilt = (l.tilt + rng.jitter(5)) * DEG;
    if (l.stripped) continue;
    const fn = sheet({
      length: leafLength, width: 0.34, widestAt: 0.25, fullness: 0.8, fold: 0.35, curl, twist: l.twist,
    });
    const at = stem.curve(l.t);
    const xf = composeXf(pivotXf(stem.frame(l.t), at), placement({ yaw, tilt, r0: 0.03, at }));
    surface(cloud, fn, steps(leafLength, detail), steps(0.34, detail), leafTag, xf);
    midrib(cloud, fn, leafLength, detail, veinTag, xf, { from: 0.05, to: 0.85 });
  }
}
