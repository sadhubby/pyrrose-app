// Layout version 1: where each stem of a validated bouquet goes, following
// the hand-tied spiral method (docs/guides/bouquet-research.md). Every stem
// is a straight axis from its head through one binding point at the origin,
// so stems cross there as in a real spiral. Heads sit on a dome above.
// Deterministic for a given bouquet: no DOM, runs in Node and Deno.
//
// Anything that changes where a head lands for an existing bouquet must bump
// LAYOUT_VERSION and keep the old path (docs/architecture/bouquet-format.md).
import { DEG, alignY, clamp, mat3Mul, normalize, rotY } from '../engine/math.js';
import { createRng } from '../engine/random.js';

export const LAYOUT_VERSION = 1;

/** Golden angle; successive slots spiral by it (phyllotaxis). */
const GOLDEN = 137.508 * DEG;

/**
 * Per shape: dome cap half-angle, the share of greenery tucked between
 * flowers, and the trailing vines: how far they drop below the rim, the
 * front arc they leave from (radians either side of +z, where the bow is),
 * and `taper`, how much shorter the outer vines hang than the middle ones.
 * A cascade's long middle trails and short sides make its teardrop.
 */
const SHAPES = {
  round: { thetaMax: 60 * DEG, greeneryInside: 0, trail: 1.0, arc: 0.85, taper: 0 },
  posy: { thetaMax: 48 * DEG, greeneryInside: 0.5, trail: 0.8, arc: 0.85, taper: 0 },
  cascade: { thetaMax: 56 * DEG, greeneryInside: 0, trail: 3.0, arc: 0.6, taper: 0.55 },
};

/** Fraction of the dome covered by heads. */
const PACKING = 0.8;
/** Smallest dome radius, so a single stem still has a sensible binding depth. */
const MIN_DOME = 0.45;
/** Filler and greenery heads sit this much lower, so they nestle between flowers. */
const SINK = { flower: 0, filler: 0.08, greenery: 0.1, trailing: 0.05 };
/** Stems are cut level this far below the binding point. */
const CUT_DEPTH = 1.0;
/** Greenery stems end this far past the binding (foliage stems are short). */
const GREENERY_TAIL = 0.3;
/** Greenery ring: degrees beyond the dome rim. */
const RING = [4, 22];
/** Trailing vines leave the rim this many degrees past it. */
const TRAIL_RING = [0, 8];
/** How far beyond the wrap's top edge a vine arches before it hangs. */
const VINE_CLEARANCE = 0.12;
/** Default head radii when the caller has no measured size. */
const DEFAULT_RADIUS = { focal: 0.42, secondary: 0.36, filler: 0.22, greenery: 0.3, trailing: 0.2 };

/**
 * Distance from the binding point up to the dome's centre. With the centre
 * above the binding, rim stems cross at ~30–40° instead of the dome's 60°,
 * as in a real spiral, and splay only moderately below the binding.
 */
const bindingDepth = (domeRadius) => 0.5 + 0.3 * domeRadius;

/**
 * @typedef {object} Placement
 * @property {'flower' | 'filler' | 'greenery' | 'trailing'} kind
 * @property {string} id                 catalog id
 * @property {string} [colorId]          flowers only
 * @property {'focal' | 'secondary' | 'filler' | 'greenery' | 'trailing'} role
 * @property {number} obj                1-based, in entry order: stems, filler, greenery, then trailing
 * @property {number} variant            seeds the recipe's per-flower variation
 * @property {number} radius             head radius used for packing
 * @property {number[]} head             world position of the head (the recipe's origin)
 * @property {number[]} up               unit stem axis, binding → head
 * @property {number} spin               roll about the axis, radians
 * @property {{ m: number[], t: number[] }} xf  recipe space → world
 * @property {number} bindDistance       head → binding point along the axis
 * @property {number} stemLength         head → cut plane along the axis; greenery
 *   and vine stems are short and end GREENERY_TAIL past the binding instead
 * @property {boolean} inDome            true for slots on the dome, false for the greenery ring and vines
 * @property {number[]} [down]           vines: world down in the recipe's frame
 * @property {number} [trail]            vines: how far the trail drops
 * @property {number} [reach]            vines: how far the trail arches out first, to clear the wrap
 *
 * @typedef {object} Layout
 * @property {number} layoutVersion
 * @property {number[]} binding
 * @property {{ center: number[], radius: number, thetaMax: number }} dome
 * @property {number} cutY
 * @property {number} wobbleScale        multiply recipe stem wobble by this
 * @property {{ waist: { y: number, r: number }, top: { y: number, r: number }, bottom: { y: number, r: number } }} wrapFrame
 * @property {Placement[]} placements    sorted by obj
 */

/**
 * @param {import('./schema.js').Bouquet} bouquet  already validated
 * @param {object} catalogs
 * @param {{ id: string, role?: string, headRadius?: number }[]} catalogs.flowers
 * @param {{ id: string, kind: string, headRadius?: number }[]} catalogs.extras
 * @param {(kind: string, id: string) => number | undefined} [catalogs.sizes]
 *   overrides the catalogs' headRadius (tests)
 * @returns {Layout}
 */
export function arrange(bouquet, { flowers, extras, sizes = () => undefined }) {
  if (bouquet.layoutVersion !== LAYOUT_VERSION) {
    throw new Error(`layout version ${bouquet.layoutVersion} is not supported`);
  }
  const shape = SHAPES[bouquet.shape];
  if (!shape) throw new Error(`shape "${bouquet.shape}" has no layout`);
  const rng = createRng(`layout${LAYOUT_VERSION}:${bouquet.seed}`);

  // 1. One item per stem, numbered in entry order.
  const items = [];
  const add = (kind, id, role, colorId, entry) => {
    // Head sizes come from the catalog, not from measuring the recipe, so
    // reshaping a flower never moves the heads of a bouquet already sent.
    const listed = (kind === 'flower' ? flowers : extras).find((e) => e.id === id)?.headRadius;
    const radius = sizes(kind, id) ?? listed ?? DEFAULT_RADIUS[role];
    for (let k = 0; k < entry.count; k++) {
      items.push({ kind, id, role, ...(colorId && { colorId }), obj: items.length + 1, radius, entry: entry.key });
    }
  };
  bouquet.stems.forEach((s, i) => {
    const role = flowers.find((f) => f.id === s.flower)?.role === 'focal' ? 'focal' : 'secondary';
    add('flower', s.flower, role, s.color, { count: s.count, key: `s${i}` });
  });
  bouquet.filler.forEach((e, i) => add('filler', e.id, 'filler', null, { count: e.count, key: `f${i}` }));
  bouquet.greenery.forEach((e, i) => add('greenery', e.id, 'greenery', null, { count: e.count, key: `g${i}` }));
  bouquet.trailing.forEach((e, i) => add('trailing', e.id, 'trailing', null, { count: e.count, key: `t${i}` }));
  // Vines draw from their own stream, so adding one never moves a flower.
  const trng = createRng(`layout${LAYOUT_VERSION}:${bouquet.seed}:trailing`);
  for (const it of items) it.variant = (it.kind === 'trailing' ? trng : rng).int(0, 0xffff);

  // 2. Slot order: focal flowers innermost, then secondary, filler and the
  //    inside share of greenery spread evenly through the rest.
  const byRole = (role) => interleave(groupBy(items.filter((it) => it.role === role), (it) => it.entry));
  const greenery = byRole('greenery');
  const inside = Math.floor(greenery.length * shape.greeneryInside);
  const slotted = [
    ...byRole('focal'),
    ...interleave([byRole('secondary'), byRole('filler'), greenery.slice(0, inside)]),
  ];
  const ring = greenery.slice(inside);

  // 3. Dome sized so the heads cover PACKING of its cap.
  const area = slotted.reduce((s, it) => s + Math.PI * it.radius ** 2, 0);
  const capPerR2 = 2 * Math.PI * (1 - Math.cos(shape.thetaMax));
  const domeRadius = Math.max(MIN_DOME, Math.sqrt(area / PACKING / capPerR2));
  const center = [0, bindingDepth(domeRadius), 0];
  const onDome = (theta, phi, r) => [
    center[0] + r * Math.sin(theta) * Math.sin(phi),
    center[1] + r * Math.cos(theta),
    center[2] + r * Math.sin(theta) * Math.cos(phi),
  ];

  // 4. Equal-area phyllotaxis: each slot sits at the middle of its own share
  //    of the cap's area, so big and small heads both get room. Then a short
  //    relaxation pushes apart any heads that mixed sizes left too close.
  const phase = rng.range(0, Math.PI * 2);
  let used = 0;
  const dirs = slotted.map((it, i) => {
    const a = Math.PI * it.radius ** 2;
    const f = (used + a / 2) / area;
    used += a;
    const theta = clamp(Math.acos(1 - f * (1 - Math.cos(shape.thetaMax))) + rng.jitter(2 * DEG), 0, shape.thetaMax);
    const phi = phase + i * GOLDEN + rng.jitter(0.15);
    it.rho = domeRadius + rng.jitter(0.05) - SINK[it.kind];
    return [Math.sin(theta) * Math.sin(phi), Math.cos(theta), Math.sin(theta) * Math.cos(phi)];
  });
  relax(dirs, slotted.map((it) => it.rho), slotted.map((it) => it.radius), shape.thetaMax);
  slotted.forEach((it, i) => {
    it.head = dirs[i].map((d, a) => center[a] + d * it.rho);
    it.inDome = true;
    delete it.rho;
  });

  // 5. Remaining greenery: a ring just beyond the rim, leaning outward.
  const ringPhase = rng.range(0, Math.PI * 2);
  ring.forEach((it, j) => {
    const theta = shape.thetaMax + rng.range(RING[0], RING[1]) * DEG;
    const phi = ringPhase + (j / ring.length) * Math.PI * 2 + rng.jitter(0.2);
    it.head = onDome(theta, phi, domeRadius - SINK.greenery);
    it.inDome = false;
  });

  // 5b. Trailing vines leave the rim across the front, under the bow, and
  //     spread evenly over the arc so their trails don't bunch.
  const vines = interleave(groupBy(items.filter((it) => it.kind === 'trailing'), (it) => it.entry));
  vines.forEach((it, j) => {
    const theta = shape.thetaMax + trng.range(TRAIL_RING[0], TRAIL_RING[1]) * DEG;
    const across = vines.length === 1 ? 0 : (j / (vines.length - 1)) * 2 - 1; // −1 … 1
    const phi = shape.arc * across + trng.jitter(0.12);
    it.head = onDome(theta, phi, domeRadius - SINK.trailing);
    it.inDome = false;
    it.trail = shape.trail * (1 - shape.taper * across * across) * (1 + trng.jitter(0.25));
  });

  // 6. Axes, spin, transforms and stem lengths, in obj order.
  const placements = items.map(({ entry, ...it }) => {
    const up = normalize(it.head);
    const spin = (it.kind === 'trailing' ? trng : rng).range(0, Math.PI * 2);
    const m = mat3Mul(alignY(up), rotY(spin));
    return {
      ...it,
      up,
      spin,
      xf: { m, t: [...it.head] },
      bindDistance: Math.hypot(...it.head),
      stemLength: it.kind === 'greenery' || it.kind === 'trailing'
        ? Math.hypot(...it.head) + GREENERY_TAIL
        : (it.head[1] + CUT_DEPTH) / up[1],
      // World down (0, −1, 0) in recipe space is Mᵀ·(0, −1, 0): minus m's middle row.
      ...(it.kind === 'trailing' && { down: [-m[3], -m[4], -m[5]] }),
    };
  });

  // Vines arch out past the paper's top edge before they hang, so they drape
  // over the wrap instead of hanging inside it.
  const frame = wrapFrame(placements, center, domeRadius, shape.thetaMax);
  for (const p of placements) {
    if (p.kind === 'trailing') p.reach = Math.max(0, frame.top.r - Math.hypot(p.head[0], p.head[2])) + VINE_CLEARANCE;
  }

  return {
    layoutVersion: LAYOUT_VERSION,
    binding: [0, 0, 0],
    dome: { center, radius: domeRadius, thetaMax: shape.thetaMax },
    cutY: -CUT_DEPTH,
    wobbleScale: clamp(1.15 - (bouquet.stems.reduce((s, e) => s + e.count, 0)) / 45, 0.5, 1),
    wrapFrame: frame,
    placements,
  };
}

/**
 * Hourglass outline for the wrap: gathered at the binding (where the ribbon
 * goes), flaring up to just under the rim heads and down past the stems'
 * splay, so no stem pokes through the paper. B1.4's wrap reads this.
 */
function wrapFrame(placements, center, domeRadius, thetaMax) {
  const lean = (p) => Math.atan2(Math.hypot(p.up[0], p.up[2]), p.up[1]);
  const domeLean = Math.max(...placements.filter((p) => p.inDome).map(lean));
  // Only stems that reach the cut line decide how wide the skirt must be.
  const longLean = Math.max(...placements.filter((p) => p.kind !== 'greenery' && p.kind !== 'trailing').map(lean));
  // Up to just under the rim heads, so the paper frames the bouquet.
  const topY = 0.85 * (center[1] + domeRadius * Math.cos(thetaMax));
  const bottomY = -0.55;
  return {
    waist: { y: 0, r: 0.13 },
    top: { y: topY, r: topY * Math.tan(domeLean) * 1.2 + 0.05 },
    bottom: { y: bottomY, r: -bottomY * Math.tan(longLean) * 1.15 + 0.1 },
  };
}

/** Heads closer than this × (r_i + r_j) are pushed apart. */
const SEPARATION = 0.9;
const RELAX_ITERATIONS = 60;

/**
 * Pushes overlapping heads apart along the dome, in place. `dirs` are unit
 * directions from the dome centre, `rho` each head's distance from it.
 * Moves are tangential, and directions are kept inside the cap, so heads
 * stay on the dome. Fixed iteration count and order: deterministic.
 */
function relax(dirs, rho, radius, thetaMax) {
  const n = dirs.length;
  const cosMax = Math.cos(thetaMax);
  for (let iter = 0; iter < RELAX_ITERATIONS; iter++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = dirs[i].map((v) => v * rho[i]);
        const b = dirs[j].map((v) => v * rho[j]);
        const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const dist = Math.hypot(...d) || 1e-9;
        const want = SEPARATION * (radius[i] + radius[j]);
        if (dist >= want) continue;
        moved = true;
        // Each head moves half the overlap, the smaller head a little more.
        const share = radius[j] / (radius[i] + radius[j]);
        const push = (want - dist) / dist;
        for (let k = 0; k < 3; k++) {
          dirs[i][k] -= (d[k] * push * share) / rho[i];
          dirs[j][k] += (d[k] * push * (1 - share)) / rho[j];
        }
        dirs[i] = keepInCap(normalize(dirs[i]), cosMax);
        dirs[j] = keepInCap(normalize(dirs[j]), cosMax);
      }
    }
    if (!moved) break;
  }
}

/** Pulls a unit direction back to the cap's rim if it went past it. */
function keepInCap(dir, cosMax) {
  if (dir[1] >= cosMax) return dir;
  const h = Math.hypot(dir[0], dir[2]) || 1;
  const s = Math.sqrt(1 - cosMax * cosMax);
  return [(dir[0] / h) * s, cosMax, (dir[2] / h) * s];
}

/** Groups in first-seen order. */
function groupBy(list, key) {
  const groups = new Map();
  for (const it of list) {
    const k = key(it);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(it);
  }
  return [...groups.values()];
}

/**
 * Merges lists so each is spread evenly through the result (Bresenham-style):
 * at every step, take from the list furthest behind its fair share.
 */
function interleave(lists) {
  const total = lists.reduce((s, l) => s + l.length, 0);
  const taken = lists.map(() => 0);
  const out = [];
  for (let k = 0; k < total; k++) {
    let best = -1, bestLag = -Infinity;
    lists.forEach((l, i) => {
      if (taken[i] >= l.length) return;
      const lag = ((k + 1) * l.length) / total - taken[i];
      if (lag > bestLag + 1e-12) { best = i; bestLag = lag; }
    });
    out.push(lists[best][taken[best]++]);
  }
  return out;
}
