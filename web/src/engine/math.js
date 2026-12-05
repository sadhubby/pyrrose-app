// Small, allocation-light 3D helpers for the ASCII engine. No DOM.
//
// Conventions: y is up. Matrices are row-major 3x3 arrays of length 9.
// The camera orbits `target`: yaw turns around +y, pitch raises the eye
// (positive pitch looks down from above).

/** @typedef {[number, number, number]} Vec3 */
/** @typedef {{ target: Vec3, yaw: number, pitch: number, distance: number, fov: number }} Camera */
/** @typedef {{ m: Float32Array, eye: Vec3, right: Vec3, up: Vec3, forward: Vec3 }} View */

export const DEG = Math.PI / 180;
export const PITCH_LIMIT = 80 * DEG;
/** Nearest view depth a point may have and still be drawn. */
export const NEAR = 0.05;

export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const lerp = (a, b, t) => a + (b - a) * t;

/** @returns {Vec3} */ export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** @returns {Vec3} */ export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @returns {Vec3} */ export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** @returns {Vec3} */
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length = (a) => Math.hypot(a[0], a[1], a[2]);
/** @returns {Vec3} */
export function normalize(a) {
  const l = length(a);
  return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
}

/** Rotation about +x; positive angles tip +y toward +z. */
export function rotX(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [1, 0, 0, 0, c, -s, 0, s, c];
}

/** Rotation about +y; positive angles turn +z toward +x. */
export function rotY(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
}

/** Rotation about +z; positive angles turn +x toward +y. */
export function rotZ(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}

export const IDENTITY = Object.freeze([1, 0, 0, 0, 1, 0, 0, 0, 1]);

/**
 * Shortest rotation that turns +y onto the unit vector `u` (Rodrigues).
 * `u` must not point straight down.
 */
export function alignY(u) {
  const [x, y, z] = u;
  const k = 1 / (1 + y);
  // axis·sinθ = y × u = [z, 0, −x]; R = I + [a]× + [a]×² / (1 + cosθ)
  return [
    1 - x * x * k, x, -x * z * k,
    -x, y, -z,
    -x * z * k, z, 1 - z * z * k,
  ];
}

export function mat3Mul(a, b) {
  const o = new Array(9);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
    }
  }
  return o;
}

/** @returns {Vec3} */
export function mat3Apply(m, v) {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ];
}

/** @param {Partial<Camera>} [opts] @returns {Camera} */
export function createCamera(opts = {}) {
  return {
    target: opts.target ?? [0, 0, 0],
    yaw: opts.yaw ?? 0,
    pitch: clamp(opts.pitch ?? 0, -PITCH_LIMIT, PITCH_LIMIT),
    distance: opts.distance ?? 6,
    fov: opts.fov ?? 40 * DEG,
  };
}

/** Keeps pitch and distance inside their limits (mutates and returns camera). */
export function clampCamera(camera, minDistance = 0.5, maxDistance = 60) {
  camera.pitch = clamp(camera.pitch, -PITCH_LIMIT, PITCH_LIMIT);
  camera.distance = clamp(camera.distance, minDistance, maxDistance);
  return camera;
}

/**
 * World → view basis. Rows of `m` are right, up, forward, so view-space
 * x' = right·d, y' = up·d, z' = forward·d (positive in front of the eye),
 * where d = point − eye.
 * @param {Camera} camera @returns {View}
 */
export function makeView(camera) {
  const pitch = clamp(camera.pitch, -PITCH_LIMIT, PITCH_LIMIT);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cy = Math.cos(camera.yaw), sy = Math.sin(camera.yaw);
  const [tx, ty, tz] = camera.target;
  const d = camera.distance;
  /** @type {Vec3} */ const eye = [tx + d * cp * sy, ty + d * sp, tz + d * cp * cy];
  /** @type {Vec3} */ const forward = [-cp * sy, -sp, -cp * cy];
  /** @type {Vec3} */ const right = [cy, 0, -sy];
  const up = cross(right, forward);
  const m = new Float32Array([...right, ...up, ...forward]);
  return { m, eye, right, up, forward };
}

/**
 * Horizontal cells per unit of x'/z'. Vertical uses `scale * cellAspect`, so
 * the vertical field of view always spans exactly the grid height and a
 * square in the world stays square in pixels.
 * @param {{ H: number, cellAspect: number }} grid
 */
export function projScale(grid, fov) {
  return grid.H / (2 * Math.tan(fov / 2) * grid.cellAspect);
}

/**
 * Projects a world point to fractional grid coordinates.
 * @param {Vec3} p @param {View} view
 * @param {{ W: number, H: number, cellAspect: number }} grid
 * @returns {{ col: number, row: number, z: number } | null} null behind the near plane
 */
export function projectToCell(p, view, grid, fov) {
  const { m, eye } = view;
  const dx = p[0] - eye[0], dy = p[1] - eye[1], dz = p[2] - eye[2];
  const z = m[6] * dx + m[7] * dy + m[8] * dz;
  if (z < NEAR) return null;
  const x = m[0] * dx + m[1] * dy + m[2] * dz;
  const y = m[3] * dx + m[4] * dy + m[5] * dz;
  const s = projScale(grid, fov);
  return { col: grid.W / 2 + (x / z) * s, row: grid.H / 2 - (y / z) * s * grid.cellAspect, z };
}

/**
 * Camera distance that fits `bounds` in view from any orbit angle.
 * @param {{ size: Vec3 }} bounds
 * @param {number} fov vertical field of view (radians)
 * @param {number} viewAspect drawable width ÷ height, in pixels
 */
export function frameDistance(bounds, fov, viewAspect, margin = 1.08) {
  const [sx, sy, sz] = bounds.size;
  const horizontal = Math.max(sx, sz) / 2;
  const tanV = Math.tan(fov / 2);
  const tanH = tanV * viewAspect;
  const d = Math.max((sy / 2) / tanV, horizontal / tanH) + horizontal;
  return d * margin;
}

/**
 * Moves the bouquet sideways on screen by shifting the orbit target in the
 * view plane. dx, dy are fractions of the view height: positive dx moves the
 * bouquet right, positive dy moves it down. Angles and distance don't change.
 * @param {Camera} camera mutated and returned
 */
export function panCamera(camera, dx, dy) {
  const { right, up } = makeView(camera);
  const h = 2 * camera.distance * Math.tan(camera.fov / 2);
  for (let a = 0; a < 3; a++) camera.target[a] += (-right[a] * dx + up[a] * dy) * h;
  return camera;
}

/**
 * Keeps the orbit target inside a box, so part of the bouquet always stays
 * in view however far it is moved.
 * @param {Camera} camera mutated and returned
 * @param {{ min: number[], max: number[] }} bounds
 */
export function clampTarget(camera, bounds) {
  for (let a = 0; a < 3; a++) camera.target[a] = clamp(camera.target[a], bounds.min[a], bounds.max[a]);
  return camera;
}

/**
 * Inverse of projectToCell: the world point drawn at fractional grid
 * coordinates (col, row) with depth 1/invZ (as stored in a render grid).
 * @param {View} view @returns {Vec3}
 */
export function unprojectCell(col, row, invZ, view, grid, fov) {
  const z = 1 / invZ;
  const s = projScale(grid, fov);
  const x = ((col - grid.W / 2) / s) * z;
  const y = ((grid.H / 2 - row) / (s * grid.cellAspect)) * z;
  const { eye, right, up, forward } = view;
  return [
    eye[0] + x * right[0] + y * up[0] + z * forward[0],
    eye[1] + x * right[1] + y * up[1] + z * forward[1],
    eye[2] + x * right[2] + y * up[2] + z * forward[2],
  ];
}
