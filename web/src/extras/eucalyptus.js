// Eucalyptus (silver dollar): a bowed stem with opposite pairs of round,
// coin-shaped leaves. Each pair is turned 90° from the one below (decussate),
// and the leaves shrink toward the drooping tip. Silvery blue-green. The tip
// sits above the origin, so the leafy part fills the bouquet's rim.
import { DEG, lerp } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { composeXf, pivotXf, surface, tube } from '../engine/sample.js';
import { PART, naturalStem, placement, ringSteps, sheet, stemWobble, steps } from '../flowers/parts.js';

export const PAL = Object.freeze({ leaf: 1, leafPale: 2, stem: 3 });

const TIP = 0.55;
const RADIUS = 0.018;

export function eucalyptusPalette() {
  const p = [];
  p[PAL.leaf] = [128, 160, 146];
  p[PAL.leafPale] = [160, 186, 172]; // the powdery, silvery leaves
  p[PAL.stem] = [128, 112, 92];
  return p;
}

/** @param {import('../engine/sample.js').Cloud} cloud @param {import('../flowers/parts.js').RecipeOptions} [o] */
export function buildEucalyptus(cloud, {
  detail = 1, obj = 0, variant = obj, stem: stemOpts = {}, length = 3, bindAt, wobbleScale = 1,
} = {}) {
  const rng = createRng(`eucalyptus:${variant}`);
  const stemLen = length + TIP;
  const bendUntil = bindAt ? Math.min(1, (bindAt + TIP) / stemLen) : 1;
  const pairs = rng.int(6, 8);
  const stem = naturalStem({
    top: TIP, bottom: -length, radius: RADIUS, rng, bendUntil,
    wobble: stemWobble(stemOpts.wobble ?? 0.12, stemLen * bendUntil, wobbleScale),
    nod: (stemOpts.nod ?? 20) * DEG,
  });
  const stemTag = { pal: PAL.stem, part: PART.stem, obj };
  tube(cloud, stem.curve, stem.radius, steps(stemLen, detail), ringSteps(RADIUS, detail), stemTag);

  // Leaves from just under the tip down to ~0.5 below the origin (never below the binding).
  const lowest = Math.min(TIP + 0.5, bindAt ? bindAt + TIP - 0.1 : Infinity);
  const spin = rng.range(0, 180) * DEG;
  for (let i = 0; i < pairs; i++) {
    const s = i / (pairs - 1); // 0 at the tip, 1 at the lowest pair
    const t = lerp(0.04, lowest, s) / stemLen;
    const size = lerp(0.09, 0.19, s) * (1 + rng.jitter(0.1));
    const yaw = spin + ((i % 2) * 90 + rng.jitter(10)) * DEG;
    const at = stem.curve(t);
    const onStem = pivotXf(stem.frame(t), at);
    for (const side of [0, 180]) {
      const tilt = (lerp(35, 72, s) + rng.jitter(8)) * DEG;
      const pal = rng.next() < 0.4 ? PAL.leafPale : PAL.leaf;
      const fn = sheet({ length: size, width: size * 0.95, widestAt: 0.5, fullness: 0.45, cup: 0.15, curl: 0.1 });
      const xf = composeXf(onStem, placement({ yaw: yaw + side * DEG, tilt, r0: 0.012, at }));
      surface(cloud, fn, steps(size, detail), steps(size, detail), { pal, part: PART.leaf, obj }, xf);
    }
  }
}
