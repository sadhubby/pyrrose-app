// Shared building blocks for flower recipes: sheets (petals, leaves, sepals),
// placement transforms, and step counts tied to a target point spacing.
import { DEG, mat3Apply, mat3Mul, normalize, rotX, rotY } from '../engine/math.js';
import { BASE_SPACING } from '../engine/detail.js';
import { pushPoint, surfaceNormal } from '../engine/sample.js';

/** Semantic part ids carried by every point (0 = empty). */
export const PART = Object.freeze({ petal: 1, center: 2, sepal: 3, stem: 4, leaf: 5 });
export const PART_NAMES = Object.freeze(['', 'petal', 'center', 'sepal', 'stem', 'leaf']);

/** Golden angle: successive petals spiral by this much, as in a real rose. */
export const GOLDEN = 137.508 * DEG;

/**
 * World-space distance between neighbouring samples at detail 1. Chosen so a
 * single flower filling a ~120×60 grid has no holes; bouquets, where each
 * flower is smaller on screen, can render at lower detail.
 */
export const SPACING = BASE_SPACING;

/** Lattice steps to cover `len` world units at `detail`. */
export function steps(len, detail = 1) {
  return Math.max(2, Math.ceil((len * detail) / SPACING));
}

/** Ring steps for a tube of `radius`. */
export function ringSteps(radius, detail = 1) {
  return Math.max(5, Math.ceil((2 * Math.PI * radius * detail) / SPACING));
}

/**
 * A thin sheet growing along +y from the origin, width along x. Its face
 * normal is ±z; when placed around a flower, −z faces the flower's axis.
 *
 * @param {object} o
 * @param {number} o.length
 * @param {number} o.width          full width at the widest point
 * @param {number} [o.widestAt]     0..1 along the length
 * @param {number} [o.fullness]     <1 rounds the outline (0.4 ≈ blunt tip)
 * @param {number} [o.cup]          edges bend toward −z by cup · half-width
 * @param {number} [o.curl]         tip bends toward +z by curl · length (negative: inward)
 * @param {number} [o.curlPower]    2 bends along the whole length (bowls), 3 mostly at the tip
 * @param {number} [o.reflex]       last 40% of the sheet flares toward +z (outer rose petals)
 * @param {number} [o.roll]         edges near the tip roll back toward +z (rose petal rims)
 * @param {number} [o.fold]         V-fold along the midrib (leaves)
 * @param {number} [o.serration]    saw-tooth edge depth 0..1 (leaves)
 * @param {number} [o.teeth]
 * @param {number} [o.twist]        radians of twist from base to tip
 * @returns {(u: number, v: number) => number[]}
 */
export function sheet(o) {
  const {
    length, width, widestAt = 0.5, fullness = 0.7, cup = 0, curl = 0, curlPower = 3, reflex = 0, roll = 0,
    fold = 0, serration = 0, teeth = 8, twist = 0,
  } = o;
  const a = Math.log(0.5) / Math.log(widestAt);
  const half = width / 2;
  return (u, v) => {
    const s = (v - 0.5) * 2;
    let hw = half * Math.pow(Math.sin(Math.PI * Math.pow(u, a)), fullness);
    if (serration) hw *= 1 - serration * ((u * teeth) % 1);
    const x = s * hw;
    const tip = u > 0.6 ? (u - 0.6) / 0.4 : 0;
    const edge = Math.abs(s) > 0.6 ? Math.abs(s) - 0.6 : 0;
    const z = -cup * s * s * hw + fold * Math.abs(s) * hw
      + (curl * Math.pow(u, curlPower) + reflex * 0.4 * tip * tip) * length
      + roll * 6 * edge * edge * u * u * hw;
    if (!twist) return [x, u * length, z];
    const t = twist * u, c = Math.cos(t), sn = Math.sin(t);
    return [c * x + sn * z, u * length, -sn * x + c * z];
  };
}

/**
 * Transform that spins a sheet about its own axis by `spin`, then leans it
 * outward by `tilt` (0 = upright, 90° = flat),
 * pushes it `r0` from the axis, turns it to `yaw` around the axis, then
 * moves it to `at`.
 * @returns {import('../engine/sample.js').Xf}
 */
export function placement({ yaw = 0, tilt = 0, r0 = 0, at = [0, 0, 0], spin = 0 }) {
  const ry = rotY(yaw);
  const m = spin ? mat3Mul(mat3Mul(ry, rotX(tilt)), rotY(spin)) : mat3Mul(ry, rotX(tilt));
  const off = mat3Apply(ry, [0, 0, r0]);
  return { m, t: [off[0] + at[0], off[1] + at[1], off[2] + at[2]] };
}

/** Unit direction a sheet placed with (yaw, tilt) grows along. */
export function growDirection(yaw, tilt) {
  return [Math.sin(tilt) * Math.sin(yaw), Math.cos(tilt), Math.sin(tilt) * Math.cos(yaw)];
}

/** Gently bowed stem from `top` down to `bottom` (y values). */
export function stemCurve(top, bottom, bend = 0.06, yaw = 0) {
  const bx = Math.sin(yaw) * bend, bz = Math.cos(yaw) * bend;
  return (t) => {
    const k = Math.sin(Math.PI * t);
    return [bx * k, top + (bottom - top) * t, bz * k];
  };
}

/**
 * A raised line of points along a sheet's midline (v = 0.5): leaf midribs
 * and petal veins. Lifted slightly off the surface toward `side` (±1) so it
 * wins the depth test against the blade it sits on.
 * @param {import('../engine/sample.js').Cloud} cloud
 * @param {(u: number, v: number) => number[]} fn the sheet
 * @param {import('../engine/sample.js').Tag} tag
 * @param {import('../engine/sample.js').Xf} xf the sheet's placement
 */
export function midrib(cloud, fn, length, detail, tag, xf, { lift = 0.006, from = 0.03, to = 0.9 } = {}) {
  const n = steps(length * (to - from), detail);
  for (let i = 0; i <= n; i++) {
    const u = from + ((to - from) * i) / n;
    const p = fn(u, 0.5);
    const nr = normalize(surfaceNormal(fn, u, 0.5));
    for (const side of [1, -1]) {
      pushPoint(cloud,
        [p[0] + nr[0] * lift * side, p[1] + nr[1] * lift * side, p[2] + nr[2] * lift * side],
        [nr[0] * side, nr[1] * side, nr[2] * side], tag, xf);
    }
  }
}
