// Shared building blocks for flower recipes: sheets (petals, leaves, sepals),
// placement transforms, and step counts tied to a target point spacing.
import { DEG, alignY, mat3Apply, mat3Mul, normalize, rotX, rotY } from '../engine/math.js';
import { BASE_SPACING } from '../engine/detail.js';
import { pivotXf, pushPoint, surfaceNormal } from '../engine/sample.js';

/** Semantic part ids carried by every point (0 = empty). */
export const PART = Object.freeze({ petal: 1, center: 2, sepal: 3, stem: 4, leaf: 5, paper: 6, ribbon: 7, accent: 8 });
export const PART_NAMES = Object.freeze(['', 'petal', 'center', 'sepal', 'stem', 'leaf', 'paper', 'ribbon', 'accent']);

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
 * @param {number} [o.ruffle]       wavy edge, as a fraction of the half-width (peony petals)
 * @param {number} [o.ruffles]      waves across the width
 * @returns {(u: number, v: number) => number[]}
 */
export function sheet(o) {
  const {
    length, width, widestAt = 0.5, fullness = 0.7, cup = 0, curl = 0, curlPower = 3, reflex = 0, roll = 0,
    fold = 0, serration = 0, teeth = 8, twist = 0, ruffle = 0, ruffles = 5,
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
      + roll * 6 * edge * edge * u * u * hw
      // Waves grow toward the rim (u) and the sides (|s|), so the base stays smooth.
      + (ruffle ? ruffle * hw * u * u * (0.35 + 0.65 * Math.abs(s)) * Math.sin(ruffles * Math.PI * s + 7 * u) : 0);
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

/**
 * @typedef {object} Stem
 * @property {(t: number) => number[]} curve   centreline, t = 0 at the head, 1 at the base
 * @property {(t: number) => number} radius    tapers toward the head, swells at nodes
 * @property {(t: number) => number[]} frame   rotation taking +y to "up the stem" at t
 * @property {import('../engine/sample.js').Xf} headXf  tilts a bloom built upright on +y
 */

/**
 * A natural stem from (0, top, 0) down to (0, bottom, 0). Three seeded
 * low-frequency bends, Σ a_k·sin(kπs)·d_k, give bows, S-curves and kinks;
 * an optional crook just under the head, c·s(1−s)^6, makes it nod by `nod`
 * radians. The bends run over the first `bendUntil` of the stem (s = t /
 * bendUntil) and every term is zero at both ends of that stretch, so the
 * head, that point and the base never move. In a bouquet, `bendUntil` is the
 * binding point: stems bend above it and run straight below, where they are
 * tied.
 *
 * @param {object} o
 * @param {number} o.top
 * @param {number} o.bottom
 * @param {number} o.radius        radius at the base
 * @param {{ range: (a: number, b: number) => number }} o.rng
 * @param {number} [o.wobble]      amplitude of the first bend, world units
 * @param {number} [o.nod]         extra head lean, radians
 * @param {number[]} [o.nodes]     t values where leaves join (the stem swells)
 * @param {number} [o.bendUntil]   0..1, where the bends end (t)
 * @returns {Stem}
 */
export function naturalStem({ top, bottom, radius, rng, wobble = 0.07, nod = 0, nodes = [], bendUntil = 1 }) {
  const L = top - bottom;
  const tb = Math.min(1, Math.max(1e-3, bendUntil));
  /** @type {[number, number, number][]} [k, ax, az] */
  const bends = [];
  for (let k = 1; k <= 3; k++) {
    const a = (wobble * rng.range(0.5, 1)) / k ** 1.3;
    const phi = rng.range(0, Math.PI * 2);
    bends.push([k, a * Math.cos(phi), a * Math.sin(phi)]);
  }
  const nodYaw = rng.range(0, Math.PI * 2);
  // Lateral slope at the head is c / tb per unit t against L vertical: tan(nod).
  const c = L * tb * Math.tan(nod);
  const cx = c * Math.sin(nodYaw), cz = c * Math.cos(nodYaw);

  const curve = (t) => {
    const s = t / tb;
    const y = top - L * t;
    if (s >= 1) return [0, y, 0];
    let x = 0, z = 0;
    for (const [k, ax, az] of bends) {
      const sn = Math.sin(k * Math.PI * s);
      x += ax * sn;
      z += az * sn;
    }
    const crook = s * (1 - s) ** 6;
    return [x + cx * crook, y, z + cz * crook];
  };
  const up = (t) => {
    const s = t / tb;
    if (s >= 1) return [0, 1, 0];
    let dx = 0, dz = 0;
    for (const [k, ax, az] of bends) {
      const d = k * Math.PI * Math.cos(k * Math.PI * s);
      dx += ax * d;
      dz += az * d;
    }
    const dCrook = (1 - s) ** 6 - 6 * s * (1 - s) ** 5;
    return normalize([-(dx + cx * dCrook) / tb, L, -(dz + cz * dCrook) / tb]);
  };
  const frame = (t) => alignY(up(t));
  const radiusAt = (t) => {
    let swell = 1;
    for (const n of nodes) swell += 0.3 * Math.exp(-(((t - n) / 0.012) ** 2));
    return radius * (0.8 + 0.2 * t) * swell;
  };
  return { curve, radius: radiusAt, frame, headXf: pivotXf(frame(0), [0, top, 0]) };
}

/**
 * Options every recipe accepts. Alone, a flower has a 3-unit stem that
 * bends along its whole length; in a bouquet, build.js passes the stem
 * length down to the cut line, the distance to the binding point and the
 * layout's variant seed and wobble scale.
 * @typedef {object} RecipeOptions
 * @property {number} [detail]
 * @property {number} [obj]          object id written to every point
 * @property {number} [variant]      seeds the variation (defaults to obj)
 * @property {{ wobble?: number, nod?: number }} [stem]  catalog stem character; nod in degrees
 * @property {number} [length]       head → stem end, along the stem
 * @property {number} [bindAt]       head → binding point; bends stop and leaves are stripped below it
 * @property {number} [wobbleScale]  multiplies stem.wobble
 * @property {number[]} [up]        in a bouquet, the sky's direction in the recipe's space
 */

/** Length of a lone flower's stem; catalog wobble values are for this. */
export const FULL_STEM = 2.9;

/**
 * Wobble for a stretch of stem: the catalog value is for a full stem, so
 * shorter stretches (head to binding) bend proportionally less.
 */
export function stemWobble(base, bendLength, scale = 1) {
  return base * scale * Math.min(1, bendLength / FULL_STEM);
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
