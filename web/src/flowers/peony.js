// Peony (double, bomb type): a heavy, globular bloom. Seven broad guard
// petals form an open bowl; inside it about thirty smaller, ruffled petals
// curl inward into a crinkled ball that rises above the bowl. The head is
// heavy, so the sturdy stem nods it a little. Dark green leaves are
// compound: a petiole carrying three long, smooth-edged leaflets. Petals,
// openness and the stem are seeded per flower.
import { DEG, add, lerp, scale } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { composeXf, pivotXf, sphere, surface, transformRange, tube } from '../engine/sample.js';
import {
  GOLDEN, PART, growDirection, midrib, naturalStem, placement, ringSteps, sheet, stemWobble, steps,
} from './parts.js';

/** Palette indices used by this recipe. */
export const PAL = Object.freeze({
  petal: 1, sepal: 3, stem: 4, leaf: 5, petalInner: 6, petalMid: 7, vein: 8,
});

const GUARDS = 7;
const INNER = 30;
const STEM_TOP = -0.06;
const RADIUS = 0.042;

/** @param {number[]} petalRgb */
export function peonyPalette(petalRgb) {
  const p = [];
  p[PAL.petal] = petalRgb;
  // The ball is a shade deeper than the guard petals, so the two read apart.
  p[PAL.petalMid] = petalRgb.map((c) => Math.round(c * 0.88));
  p[PAL.petalInner] = petalRgb.map((c) => Math.round(c * 0.76));
  p[PAL.sepal] = [66, 104, 52];
  p[PAL.stem] = [74, 116, 58];
  p[PAL.leaf] = [58, 102, 54];
  p[PAL.vein] = [44, 80, 42];
  return p;
}

/** @param {import('../engine/sample.js').Cloud} cloud @param {import('./parts.js').RecipeOptions} [o] */
export function buildPeony(cloud, {
  detail = 1, obj = 0, variant = obj, stem: stemOpts = {}, length = 3, bindAt, wobbleScale = 1,
} = {}) {
  const rng = createRng(`peony:${variant}`);
  const open = 1 + rng.jitter(0.1);

  // Guard petals: broad, round and deeply cupped, opening into a bowl.
  for (let i = 0; i < GUARDS; i++) {
    const len = 0.44 * (1 + rng.jitter(0.06));
    const width = 0.46 * (1 + rng.jitter(0.06));
    const fn = sheet({
      length: len, width, widestAt: 0.62, fullness: 0.32,
      cup: 0.85, curl: -0.42, curlPower: 2, ruffle: 0.12, ruffles: 4,
    });
    const xf = placement({
      yaw: (i * 360) / GUARDS * DEG + rng.jitter(10 * DEG),
      tilt: (72 * open + rng.jitter(6)) * DEG,
      r0: 0.07,
    });
    surface(cloud, fn, steps(len, detail), steps(width, detail), { pal: PAL.petal, part: PART.petal, obj }, xf);
  }

  // The ball: smaller ruffled petals on a golden spiral, the innermost
  // nearly upright and curled hard inward, the outer ones leaning out.
  for (let i = 0; i < INNER; i++) {
    const t = i / (INNER - 1);
    const len = lerp(0.22, 0.38, t) * (1 + rng.jitter(0.08));
    const width = lerp(0.22, 0.32, t) * (1 + rng.jitter(0.08));
    const fn = sheet({
      length: len, width, widestAt: 0.6, fullness: 0.35,
      cup: lerp(1.0, 0.8, t), curl: lerp(-0.4, -0.95, t), curlPower: 2,
      ruffle: lerp(0.3, 0.2, t), ruffles: 5 + (i % 3),
    });
    const xf = placement({
      yaw: i * GOLDEN + rng.jitter(8 * DEG),
      tilt: (lerp(4, 72, t) * open + rng.jitter(5)) * DEG,
      r0: lerp(0.01, 0.08, t),
      // The middle petals start higher, so the ball domes above the bowl.
      at: [0, lerp(0.24, 0.05, t), 0],
    });
    const pal = t < 0.45 ? PAL.petalInner : PAL.petalMid;
    surface(cloud, fn, steps(len, detail), steps(width, detail), { pal, part: PART.petal, obj }, xf);
  }

  // Receptacle and five short, rounded sepals.
  const green = { pal: PAL.sepal, part: PART.sepal, obj };
  sphere(cloud, [0, -0.03, 0], 0.08, steps(0.13, detail), green);
  for (let i = 0; i < 5; i++) {
    const fn = sheet({ length: 0.16, width: 0.13, widestAt: 0.45, fullness: 0.5, cup: 0.4 });
    surface(cloud, fn, steps(0.16, detail), steps(0.13, detail), green,
      placement({ yaw: (i * 72 + 20 + rng.jitter(10)) * DEG, tilt: (118 + rng.jitter(8)) * DEG, r0: 0.06, at: [0, -0.02, 0] }));
  }
  const headEnd = cloud.n;

  const stemLen = length + STEM_TOP;
  const bendUntil = bindAt ? Math.min(1, (bindAt + STEM_TOP) / stemLen) : 1;
  const leaves = rng.int(2, 3);
  const leafAt = Array.from({ length: leaves }, (_, i) =>
    (lerp(0.3, 0.7, leaves === 1 ? 0.5 : i / (leaves - 1)) + rng.jitter(0.04)) * bendUntil);
  const stem = naturalStem({
    top: STEM_TOP, bottom: -length, radius: RADIUS, rng, bendUntil, nodes: leafAt,
    wobble: stemWobble(stemOpts.wobble ?? 0.09, stemLen * bendUntil, wobbleScale),
    nod: (stemOpts.nod ?? 14) * DEG,
  });
  transformRange(cloud, 0, headEnd, stem.headXf);
  const stemTag = { pal: PAL.stem, part: PART.stem, obj };
  tube(cloud, stem.curve, stem.radius, steps(stemLen, detail), ringSteps(RADIUS, detail), stemTag);

  leafAt.forEach((t, i) => {
    const yaw = (30 + i * 150 + rng.jitter(20)) * DEG;
    compoundLeaf(cloud, stem, t, yaw, rng.jitter(10) * DEG, detail, obj);
  });
}

/** A petiole ending in three long leaflets, fanned out like a hand. */
function compoundLeaf(cloud, stem, t, yaw, droop, detail, obj) {
  const at = stem.curve(t);
  const onStem = pivotXf(stem.frame(t), at);
  const tilt = 50 * DEG + droop;
  const len = 0.22;
  const dir = growDirection(yaw, tilt);
  tube(cloud, (u) => add(at, scale(dir, len * u)), 0.014, steps(len, detail), ringSteps(0.014, detail),
    { pal: PAL.stem, part: PART.stem, obj }, onStem);

  const leafTag = { pal: PAL.leaf, part: PART.leaf, obj };
  const veinTag = { pal: PAL.vein, part: PART.leaf, obj };
  const tip = add(at, scale(dir, len));
  for (const [yawOff, tiltOff, size] of [[0, 14, 1], [48, 24, 0.85], [-48, 24, 0.85]]) {
    const length = 0.4 * size;
    const fn = sheet({ length, width: 0.13 * size, widestAt: 0.45, fullness: 0.8, fold: 0.22, curl: 0.12 });
    const xf = composeXf(onStem, placement({ yaw: yaw + yawOff * DEG, tilt: tilt + tiltOff * DEG, at: tip }));
    surface(cloud, fn, steps(length, detail), steps(0.13 * size, detail), leafTag, xf);
    midrib(cloud, fn, length, detail, veinTag, xf);
  }
}
