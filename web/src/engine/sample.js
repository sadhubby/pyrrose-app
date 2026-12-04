// Point clouds: parametric surfaces and tubes sampled into points with
// normals. Stored struct-of-arrays so the rasteriser can stream them.
import { cross, mat3Apply, mat3Mul, normalize, sub } from './math.js';

/**
 * @typedef {object} Cloud
 * @property {number} n           points in use
 * @property {Float32Array} pos   xyz per point
 * @property {Float32Array} nrm   unit normal per point
 * @property {Uint8Array} pal     palette index (colour) per point
 * @property {Uint8Array} part    semantic part id (petal, stem, …) per point
 * @property {Uint16Array} obj    object id (which flower/extra) per point
 */

/** @typedef {{ pal: number, part: number, obj: number }} Tag */
/** @typedef {{ m: ArrayLike<number>, t: [number, number, number] }} Xf  p ↦ m·p + t */

/** @returns {Cloud} */
export function createCloud(capacity = 4096) {
  return {
    n: 0,
    pos: new Float32Array(capacity * 3),
    nrm: new Float32Array(capacity * 3),
    pal: new Uint8Array(capacity),
    part: new Uint8Array(capacity),
    obj: new Uint16Array(capacity),
  };
}

function grow(arr, size) {
  const next = new /** @type {any} */ (arr.constructor)(size);
  next.set(arr);
  return next;
}

/** Makes room for `extra` more points. */
export function reserve(cloud, extra) {
  const need = cloud.n + extra;
  const cap = cloud.pal.length;
  if (need <= cap) return;
  const size = Math.max(need, cap * 2);
  cloud.pos = grow(cloud.pos, size * 3);
  cloud.nrm = grow(cloud.nrm, size * 3);
  cloud.pal = grow(cloud.pal, size);
  cloud.part = grow(cloud.part, size);
  cloud.obj = grow(cloud.obj, size);
}

/** Appends one point; `n` must already be unit length. */
export function pushPoint(cloud, p, n, tag, xf = null) {
  reserve(cloud, 1);
  if (xf) {
    const q = mat3Apply(xf.m, p);
    p = [q[0] + xf.t[0], q[1] + xf.t[1], q[2] + xf.t[2]];
    n = mat3Apply(xf.m, n);
  }
  const i = cloud.n++;
  cloud.pos[i * 3] = p[0];
  cloud.pos[i * 3 + 1] = p[1];
  cloud.pos[i * 3 + 2] = p[2];
  cloud.nrm[i * 3] = n[0];
  cloud.nrm[i * 3 + 1] = n[1];
  cloud.nrm[i * 3 + 2] = n[2];
  cloud.pal[i] = tag.pal;
  cloud.part[i] = tag.part;
  cloud.obj[i] = tag.obj;
}

const EPS = 1e-3;

/** Unnormalised ∂u × ∂v of fn at (u, v), by central differences. */
export function surfaceNormal(fn, u, v) {
  const du = sub(fn(Math.min(1, u + EPS), v), fn(Math.max(0, u - EPS), v));
  const dv = sub(fn(u, Math.min(1, v + EPS)), fn(u, Math.max(0, v - EPS)));
  return cross(du, dv);
}

/**
 * Samples fn(u, v) on a (uSteps+1)×(vSteps+1) lattice over [0,1]².
 * Normals are ∂u × ∂v by central differences; where the surface pinches to
 * a point (a petal tip), the normal is borrowed from just inside it.
 * @param {Cloud} cloud
 * @param {(u: number, v: number) => number[]} fn
 * @param {Tag} tag @param {Xf | null} [xf]
 */
export function surface(cloud, fn, uSteps, vSteps, tag, xf = null) {
  reserve(cloud, (uSteps + 1) * (vSteps + 1));
  for (let i = 0; i <= uSteps; i++) {
    const u = i / uSteps;
    for (let j = 0; j <= vSteps; j++) {
      const v = j / vSteps;
      let n = surfaceNormal(fn, u, v);
      if (Math.hypot(n[0], n[1], n[2]) < 1e-12) {
        n = surfaceNormal(fn, u + (0.5 - u) * 0.04, v + (0.5 - v) * 0.04);
      }
      n = normalize(n);
      if (n[0] === 0 && n[1] === 0 && n[2] === 0) n = [0, 0, 1];
      pushPoint(cloud, fn(u, v), n, tag, xf);
    }
  }
}

/**
 * Samples a tube of `radius` (number or t ↦ number) around curve(t), t ∈ [0,1].
 * @param {Cloud} cloud @param {(t: number) => number[]} curve
 * @param {number | ((t: number) => number)} radius
 * @param {Tag} tag @param {Xf | null} [xf]
 */
export function tube(cloud, curve, radius, tSteps, ringSteps, tag, xf = null) {
  reserve(cloud, (tSteps + 1) * ringSteps);
  const r = typeof radius === 'function' ? radius : () => radius;
  for (let i = 0; i <= tSteps; i++) {
    const t = i / tSteps;
    const c = curve(t);
    const T = normalize(sub(curve(Math.min(1, t + EPS)), curve(Math.max(0, t - EPS))));
    const ref = Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const N = normalize(cross(T, ref));
    const B = cross(T, N);
    const rt = r(t);
    for (let k = 0; k < ringSteps; k++) {
      const a = (k / ringSteps) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const dir = [ca * N[0] + sa * B[0], ca * N[1] + sa * B[1], ca * N[2] + sa * B[2]];
      pushPoint(cloud, [c[0] + dir[0] * rt, c[1] + dir[1] * rt, c[2] + dir[2] * rt], dir, tag, xf);
    }
  }
}

/** Samples a sphere (useful for buds, receptacles and tests). */
export function sphere(cloud, center, radius, steps, tag, xf = null) {
  surface(cloud, (u, v) => {
    const th = u * Math.PI, ph = v * Math.PI * 2;
    return [
      center[0] + radius * Math.sin(th) * Math.cos(ph),
      center[1] + radius * Math.cos(th),
      center[2] + radius * Math.sin(th) * Math.sin(ph),
    ];
  }, steps, steps * 2, tag, xf);
}

/** outer ∘ inner: applies `inner`, then `outer`. @returns {Xf} */
export function composeXf(outer, inner) {
  const m = mat3Mul(outer.m, inner.m);
  const t = mat3Apply(outer.m, inner.t);
  return { m, t: [t[0] + outer.t[0], t[1] + outer.t[1], t[2] + outer.t[2]] };
}

/** Rotation `m` about the point `pivot`. @returns {Xf} */
export function pivotXf(m, pivot) {
  const q = mat3Apply(m, pivot);
  return { m, t: [pivot[0] - q[0], pivot[1] - q[1], pivot[2] - q[2]] };
}

/**
 * Transforms points [from, to) in place; `xf.m` must be a rotation so
 * normals stay unit length. Used to tilt a finished bloom onto its stem.
 * @param {Cloud} cloud @param {Xf} xf
 */
export function transformRange(cloud, from, to, xf) {
  for (let i = from; i < to; i++) {
    const p = mat3Apply(xf.m, [cloud.pos[i * 3], cloud.pos[i * 3 + 1], cloud.pos[i * 3 + 2]]);
    const n = mat3Apply(xf.m, [cloud.nrm[i * 3], cloud.nrm[i * 3 + 1], cloud.nrm[i * 3 + 2]]);
    for (let a = 0; a < 3; a++) {
      cloud.pos[i * 3 + a] = p[a] + xf.t[a];
      cloud.nrm[i * 3 + a] = n[a];
    }
  }
}

/**
 * Copies `src` into `dst`, transformed. Used to place flowers in a bouquet.
 * Points that land below `clipBelowY` (world y, after `xf`) are dropped:
 * that is where a bouquet's stems are cut.
 * @param {Cloud} dst @param {Cloud} src
 * @param {{ xf?: Xf, palOffset?: number, obj?: number, clipBelowY?: number }} [opts]
 */
export function appendCloud(dst, src, opts = {}) {
  const { xf = null, palOffset = 0, obj, clipBelowY = -Infinity } = opts;
  reserve(dst, src.n);
  for (let i = 0; i < src.n; i++) {
    let p = [src.pos[i * 3], src.pos[i * 3 + 1], src.pos[i * 3 + 2]];
    let n = [src.nrm[i * 3], src.nrm[i * 3 + 1], src.nrm[i * 3 + 2]];
    if (xf) {
      const q = mat3Apply(xf.m, p);
      p = [q[0] + xf.t[0], q[1] + xf.t[1], q[2] + xf.t[2]];
      if (p[1] < clipBelowY) continue;
      n = mat3Apply(xf.m, n);
    } else if (p[1] < clipBelowY) continue;
    pushPoint(dst, p, n, {
      pal: src.pal[i] + palOffset,
      part: src.part[i],
      obj: obj ?? src.obj[i],
    });
  }
  return dst;
}

/**
 * Axis-aligned bounds of the points in use, optionally only those whose
 * part id passes `filter`.
 * @param {import('./sample.js').Cloud} cloud
 * @param {(part: number) => boolean} [filter]
 */
export function computeBounds(cloud, filter) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < cloud.n; i++) {
    if (filter && !filter(cloud.part[i])) continue;
    for (let a = 0; a < 3; a++) {
      const v = cloud.pos[i * 3 + a];
      if (v < min[a]) min[a] = v;
      if (v > max[a]) max[a] = v;
    }
  }
  /** @type {[number, number, number]} */
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  /** @type {[number, number, number]} */
  const center = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  return { min, max, size, center };
}
