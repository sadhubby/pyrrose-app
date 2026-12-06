// Waxflower (Chamelaucium uncinatum): woody sprigs that branch at the top,
// with fine needle leaves and clusters of small, waxy five-petal flowers,
// pale pink around a deeper centre. Pinker and more open than baby's breath.
// Like baby's breath, the spray is built upright from the origin and set onto
// the stem.
import { DEG, add, alignY, normalize, scale } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { composeXf, sphere, surface, transformRange, tube } from '../engine/sample.js';
import { GOLDEN, PART, growDirection, naturalStem, placement, ringSteps, sheet, stemWobble, steps } from '../flowers/parts.js';

export const PAL = Object.freeze({ petal: 1, centre: 2, bud: 3, needle: 4, stem: 5 });

const RADIUS = 0.013;
const BRANCH_R = 0.006;
const PETAL = 0.022;

export function waxflowerPalette() {
  const p = [];
  p[PAL.petal] = [244, 196, 210];
  p[PAL.centre] = [196, 92, 120]; // the deeper, nectar-rich centre
  p[PAL.bud] = [226, 150, 172];
  p[PAL.needle] = [96, 132, 88];
  p[PAL.stem] = [124, 96, 78]; // woody
  return p;
}

/** @param {import('../engine/sample.js').Cloud} cloud @param {import('../flowers/parts.js').RecipeOptions} [o] */
export function buildWaxflower(cloud, {
  detail = 1, obj = 0, variant = obj, stem: stemOpts = {}, length = 3, bindAt, wobbleScale = 1,
} = {}) {
  const rng = createRng(`waxflower:${variant}`);
  const fine = detail * 2; // tiny parts sample finer, so lower detail still saves points
  const stemTag = { pal: PAL.stem, part: PART.stem, obj };
  const petalTag = { pal: PAL.petal, part: PART.petal, obj };
  const petal = sheet({ length: PETAL, width: PETAL * 0.9, widestAt: 0.6, fullness: 0.85, cup: 0.3 });

  const floret = (at, dir) => {
    const xf = { m: alignY(normalize(dir)), t: at };
    const turn = rng.range(0, 72) * DEG;
    for (let k = 0; k < 5; k++) {
      const px = composeXf(xf, placement({ yaw: turn + k * 72 * DEG, tilt: (70 + rng.jitter(8)) * DEG, r0: 0.003 }));
      surface(cloud, petal, steps(PETAL, fine), steps(PETAL, fine), petalTag, px);
    }
    sphere(cloud, [0, 0.003, 0], 0.008, steps(0.02, fine), { pal: PAL.centre, part: PART.center, obj }, xf);
  };
  const cluster = (at, out) => {
    const n = rng.int(3, 6);
    for (let k = 0; k < n; k++) {
      const a = rng.range(0, Math.PI * 2);
      const dir = normalize(add(add(scale(out, 0.6), [0, 1, 0]), [Math.sin(a) * 0.7, 0, Math.cos(a) * 0.7]));
      const end = add(at, scale(dir, 0.03 * (1 + rng.jitter(0.3))));
      tube(cloud, (u) => add(at, scale(add(end, scale(at, -1)), u)), () => 0.003, steps(0.03, fine), 5, stemTag);
      if (rng.next() < 0.2) sphere(cloud, end, 0.01, steps(0.03, fine), { pal: PAL.bud, part: PART.petal, obj });
      else floret(end, dir);
    }
  };
  const needles = (from, dir, len) => {
    const n = Math.round(len / 0.035);
    for (let k = 1; k < n; k++) {
      const at = add(from, scale(dir, (len * k) / n));
      const yaw = k * GOLDEN + rng.jitter(0.4);
      const d = normalize(add(scale(dir, 0.6), growDirection(yaw, 80 * DEG)));
      const l = 0.03 * (1 + rng.jitter(0.2));
      tube(cloud, (u) => add(at, scale(d, l * u)), (u) => 0.0035 * (1 - 0.7 * u), steps(l, fine), 5, { pal: PAL.needle, part: PART.leaf, obj });
    }
  };

  // The spray, upright around +y from the origin: branches with needles,
  // a cluster at each tip and one partway along.
  const branches = rng.int(4, 6);
  for (let i = 0; i < branches; i++) {
    const yaw = i * GOLDEN + rng.jitter(0.3);
    const dir = growDirection(yaw, rng.range(12, 50) * DEG);
    const len = rng.range(0.2, 0.34);
    const end = add([0, 0, 0], scale(dir, len));
    tube(cloud, (u) => scale(dir, len * u), (u) => BRANCH_R * (1 - 0.4 * u), steps(len, detail), ringSteps(BRANCH_R, detail), stemTag);
    needles([0, 0, 0], dir, len);
    const out = [Math.sin(yaw), 0, Math.cos(yaw)];
    cluster(end, out);
    if (rng.next() < 0.6) cluster(scale(dir, len * rng.range(0.5, 0.7)), out);
  }
  const headEnd = cloud.n;

  const bendUntil = bindAt ? Math.min(1, bindAt / length) : 1;
  const stem = naturalStem({
    top: 0, bottom: -length, radius: RADIUS, rng, bendUntil,
    wobble: stemWobble(stemOpts.wobble ?? 0.1, length * bendUntil, wobbleScale),
    nod: (stemOpts.nod ?? 8) * DEG,
  });
  transformRange(cloud, 0, headEnd, stem.headXf);
  tube(cloud, stem.curve, stem.radius, steps(length, detail), ringSteps(RADIUS, detail), stemTag);
}
