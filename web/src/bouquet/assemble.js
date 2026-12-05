// The recipient page's assembly: when each object of a built bouquet grows
// in, and how far it has grown at a given time, as the renderer's partial
// reveal (engine/raster.js `Reveal`). The bouquet is built once, whole, so
// nothing can move while it assembles. DOM-free.
// Contract: docs/architecture/bouquet-viewer.md.

/** Seconds the stems, filler, greenery and vines take; the finishing follows. */
export const GROW_SECONDS = 2.2;
/** Shortest time one object takes to grow. */
const MIN_GROW = 0.6;
const WRAP_SECONDS = 0.5;
const RIBBON_SECONDS = 0.4;
const ACCENT_SECONDS = 0.3;

/** Order a florist adds things in. Flowers go by role, everything else by kind. */
const RANK = { focal: 0, secondary: 1, filler: 2, greenery: 3, trailing: 4, wrap: 5, ribbon: 6, accent: 7 };
const FINISHING = new Set(['wrap', 'ribbon', 'accent']);
const UP = [0, 1, 0];

/**
 * @typedef {object} AssemblyPlan
 * @property {number} size          object ids are 0..size-1
 * @property {Uint8Array} mode      1 = grows along vec (an axis), 2 = grows out from vec (a centre)
 * @property {Float32Array} vec     3 per id
 * @property {Float32Array} lo      where growth starts (axis: p·vec; centre: 0)
 * @property {Float32Array} hi      where it ends (the object's farthest point)
 * @property {Float32Array} start   seconds
 * @property {Float32Array} end     seconds
 * @property {number} duration      end of the last object
 */

/**
 * @param {{ cloud: import('../engine/sample.js').Cloud, objects: { obj: number, kind: string, role: string }[],
 *   layout: { placements: { obj: number, head: number[], up: number[] }[] } }} scene from buildBouquet
 * @returns {AssemblyPlan}
 */
export function assemblyPlan(scene) {
  const { cloud, objects, layout } = scene;
  const size = objects.reduce((m, o) => Math.max(m, o.obj), 0) + 1;
  const mode = new Uint8Array(size);
  const vec = new Float32Array(size * 3);
  const lo = new Float32Array(size);
  const hi = new Float32Array(size);
  const start = new Float32Array(size);
  const end = new Float32Array(size);
  const placementOf = new Map(layout.placements.map((p) => [p.obj, p]));

  // Stems grow along their axis from the cut end; vines hang below their
  // head, so they grow out from it; the finishing rises straight up.
  for (const o of objects) {
    const p = placementOf.get(o.obj);
    if (o.kind === 'trailing' && p) {
      mode[o.obj] = 2;
      vec.set(p.head, o.obj * 3);
    } else {
      mode[o.obj] = 1;
      vec.set(p && !FINISHING.has(o.kind) ? p.up : UP, o.obj * 3);
    }
  }

  // Ranges from the points themselves, so level 1 is exactly the whole object.
  lo.fill(Infinity);
  hi.fill(-Infinity);
  for (let i = 0, k = 0; i < cloud.n; i++, k += 3) {
    const o = cloud.obj[i];
    if (o >= size || !mode[o]) continue;
    const v = o * 3;
    let d;
    if (mode[o] === 1) d = cloud.pos[k] * vec[v] + cloud.pos[k + 1] * vec[v + 1] + cloud.pos[k + 2] * vec[v + 2];
    else d = Math.hypot(cloud.pos[k] - vec[v], cloud.pos[k + 1] - vec[v + 1], cloud.pos[k + 2] - vec[v + 2]);
    if (d < lo[o]) lo[o] = d;
    if (d > hi[o]) hi[o] = d;
  }
  for (const o of objects) {
    if (mode[o.obj] === 2) lo[o.obj] = 0;
    if (!(hi[o.obj] >= lo[o.obj])) lo[o.obj] = hi[o.obj] = 0; // an object with no points
  }

  // Times: growing objects overlap so the run stays near GROW_SECONDS at any
  // size; a lone stem takes the whole of it.
  const rank = (o) => RANK[o.kind === 'flower' ? o.role : o.kind] ?? RANK.secondary;
  const growing = objects.filter((o) => !FINISHING.has(o.kind)).sort((a, b) => rank(a) - rank(b) || a.obj - b.obj);
  const k = growing.length;
  const d = Math.min(GROW_SECONDS, Math.max(MIN_GROW, (2 * GROW_SECONDS) / Math.max(1, k)));
  const step = k > 1 ? (GROW_SECONDS - d) / (k - 1) : 0;
  growing.forEach((o, i) => {
    start[o.obj] = i * step;
    end[o.obj] = start[o.obj] + d;
  });

  let at = GROW_SECONDS;
  const wrap = objects.find((o) => o.kind === 'wrap');
  if (wrap) {
    start[wrap.obj] = at;
    end[wrap.obj] = at + WRAP_SECONDS;
    at += 0.4;
  }
  const ribbon = objects.find((o) => o.kind === 'ribbon');
  if (ribbon) {
    start[ribbon.obj] = at;
    end[ribbon.obj] = at + RIBBON_SECONDS;
  }
  let accentAt = at + 0.2;
  for (const o of objects.filter((x) => x.kind === 'accent')) {
    start[o.obj] = accentAt;
    end[o.obj] = accentAt + ACCENT_SECONDS;
    accentAt += 0.1;
  }

  let duration = 0;
  for (const o of objects) duration = Math.max(duration, end[o.obj]);
  return { size, mode, vec, lo, hi, start, end, duration };
}

/**
 * How far every object has grown at time t, as a renderer Reveal. A whole
 * object is mode 0, the renderer's cheap path.
 * @param {AssemblyPlan} plan
 * @param {number} t seconds since the assembly began
 * @param {import('../engine/raster.js').Reveal} [out] reused when given
 * @returns {import('../engine/raster.js').Reveal}
 */
export function revealAt(plan, t, out) {
  const r = out ?? { mode: new Uint8Array(plan.size), vec: plan.vec, limit: new Float32Array(plan.size) };
  for (let o = 0; o < plan.size; o++) {
    if (!plan.mode[o]) {
      r.mode[o] = 0;
      continue;
    }
    const span = plan.end[o] - plan.start[o];
    const x = span > 0 ? (t - plan.start[o]) / span : t >= plan.start[o] ? 1 : 0;
    if (x >= 1) {
      r.mode[o] = 0;
      r.limit[o] = Infinity;
    } else if (x <= 0) {
      r.mode[o] = plan.mode[o];
      r.limit[o] = -Infinity;
    } else {
      const eased = 1 - (1 - x) ** 3;
      r.mode[o] = plan.mode[o];
      r.limit[o] = plan.lo[o] + eased * (plan.hi[o] - plan.lo[o]);
    }
  }
  return r;
}
