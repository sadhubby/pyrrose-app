// Tulip: six tall, deeply cupped petals in two whorls of three that close
// into a cup, on a straight stem with two long strap leaves from the base.
import { DEG } from '../engine/math.js';
import { sphere, surface, tube } from '../engine/sample.js';
import { PART, placement, ringSteps, sheet, stemCurve, steps } from './parts.js';

/** Palette indices used by this recipe. */
export const PAL = Object.freeze({ petal: 1, stem: 4, leaf: 5, petalInner: 6 });

/** @param {number[]} petalRgb */
export function tulipPalette(petalRgb) {
  const p = [];
  p[PAL.petal] = petalRgb;
  p[PAL.petalInner] = petalRgb.map((c) => Math.round(c * 0.78));
  p[PAL.stem] = [86, 135, 70];
  p[PAL.leaf] = [104, 150, 96];
  return p;
}

/** @param {import('../engine/sample.js').Cloud} cloud */
export function buildTulip(cloud, { detail = 1, obj = 0 } = {}) {
  for (let whorl = 0; whorl < 2; whorl++) {
    const inner = whorl === 1;
    const length = inner ? 0.8 : 0.86;
    const width = 0.62;
    const fn = sheet({ length, width, widestAt: 0.55, fullness: 0.6, cup: 0.75, curl: -0.18 });
    for (let k = 0; k < 3; k++) {
      const xf = placement({
        yaw: (k * 120 + (inner ? 60 : 0)) * DEG,
        tilt: (inner ? 10 : 15) * DEG,
        r0: inner ? 0.02 : 0.05,
      });
      surface(cloud, fn, steps(length, detail), steps(width, detail),
        { pal: inner ? PAL.petalInner : PAL.petal, part: PART.petal, obj }, xf);
    }
  }

  const stemTag = { pal: PAL.stem, part: PART.stem, obj };
  sphere(cloud, [0, 0.0, 0], 0.06, steps(0.1, detail), stemTag);
  tube(cloud, stemCurve(0, -3, 0.04, 1.2), 0.04, steps(3, detail), ringSteps(0.04, detail), stemTag);

  const leafTag = { pal: PAL.leaf, part: PART.leaf, obj };
  const leaves = [
    { yaw: 30, tilt: 16, at: -2.75, length: 1.5, twist: 0.45 },
    { yaw: 205, tilt: 22, at: -2.35, length: 1.25, twist: -0.4 },
  ];
  for (const l of leaves) {
    const fn = sheet({
      length: l.length, width: 0.34, widestAt: 0.25, fullness: 0.8,
      fold: 0.35, curl: 0.32, twist: l.twist,
    });
    surface(cloud, fn, steps(l.length, detail), steps(0.34, detail), leafTag,
      placement({ yaw: l.yaw * DEG, tilt: l.tilt * DEG, r0: 0.03, at: [0, l.at, 0] }));
  }
}
