// Ivy (English): a thin, woody trail that arches over the rim and hangs,
// with alternating five-lobed leaves on short stalks. The leaves are dark,
// glossy green with pale veins, small near the tip and larger toward the
// rim, and turned to face outward as hanging ivy does. Seeded per stem.
import { add, lerp, normalize, scale } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { pushPoint, surface, surfaceNormal, tube } from '../engine/sample.js';
import { PART, ringSteps, steps } from '../flowers/parts.js';
import { leafXf, nodesAlong, vinePath, vineStem } from './vine.js';

export const PAL = Object.freeze({ leaf: 1, leafLight: 2, vein: 3, stem: 4 });

const RADIUS = 0.012;

export function ivyPalette() {
  const p = [];
  p[PAL.leaf] = [50, 96, 52];
  p[PAL.leafLight] = [72, 118, 64];
  p[PAL.vein] = [150, 174, 122];
  p[PAL.stem] = [110, 92, 66];
  return p;
}

/** Five pointed lobes, the top one longest; a notch where the stalk joins. */
export function ivyLeaf(size, cup) {
  return (u, v) => {
    const a = v * Math.PI * 2;
    const lobes = Math.cos(5 * (a - Math.PI / 2));
    const top = Math.max(0, Math.sin(a)) * 0.25; // the middle lobe reaches furthest
    const r = size * (0.62 + 0.3 * Math.sign(lobes) * Math.abs(lobes) ** 1.6 + top);
    const x = u * r * Math.cos(a), y = u * r * Math.sin(a);
    return [x, y + size * 0.75, cup * size * (x * x + y * y) / (size * size)];
  };
}

/**
 * @param {import('../engine/sample.js').Cloud} cloud
 * @param {import('../flowers/parts.js').RecipeOptions & { down?: number[], trail?: number, reach?: number }} [o]
 */
export function buildIvy(cloud, {
  detail = 1, obj = 0, variant = obj, stem: stemOpts = {}, length = 3, bindAt, wobbleScale = 1, down, trail = 1, reach = 0.2,
} = {}) {
  const rng = createRng(`ivy:${variant}`);
  const stemTag = { pal: PAL.stem, part: PART.stem, obj };
  const stem = vineStem({ length, bindAt, rng, wobble: stemOpts.wobble ?? 0.1, wobbleScale, radius: RADIUS });
  tube(cloud, stem.curve, stem.radius, steps(length, detail), ringSteps(RADIUS, detail), stemTag);

  const path = vinePath({ down, length: trail * (1 + rng.jitter(0.15)), rng, reach });
  tube(cloud, path.curve, (t) => lerp(RADIUS, RADIUS * 0.45, t), steps(path.length, detail), ringSteps(RADIUS, detail), stemTag);

  const count = Math.max(4, Math.round(path.length * 13));
  nodesAlong(count, rng).forEach((t, i) => {
    const at = path.curve(t);
    const size = lerp(0.11, 0.055, t) * (1 + rng.jitter(0.15));
    const sideways = (i % 2 ? 1 : -1) * rng.range(0.5, 0.9);
    // A short stalk out to the side and forward, then the leaf hangs from it.
    const stalkDir = normalize(add(add(scale(path.side, sideways), scale(path.out, 0.6)), scale(path.down, 0.2)));
    const stalk = 0.03 + size * 0.3;
    tube(cloud, (u) => add(at, scale(stalkDir, stalk * u)), 0.005, steps(stalk, detail * 2), 5, stemTag);
    const base = add(at, scale(stalkDir, stalk));
    const grow = normalize(add(add(scale(path.down, 0.7), scale(path.side, sideways * 0.5)), scale(path.out, 0.25 + rng.jitter(0.1))));
    const face = normalize(add(path.out, scale(path.down, -0.3)));
    const xf = leafXf(base, grow, face);
    const fn = ivyLeaf(size, rng.range(0.05, 0.2));
    const pal = rng.next() < 0.35 ? PAL.leafLight : PAL.leaf;
    surface(cloud, fn, steps(size, detail * 1.4), steps(size * 5, detail), { pal, part: PART.leaf, obj }, xf);

    // Pale veins from the stalk out to each lobe tip, raised a little.
    const veinTag = { pal: PAL.vein, part: PART.leaf, obj };
    for (let k = 0; k < 5; k++) {
      const v = (90 + k * 72) / 360;
      const n = steps(size, detail * 1.6);
      for (let j = 1; j < n; j++) {
        const u = (j / n) * 0.85;
        let nrm = normalize(surfaceNormal(fn, u, v));
        if (nrm[2] < 0) nrm = scale(nrm, -1);
        pushPoint(cloud, add(fn(u, v), scale(nrm, 0.003)), nrm, veinTag, xf);
      }
    }
  });
}
