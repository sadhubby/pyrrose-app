// Baby's breath (Gypsophila): a thin stem that branches at the top into a
// loose spray, each branch ending in clusters of tiny white florets. The
// spray is built upright and leaned onto the stem, like a flower's bloom.
import { DEG, add, normalize, scale } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { sphere, transformRange, tube } from '../engine/sample.js';
import { GOLDEN, PART, growDirection, naturalStem, ringSteps, stemWobble, steps } from '../flowers/parts.js';

export const PAL = Object.freeze({ floret: 1, bud: 2, stem: 3 });

const BRANCH_R = 0.006;

export function babysBreathPalette() {
  const p = [];
  p[PAL.floret] = [242, 240, 234];
  p[PAL.bud] = [222, 230, 210];
  p[PAL.stem] = [122, 152, 104];
  return p;
}

/** @param {import('../engine/sample.js').Cloud} cloud @param {import('../flowers/parts.js').RecipeOptions} [o] */
export function buildBabysBreath(cloud, {
  detail = 1, obj = 0, variant = obj, stem: stemOpts = {}, length = 3, bindAt, wobbleScale = 1,
} = {}) {
  const rng = createRng(`babys-breath:${variant}`);
  const stemTag = { pal: PAL.stem, part: PART.stem, obj };
  const floretSteps = Math.max(3, steps(0.05, detail));

  const cluster = (at) => {
    const n = rng.int(3, 5);
    for (let k = 0; k < n; k++) {
      const c = add(at, [rng.jitter(0.03), rng.jitter(0.025), rng.jitter(0.03)]);
      const pal = rng.next() < 0.25 ? PAL.bud : PAL.floret;
      sphere(cloud, c, rng.range(0.018, 0.026), floretSteps, { pal, part: PART.petal, obj });
    }
  };
  const branch = (from, dir, len) => {
    const end = add(from, scale(dir, len));
    tube(cloud, (t) => add(from, scale(dir, len * t)), BRANCH_R, steps(len, detail), ringSteps(BRANCH_R, detail), stemTag);
    return end;
  };

  // The spray, upright around +y from the origin.
  const branches = rng.int(4, 6);
  for (let i = 0; i < branches; i++) {
    const yaw = i * GOLDEN + rng.jitter(0.3);
    const dir = growDirection(yaw, rng.range(15, 55) * DEG);
    const end = branch([0, 0, 0], dir, rng.range(0.14, 0.28));
    cluster(end);
    for (let j = 0; j < 2; j++) {
      const mid = add([0, 0, 0], scale(normalize(dir), 0.6 * Math.hypot(...end)));
      const sub = growDirection(yaw + rng.jitter(40 * DEG), rng.range(25, 70) * DEG);
      cluster(branch(mid, sub, rng.range(0.08, 0.14)));
    }
  }
  const headEnd = cloud.n;

  const bendUntil = bindAt ? Math.min(1, bindAt / length) : 1;
  const stem = naturalStem({
    top: 0, bottom: -length, radius: 0.014, rng, bendUntil,
    wobble: stemWobble(stemOpts.wobble ?? 0.08, length * bendUntil, wobbleScale),
    nod: (stemOpts.nod ?? 6) * DEG,
  });
  transformRange(cloud, 0, headEnd, stem.headXf);
  tube(cloud, stem.curve, stem.radius, steps(length, detail), ringSteps(0.014, detail), stemTag);
}
