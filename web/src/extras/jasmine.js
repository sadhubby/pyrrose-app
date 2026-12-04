// Jasmine vine (Jasminum polyanthum): a thin, wiry green trail with pairs
// of small pointed leaves, and clusters of white five-petalled stars on
// short tubes, with pink buds still closed among them. Clusters sit at
// every few nodes, more toward the tip. Seeded per stem.
import { DEG, add, cross, lerp, normalize, scale } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { sphere, surface, tube } from '../engine/sample.js';
import { PART, ringSteps, sheet, steps } from '../flowers/parts.js';
import { leafXf, nodesAlong, vinePath, vineStem } from './vine.js';

export const PAL = Object.freeze({ petal: 1, bud: 2, leaf: 3, stem: 4, tube: 5 });

const RADIUS = 0.009;

export function jasminePalette() {
  const p = [];
  p[PAL.petal] = [246, 243, 236];
  p[PAL.tube] = [232, 196, 206];
  p[PAL.bud] = [222, 132, 160];
  p[PAL.leaf] = [70, 120, 60];
  p[PAL.stem] = [92, 128, 70];
  return p;
}

/**
 * @param {import('../engine/sample.js').Cloud} cloud
 * @param {import('../flowers/parts.js').RecipeOptions & { down?: number[], trail?: number, reach?: number }} [o]
 */
export function buildJasmine(cloud, {
  detail = 1, obj = 0, variant = obj, stem: stemOpts = {}, length = 3, bindAt, wobbleScale = 1, down, trail = 1, reach = 0.16,
} = {}) {
  const rng = createRng(`jasmine:${variant}`);
  const stemTag = { pal: PAL.stem, part: PART.stem, obj };
  const stem = vineStem({ length, bindAt, rng, wobble: stemOpts.wobble ?? 0.12, wobbleScale, radius: RADIUS });
  tube(cloud, stem.curve, stem.radius, steps(length, detail), ringSteps(RADIUS, detail), stemTag);

  const path = vinePath({ down, length: trail * (1 + rng.jitter(0.2)), rng, reach });
  tube(cloud, path.curve, (t) => lerp(RADIUS, RADIUS * 0.5, t), steps(path.length, detail), ringSteps(RADIUS, detail), stemTag);

  const leafTag = { pal: PAL.leaf, part: PART.leaf, obj };
  const nodes = nodesAlong(Math.max(4, Math.round(path.length * 11)), rng);
  nodes.forEach((t, i) => {
    const at = path.curve(t);
    const along = path.tangent(t);
    // An opposite pair of leaves, angled forward along the trail.
    for (const s of [-1, 1]) {
      const len = lerp(0.075, 0.045, t) * (1 + rng.jitter(0.15));
      const grow = normalize(add(add(scale(path.side, s), scale(along, 0.7)), scale(path.out, 0.3)));
      const fn = sheet({ length: len, width: len * 0.45, widestAt: 0.4, fullness: 0.85, fold: 0.2, curl: 0.1 });
      surface(cloud, fn, steps(len, detail * 1.5), steps(len * 0.45, detail * 1.5), leafTag,
        leafXf(at, grow, normalize(add(path.out, scale(path.down, -0.4)))));
    }
    // A flower cluster at every third node, and at the tip.
    if (i % 3 === 1 || i === nodes.length - 1) cluster(cloud, path, at, detail, rng, obj);
  });
}

function cluster(cloud, path, at, detail, rng, obj) {
  const petalTag = { pal: PAL.petal, part: PART.petal, obj };
  const tubeTag = { pal: PAL.tube, part: PART.petal, obj };
  const budTag = { pal: PAL.bud, part: PART.petal, obj };
  const flowers = rng.int(2, 4), buds = rng.int(1, 3);
  for (let k = 0; k < flowers + buds; k++) {
    const dir = normalize(add(add(scale(path.out, 0.8), scale(path.side, rng.jitter(0.9))), scale(path.down, rng.range(-0.6, 0.4))));
    const len = 0.04 + rng.range(0, 0.025);
    const tip = add(at, scale(dir, len));
    if (k >= flowers) {
      // A closed pink bud on its tube.
      tube(cloud, (u) => add(at, scale(dir, len * u)), 0.005, steps(len, detail * 2), 5, tubeTag);
      sphere(cloud, tip, 0.011, steps(0.025, detail * 1.5), budTag);
      continue;
    }
    tube(cloud, (u) => add(at, scale(dir, len * u)), 0.005, steps(len, detail * 2), 5, tubeTag);
    // Five flat petals around the tube's mouth, facing along it.
    const face = dir;
    const ref = Math.abs(face[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const e1 = normalize(cross(face, ref));
    const e2 = cross(face, e1);
    const spin = rng.range(0, 72) * DEG;
    for (let p = 0; p < 5; p++) {
      const a = spin + (p * 72) * DEG;
      const grow = add(scale(e1, Math.cos(a)), scale(e2, Math.sin(a)));
      const fn = sheet({ length: 0.04, width: 0.022, widestAt: 0.6, fullness: 0.6, curl: 0.08 });
      surface(cloud, fn, steps(0.04, detail * 2), steps(0.022, detail * 2), petalTag,
        leafXf(add(tip, scale(grow, 0.004)), normalize(add(grow, scale(face, 0.12))), face));
    }
  }
}
