// The bouquet's handle below the binding, for accents that rest on it: the
// wrap's skirt, or, with no wrap, the fan of bare stems spreading below the
// binding (measured on the presets: about 0.06 + 0.9·depth from the axis).
import { add, cross, normalize, scale } from '../engine/math.js';
import { wrapRadius } from './wrap.js';

/**
 * Radius of the handle at height y ≤ 0.
 * @param {import('../bouquet/arrange.js').Layout['wrapFrame']} frame
 */
export function handleRadius(frame, y, wrapped = true) {
  return wrapped ? wrapRadius(frame, y) : 0.06 + 0.9 * Math.max(0, -y);
}

/**
 * A point on the handle at height y and azimuth a (0 = front, +z), lifted
 * `off` off its surface, with the surface's outward normal and its
 * upward tangent there.
 * @returns {{ p: number[], n: number[], up: number[], across: number[] }}
 */
export function onHandle(frame, y, a, wrapped = true, off = 0) {
  const r = handleRadius(frame, y, wrapped);
  const slope = (handleRadius(frame, y + 1e-3, wrapped) - handleRadius(frame, y - 1e-3, wrapped)) / 2e-3;
  const radial = [Math.sin(a), 0, Math.cos(a)];
  const n = normalize([radial[0], -slope, radial[2]]);
  const up = normalize([slope * radial[0], 1, slope * radial[2]]);
  const p = add(add(scale(radial, r), [0, y, 0]), scale(n, off));
  return { p, n, up, across: cross(up, n) };
}
