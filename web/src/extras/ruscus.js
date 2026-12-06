// Ruscus (Israeli ruscus, Ruscus hypophyllum): long arching shoots with
// small, pointed, glossy oval leaves alternating along them, all lying in
// the shoot's own plane, so each shoot reads as a flat frond. Darker and
// more pointed than eucalyptus's round coins, sparser than fern. Like baby's
// breath, the spray is built upright from the origin and set onto the stem.
import { DEG, add, cross, normalize, scale } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { surface, transformRange, tube } from '../engine/sample.js';
import { PART, naturalStem, ringSteps, sheet, stemWobble, steps } from '../flowers/parts.js';
import { leafXf } from './vine.js';

export const PAL = Object.freeze({ leaf: 1, leafGloss: 2, stem: 3 });

const RADIUS = 0.014;
const SHOOT_R = 0.008;

export function ruscusPalette() {
  const p = [];
  p[PAL.leaf] = [72, 134, 70];
  p[PAL.leafGloss] = [118, 172, 104]; // the glossy leaves catch more light
  p[PAL.stem] = [96, 122, 74];
  return p;
}

/** A shoot from `from` along `dir`, drooping toward its tip. */
function shootCurve(from, dir, len, droop) {
  return (u) => add(add(from, scale(dir, len * u)), [0, -droop * len * u * u, 0]);
}

/** @param {import('../engine/sample.js').Cloud} cloud @param {import('../flowers/parts.js').RecipeOptions} [o] */
export function buildRuscus(cloud, {
  detail = 1, obj = 0, variant = obj, stem: stemOpts = {}, length = 3, bindAt, wobbleScale = 1,
} = {}) {
  const rng = createRng(`ruscus:${variant}`);
  const stemTag = { pal: PAL.stem, part: PART.stem, obj };

  // A main shoot that leans a little and 1–2 side shoots arching outward.
  const lean = rng.range(0, Math.PI * 2);
  const shoots = [{ dir: normalize([Math.sin(lean) * 0.25, 1, Math.cos(lean) * 0.25]), len: 0.7, droop: 0.12, from: [0, 0, 0] }];
  const sides = rng.int(1, 2);
  for (let i = 0; i < sides; i++) {
    const yaw = lean + Math.PI + i * 2.2 + rng.jitter(0.4);
    const out = [Math.sin(yaw), 0, Math.cos(yaw)];
    shoots.push({ dir: normalize(add(scale(out, 0.8 + rng.jitter(0.15)), [0, 1, 0])), len: 0.55 * (1 + rng.jitter(0.15)), droop: 0.3, from: [0, 0.04 + i * 0.05, 0] });
  }

  for (const s of shoots) {
    const curve = shootCurve(s.from, s.dir, s.len, s.droop + rng.jitter(0.05));
    tube(cloud, curve, (u) => SHOOT_R * (1 - 0.5 * u), steps(s.len, detail), ringSteps(SHOOT_R, detail), stemTag);
    // The frond's plane: the shoot and a sideways direction across it.
    const across = normalize(cross(s.dir, [Math.sin(lean + 1.3), 0, Math.cos(lean + 1.3)]));
    const n = rng.int(7, 10);
    for (let k = 0; k < n; k++) {
      const u = 0.18 + (0.8 * k) / (n - 1) + rng.jitter(0.02);
      const at = curve(Math.min(1, u));
      const tangent = normalize(add(curve(Math.min(1, u + 0.02)), scale(curve(Math.max(0, u - 0.02)), -1)));
      const side = k % 2 ? 1 : -1;
      const len = (0.17 - 0.05 * u) * (1 + rng.jitter(0.12));
      const grow = normalize(add(scale(tangent, 0.75), scale(across, side * (0.85 + rng.jitter(0.15)))));
      const face = normalize(cross(tangent, across));
      const fn = sheet({ length: len, width: len * 0.42, widestAt: 0.4, fullness: 0.55, cup: 0.1, curl: 0.08 });
      const pal = rng.next() < 0.35 ? PAL.leafGloss : PAL.leaf;
      surface(cloud, fn, steps(len, detail), steps(len * 0.42, detail * 2), { pal, part: PART.leaf, obj }, leafXf(at, grow, face));
    }
  }
  const headEnd = cloud.n;

  const bendUntil = bindAt ? Math.min(1, bindAt / length) : 1;
  const stem = naturalStem({
    top: 0, bottom: -length, radius: RADIUS, rng, bendUntil,
    wobble: stemWobble(stemOpts.wobble ?? 0.12, length * bendUntil, wobbleScale),
    nod: (stemOpts.nod ?? 22) * DEG,
  });
  transformRange(cloud, 0, headEnd, stem.headXf);
  tube(cloud, stem.curve, stem.radius, steps(length, detail), ringSteps(RADIUS, detail), stemTag);
}
