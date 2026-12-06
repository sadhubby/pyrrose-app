// Statice (Limonium sinuatum): a stiff stem that branches at the top into
// winged branches, a narrow wavy green ribbon running along each, ending in
// flat-topped clusters of papery purple florets, each with a tiny white
// centre. Denser and flatter-topped than baby's breath, and purple. Like
// baby's breath, the spray is built upright from the origin and set onto the
// stem.
import { DEG, add, cross, normalize, scale } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { pushPoint, sphere, surface, transformRange, tube } from '../engine/sample.js';
import { GOLDEN, PART, growDirection, naturalStem, ringSteps, stemWobble, steps } from '../flowers/parts.js';

export const PAL = Object.freeze({ floret: 1, floretDeep: 2, centre: 3, wing: 4, stem: 5 });

const RADIUS = 0.014;
const BRANCH_R = 0.007;
const WING = 0.022; // the wing's width
const FLORET = 0.021;

export function staticePalette() {
  const p = [];
  p[PAL.floret] = [160, 108, 214];
  p[PAL.floretDeep] = [118, 78, 170]; // papery calyces vary in depth
  p[PAL.centre] = [246, 244, 236];
  p[PAL.wing] = [108, 140, 92];
  p[PAL.stem] = [104, 134, 88];
  return p;
}

/** @param {import('../engine/sample.js').Cloud} cloud @param {import('../flowers/parts.js').RecipeOptions} [o] */
export function buildStatice(cloud, {
  detail = 1, obj = 0, variant = obj, stem: stemOpts = {}, length = 3, bindAt, wobbleScale = 1,
} = {}) {
  const rng = createRng(`statice:${variant}`);
  const fine = detail * 2; // tiny parts sample finer, so lower detail still saves points
  const stemTag = { pal: PAL.stem, part: PART.stem, obj };

  // A flat-topped cluster of florets around `top`, facing up.
  const cluster = (top) => {
    const n = rng.int(10, 16);
    const spread = 0.085 + rng.jitter(0.01);
    for (let k = 0; k < n; k++) {
      const r = spread * Math.sqrt((k + 0.5) / n);
      const a = k * GOLDEN;
      const c = add(top, [Math.sin(a) * r, -1.2 * r * r + rng.jitter(0.006), Math.cos(a) * r]);
      const pal = rng.next() < 0.35 ? PAL.floretDeep : PAL.floret;
      sphere(cloud, c, FLORET * (1 + rng.jitter(0.15)), steps(0.05, fine), { pal, part: PART.petal, obj });
      pushPoint(cloud, add(c, [0, FLORET * 0.95, 0]), [0, 1, 0], { pal: PAL.centre, part: PART.petal, obj });
    }
  };

  // Winged branches from the origin, each ending in a cluster.
  const branches = rng.int(3, 5);
  for (let i = 0; i < branches; i++) {
    const yaw = i * GOLDEN + rng.jitter(0.3);
    const dir = growDirection(yaw, (i === 0 ? rng.range(0, 10) : rng.range(22, 48)) * DEG);
    const len = rng.range(0.28, 0.4);
    const along = (u) => scale(dir, len * u);
    tube(cloud, along, (u) => BRANCH_R * (1 - 0.3 * u), steps(len, detail), ringSteps(BRANCH_R, detail), stemTag);
    // The wing: a narrow wavy ribbon in the plane across the branch.
    const across = normalize(cross(dir, [Math.cos(yaw), 0, -Math.sin(yaw)]));
    const side = normalize(cross(across, dir));
    surface(cloud, (u, v) => {
      const w = (v - 0.5) * WING * (1 - 0.6 * u);
      const wave = 0.004 * Math.sin(u * 18 + v * 3);
      return add(add(along(u), scale(side, w)), scale(across, wave));
    }, steps(len, detail), steps(WING, fine), { pal: PAL.wing, part: PART.leaf, obj });
    cluster(add(along(1), [0, 0.015, 0]));
  }
  const headEnd = cloud.n;

  const bendUntil = bindAt ? Math.min(1, bindAt / length) : 1;
  const stem = naturalStem({
    top: 0, bottom: -length, radius: RADIUS, rng, bendUntil,
    wobble: stemWobble(stemOpts.wobble ?? 0.06, length * bendUntil, wobbleScale),
    nod: (stemOpts.nod ?? 6) * DEG,
  });
  transformRange(cloud, 0, headEnd, stem.headXf);
  tube(cloud, stem.curve, stem.radius, steps(length, detail), ringSteps(RADIUS, detail), stemTag);
}
