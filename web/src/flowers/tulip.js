// Tulip: six tall, deeply cupped petals in two whorls of three that close
// into a cup with slightly pointed tips, on a straight stem with two long
// strap leaves from the base. Petals, openness and the stem's bends are
// seeded by obj; tulip stems bend and lean more than most.
import { DEG } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { composeXf, pivotXf, sphere, surface, transformRange, tube } from '../engine/sample.js';
import { PART, midrib, naturalStem, placement, ringSteps, sheet, steps } from './parts.js';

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
 * @param {{ detail?: number, obj?: number, stem?: { wobble?: number, nod?: number } }} [o]
 *   stem.nod is in degrees
 */
export function buildTulip(cloud, { detail = 1, obj = 0, stem: stemOpts = {} } = {}) {
  const rng = createRng(`tulip:${obj}`);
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

  // Two strap leaves from near the base; t runs from the head (0) to the base (1).
  const leaves = [
    { yaw: 30, tilt: 16, t: 0.917, length: 1.5, twist: 0.45 },
    { yaw: 205, tilt: 22, t: 0.783, length: 1.25, twist: -0.4 },
  ];
  const stem = naturalStem({
    top: 0, bottom: -3, radius: 0.044, rng,
    wobble: stemOpts.wobble ?? 0.2, nod: (stemOpts.nod ?? 18) * DEG, nodes: leaves.map((l) => l.t),
  });
  transformRange(cloud, 0, headEnd, stem.headXf);
  tube(cloud, stem.curve, stem.radius, steps(3, detail), ringSteps(0.044, detail), stemTag);

  const leafTag = { pal: PAL.leaf, part: PART.leaf, obj };
  const veinTag = { pal: PAL.vein, part: PART.leaf, obj };
  for (const l of leaves) {
    const length = l.length * (1 + rng.jitter(0.08));
    const fn = sheet({
      length, width: 0.34, widestAt: 0.25, fullness: 0.8,
      fold: 0.35, curl: 0.32 + rng.jitter(0.08), twist: l.twist,
    });
    const at = stem.curve(l.t);
    const xf = composeXf(pivotXf(stem.frame(l.t), at), placement({
      yaw: (l.yaw + rng.jitter(10)) * DEG, tilt: (l.tilt + rng.jitter(5)) * DEG, r0: 0.03, at,
    }));
    surface(cloud, fn, steps(length, detail), steps(0.34, detail), leafTag, xf);
    midrib(cloud, fn, length, detail, veinTag, xf, { from: 0.05, to: 0.85 });
  }
}
