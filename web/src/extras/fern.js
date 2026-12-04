// Leatherleaf fern: a flat, triangular frond. Pairs of serrated leaflets
// stand out from an arching rachis, longest near the base of the frond and
// tiny at its drooping tip. The frond's tip sits above the origin.
import { DEG, lerp } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { composeXf, pivotXf, surface, tube } from '../engine/sample.js';
import { PART, naturalStem, placement, ringSteps, sheet, stemWobble, steps } from '../flowers/parts.js';

export const PAL = Object.freeze({ leaf: 1, leafDark: 2, stem: 3 });

const TIP = 0.65;
const RADIUS = 0.012;

export function fernPalette() {
  const p = [];
  p[PAL.leaf] = [72, 128, 66];
  p[PAL.leafDark] = [58, 106, 54];
  p[PAL.stem] = [92, 124, 70];
  return p;
}

/** @param {import('../engine/sample.js').Cloud} cloud @param {import('../flowers/parts.js').RecipeOptions} [o] */
export function buildFern(cloud, {
  detail = 1, obj = 0, variant = obj, stem: stemOpts = {}, length = 3, bindAt, wobbleScale = 1,
} = {}) {
  const rng = createRng(`fern:${variant}`);
  const stemLen = length + TIP;
  const bendUntil = bindAt ? Math.min(1, (bindAt + TIP) / stemLen) : 1;
  const pairs = rng.int(12, 14);
  const stem = naturalStem({
    top: TIP, bottom: -length, radius: RADIUS, rng, bendUntil,
    wobble: stemWobble(stemOpts.wobble ?? 0.1, stemLen * bendUntil, wobbleScale),
    nod: (stemOpts.nod ?? 28) * DEG,
  });
  tube(cloud, stem.curve, stem.radius, steps(stemLen, detail), ringSteps(RADIUS, detail),
    { pal: PAL.stem, part: PART.stem, obj });

  // The frond: leaflets in one plane, from the tip down ~1 unit.
  const frondBase = Math.min(TIP + 0.35, bindAt ? bindAt + TIP - 0.1 : Infinity);
  const plane = rng.range(0, 180) * DEG;
  for (let i = 0; i < pairs; i++) {
    const s = i / (pairs - 1); // 0 at the tip
    const t = lerp(0.03, frondBase, s) / stemLen;
    const len = (0.05 + 0.25 * s ** 0.8) * (1 + rng.jitter(0.08));
    const at = stem.curve(t);
    const onStem = pivotXf(stem.frame(t), at);
    for (const side of [90, 270]) {
      const fn = sheet({
        length: len, width: len * 0.3, widestAt: 0.35, fullness: 0.7,
        serration: 0.3, teeth: 5, curl: 0.15,
      });
      const xf = composeXf(onStem, placement({
        yaw: plane + (side + rng.jitter(6)) * DEG, tilt: (70 + rng.jitter(6)) * DEG, at,
      }));
      surface(cloud, fn, steps(len, detail), steps(len * 0.3, detail),
        { pal: i % 2 ? PAL.leafDark : PAL.leaf, part: PART.leaf, obj }, xf);
    }
  }
}
