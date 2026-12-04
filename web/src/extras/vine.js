// Shared geometry for trailing vines (ivy, jasmine, amaranthus). A vine's
// local frame is a stem's: +y runs from the binding point up through the
// origin, where the vine leaves the bouquet's rim. The layout passes `down`,
// world −y in that frame, so the trail can arch out over the rim and then
// hang. Without it (a lone vine in tests), the stem is taken to lean 65°
// outward, as at a bouquet's rim.
import { DEG, add, cross, dot, lerp, normalize, scale, sub } from '../engine/math.js';
import { naturalStem, stemWobble } from '../flowers/parts.js';

/** World down in the frame of a stem leaning 65° out from vertical. */
export const DEFAULT_DOWN = Object.freeze([0, -Math.cos(65 * DEG), -Math.sin(65 * DEG)]);

/**
 * @typedef {object} VinePath
 * @property {(t: number) => number[]} curve   t = 0 at the rim, 1 at the trail's end
 * @property {(t: number) => number[]} tangent unit, pointing along the trail
 * @property {number[]} down    unit world-down, local frame
 * @property {number[]} out     unit, horizontal and away from the bouquet's axis
 * @property {number[]} side    unit, across the trail
 * @property {number} length    approximate arc length
 */

/**
 * A trail that arches out over the rim, then hangs with a gentle sideways
 * sway: a cubic Bézier plus a small seeded wiggle. `length` is how far it
 * drops. `start` offsets where it leaves the origin (for side tassels).
 * @param {{ down?: number[], length: number, rng: { range: Function, jitter: Function }, start?: number[], reach?: number }} o
 * @returns {VinePath}
 */
export function vinePath({ down = DEFAULT_DOWN, length, rng, start = [0, 0, 0], reach = 0.2 }) {
  const d = normalize(down);
  const y = [0, 1, 0];
  let out = sub(y, scale(d, dot(y, d)));
  out = Math.hypot(...out) < 1e-6 ? [0, 0, 1] : normalize(out);
  const side = normalize(cross(d, out));

  const sway1 = rng.jitter(0.12) * length, sway2 = rng.jitter(0.25) * length;
  const p0 = start;
  const p1 = add(start, add(scale(out, reach), scale(d, -0.04)));
  const p2 = add(start, add(add(scale(out, reach * 1.5), scale(d, length * 0.45)), scale(side, sway1)));
  const p3 = add(start, add(add(scale(out, reach * 1.1), scale(d, length)), scale(side, sway2)));
  const wiggle = rng.range(0.015, 0.035), phase = rng.range(0, Math.PI * 2);

  const curve = (t) => {
    const a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, c = 3 * (1 - t) * t * t, e = t ** 3;
    const p = [0, 1, 2].map((k) => a * p0[k] + b * p1[k] + c * p2[k] + e * p3[k]);
    return add(p, scale(side, wiggle * Math.sin(3 * Math.PI * t + phase) * t));
  };
  const tangent = (t) => normalize(sub(curve(Math.min(1, t + 1e-3)), curve(Math.max(0, t - 1e-3))));
  let arc = 0;
  for (let i = 0; i < 16; i++) arc += Math.hypot(...sub(curve((i + 1) / 16), curve(i / 16)));
  return { curve, tangent, down: d, out, side, length: arc };
}

/**
 * A transform that places a sheet (grows along +y, faces ±z) at `at`,
 * growing along `grow` with its face turned toward `face`.
 * @returns {import('../engine/sample.js').Xf}
 */
export function leafXf(at, grow, face) {
  const yAxis = normalize(grow);
  const xAxis = normalize(cross(yAxis, face));
  const zAxis = cross(xAxis, yAxis);
  return { m: [xAxis[0], yAxis[0], zAxis[0], xAxis[1], yAxis[1], zAxis[1], xAxis[2], yAxis[2], zAxis[2]], t: at };
}

/**
 * The short stem from the rim down into the binding, like greenery's. In a
 * bouquet it ends 0.3 past the binding; it bends only above it.
 */
export function vineStem({ length, bindAt, rng, wobble, wobbleScale, radius }) {
  const bendUntil = bindAt ? Math.min(1, bindAt / length) : 1;
  return naturalStem({
    top: 0, bottom: -length, radius, rng, bendUntil, nod: 0,
    wobble: stemWobble(wobble, length * bendUntil, wobbleScale),
  });
}

/** Evenly spaced t values along a trail, with seeded jitter, skipping the first `from`. */
export function nodesAlong(count, rng, from = 0.06, to = 0.98) {
  return Array.from({ length: count }, (_, i) => lerp(from, to, count === 1 ? 0.5 : i / (count - 1)) + rng.jitter(0.25 / count));
}
