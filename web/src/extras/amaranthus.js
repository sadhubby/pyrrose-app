// Hanging amaranthus (Amaranthus caudatus, love-lies-bleeding): two or
// three thick, chenille-like tassels of tiny packed flowers that hang
// straight down from the rim and taper to a point, beaded along their
// length, deep burgundy. A couple of broad leaves sit where they leave the
// bouquet. Seeded per stem.
import { add, normalize, scale } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { surface, tube } from '../engine/sample.js';
import { PART, ringSteps, sheet, steps } from '../flowers/parts.js';
import { leafXf, vinePath, vineStem } from './vine.js';

export const PAL = Object.freeze({ tassel: 1, tasselDeep: 2, leaf: 3, stem: 4 });

const RADIUS = 0.018;
const THICK = 0.055;

export function amaranthusPalette() {
  const p = [];
  p[PAL.tassel] = [168, 40, 72];
  p[PAL.tasselDeep] = [128, 28, 56];
  p[PAL.leaf] = [84, 112, 58];
  p[PAL.stem] = [120, 72, 64];
  return p;
}

/**
 * @param {import('../engine/sample.js').Cloud} cloud
 * @param {import('../flowers/parts.js').RecipeOptions & { down?: number[], trail?: number, reach?: number }} [o]
 */
export function buildAmaranthus(cloud, {
  detail = 1, obj = 0, variant = obj, stem: stemOpts = {}, length = 3, bindAt, wobbleScale = 1, down, trail = 1, reach = 0.12,
} = {}) {
  const rng = createRng(`amaranthus:${variant}`);
  const stemTag = { pal: PAL.stem, part: PART.stem, obj };
  const stem = vineStem({ length, bindAt, rng, wobble: stemOpts.wobble ?? 0.08, wobbleScale, radius: RADIUS });
  tube(cloud, stem.curve, stem.radius, steps(length, detail), ringSteps(RADIUS, detail), stemTag);

  // Tassels are heavy: they arch out only a little, then fall almost straight.
  const tassels = rng.int(2, 3);
  for (let k = 0; k < tassels; k++) {
    const main = k === 0;
    const path = vinePath({
      down, rng, reach: main ? reach : reach * 0.75,
      length: trail * (main ? 0.9 : rng.range(0.45, 0.7)),
      start: main ? [0, 0, 0] : [rng.jitter(0.05), -0.02, rng.jitter(0.05)],
    });
    const thick = THICK * (main ? 1 : 0.8);
    const beads = rng.range(26, 34) * path.length;
    // Beaded: the radius ripples along the tassel and tapers to its tip.
    const radius = (t) => thick * (1 - 0.8 * t ** 1.4) * (0.78 + 0.22 * Math.abs(Math.sin(Math.PI * beads * t)));
    const tag = { pal: main ? PAL.tassel : PAL.tasselDeep, part: PART.petal, obj };
    tube(cloud, path.curve, radius, steps(path.length, detail * 1.6), ringSteps(thick, detail), tag);
  }

  // Two broad, pointed leaves where the tassels leave the rim.
  const path = vinePath({ down, rng, length: 0.3, reach: 0.1 });
  for (const s of [-1, 1]) {
    const len = 0.2 * (1 + rng.jitter(0.15));
    const grow = normalize(add(add(scale(path.side, s), scale(path.out, 0.6)), scale(path.down, 0.35)));
    const fn = sheet({ length: len, width: len * 0.5, widestAt: 0.4, fullness: 0.8, fold: 0.2, curl: 0.15 });
    surface(cloud, fn, steps(len, detail), steps(len * 0.5, detail), { pal: PAL.leaf, part: PART.leaf, obj },
      leafXf([0, 0, 0], grow, normalize(add(path.out, scale(path.down, -0.4)))));
  }
}
