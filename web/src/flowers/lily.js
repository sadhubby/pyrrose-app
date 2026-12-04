// Lily (oriental type): six long, pointed tepals, three wider inner ones
// alternating with three narrower outer ones. They rise from a green throat
// as a short trumpet, then open and curl back at the tips. The inner faces
// carry a scatter of raised crimson speckles. Six stamens on long, curving
// filaments end in rust anthers around a longer green pistil. Narrow leaves
// spiral up the stem. Tepals, speckles, openness and the stem are seeded per
// flower.
import { DEG, add, lerp, normalize, scale } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { composeXf, pivotXf, pushPoint, sphere, surface, surfaceNormal, transformRange, tube } from '../engine/sample.js';
import { PART, midrib, naturalStem, placement, ringSteps, sheet, stemWobble, steps } from './parts.js';

/** Palette indices used by this recipe. */
export const PAL = Object.freeze({
  petal: 1, center: 2, sepal: 3, stem: 4, leaf: 5, throat: 6, spot: 7, filament: 8, pistil: 9, vein: 10,
});

const STEM_TOP = -0.02;
const RADIUS = 0.03;
const SPOTS = 26;

/** @param {number[]} petalRgb */
export function lilyPalette(petalRgb) {
  const [r, g, b] = petalRgb;
  const p = [];
  p[PAL.petal] = petalRgb;
  // The throat fades to green; the speckles are a crimson take on the petal.
  p[PAL.throat] = [Math.round(r * 0.55 + 70), Math.round(g * 0.55 + 80), Math.round(b * 0.45 + 30)];
  p[PAL.spot] = [Math.min(255, Math.round(r * 0.5 + 70)), Math.round(g * 0.3), Math.round(b * 0.35 + 20)];
  p[PAL.center] = [176, 84, 38];
  p[PAL.filament] = [206, 214, 160];
  p[PAL.pistil] = [150, 186, 104];
  p[PAL.sepal] = [86, 128, 64];
  p[PAL.stem] = [82, 126, 62];
  p[PAL.leaf] = [72, 120, 58];
  p[PAL.vein] = [56, 96, 46];
  return p;
}

/** @param {import('../engine/sample.js').Cloud} cloud @param {import('./parts.js').RecipeOptions} [o] */
export function buildLily(cloud, {
  detail = 1, obj = 0, variant = obj, stem: stemOpts = {}, length = 3, bindAt, wobbleScale = 1,
} = {}) {
  const rng = createRng(`lily:${variant}`);
  const open = 1 + rng.jitter(0.1);

  for (let i = 0; i < 6; i++) {
    const inner = i % 2 === 0;
    const len = (inner ? 0.5 : 0.48) * (1 + rng.jitter(0.05));
    const width = (inner ? 0.2 : 0.15) * (1 + rng.jitter(0.06));
    const fn = sheet({
      length: len, width, widestAt: 0.38, fullness: 0.85, cup: inner ? 0.45 : 0.3,
      curl: 0.16, curlPower: 3, reflex: 0.95 * open, twist: rng.jitter(0.25),
      ruffle: inner ? 0.1 : 0.04, ruffles: 3,
    });
    const xf = placement({
      yaw: (i * 60 + rng.jitter(5)) * DEG,
      tilt: ((inner ? 30 : 34) * open + rng.jitter(4)) * DEG,
      r0: 0.025,
      at: [0, inner ? 0 : -0.006, 0],
    });
    // The bottom fifth of each tepal is the green throat.
    const throat = (u, v) => fn(u * 0.2, v);
    const blade = (u, v) => fn(0.2 + u * 0.8, v);
    surface(cloud, throat, steps(len * 0.2, detail), steps(width * 0.6, detail), { pal: PAL.throat, part: PART.petal, obj }, xf);
    surface(cloud, blade, steps(len * 0.8, detail), steps(width, detail), { pal: PAL.petal, part: PART.petal, obj }, xf);

    // Raised speckles on the inner face, thickest toward the throat.
    const spot = { pal: PAL.spot, part: PART.petal, obj };
    for (let k = 0; k < SPOTS * (inner ? 1 : 0.7); k++) {
      const u = rng.range(0.18, 0.62), v = 0.5 + rng.jitter(0.32 * (1 - u));
      let n = normalize(surfaceNormal(fn, u, v));
      if (n[2] > 0) n = scale(n, -1); // the face toward the flower's axis
      const at = add(fn(u, v), scale(n, 0.006));
      for (const d of [[0, 0, 0], [0.006, 0, 0], [0, 0.006, 0]]) pushPoint(cloud, add(at, d), n, spot, xf);
    }
  }

  // Six stamens arching out of the throat, then the pistil.
  const filament = { pal: PAL.filament, part: PART.center, obj };
  const anther = { pal: PAL.center, part: PART.center, obj };
  for (let i = 0; i < 6; i++) {
    const yaw = (i * 60 + 30 + rng.jitter(8)) * DEG;
    const out = [Math.sin(yaw), 0, Math.cos(yaw)];
    const reach = 0.17 * (1 + rng.jitter(0.1)), rise = 0.32 * (1 + rng.jitter(0.08));
    const curve = (t) => add([0, rise * t, 0], scale(out, reach * t * t));
    tube(cloud, curve, 0.006, steps(0.38, detail), ringSteps(0.006, detail), filament);
    const tip = curve(1);
    const dir = normalize(add(scale(out, 0.9), [0, -0.3, 0]));
    // The anther hangs across the filament's tip, like a small bar.
    const side = [Math.cos(yaw), 0, -Math.sin(yaw)];
    tube(cloud, (u) => add(tip, add(scale(side, (u - 0.5) * 0.06), scale(dir, 0.005))),
      (u) => 0.013 * Math.sin(Math.PI * (0.1 + 0.8 * u)), steps(0.06, detail * 1.5), ringSteps(0.013, detail), anther);
  }
  const pistil = { pal: PAL.pistil, part: PART.center, obj };
  const style = (t) => [0.03 * t * t, 0.4 * t, 0];
  tube(cloud, style, 0.008, steps(0.4, detail), ringSteps(0.008, detail), pistil);
  sphere(cloud, style(1), 0.02, steps(0.04, detail), pistil);

  // A small green receptacle where the tepals meet.
  sphere(cloud, [0, -0.01, 0], 0.04, steps(0.07, detail), { pal: PAL.sepal, part: PART.sepal, obj });
  const headEnd = cloud.n;

  const stemLen = length + STEM_TOP;
  const bendUntil = bindAt ? Math.min(1, (bindAt + STEM_TOP) / stemLen) : 1;
  // Narrow leaves spiralling up the stem; in a bouquet only the ones above
  // the binding stay.
  const count = rng.int(6, 8);
  const leafAt = Array.from({ length: count }, (_, i) => lerp(0.12, 0.85, i / (count - 1)) + rng.jitter(0.02))
    .filter((t) => t < bendUntil - 0.02);
  const stem = naturalStem({
    top: STEM_TOP, bottom: -length, radius: RADIUS, rng, bendUntil, nodes: leafAt,
    wobble: stemWobble(stemOpts.wobble ?? 0.1, stemLen * bendUntil, wobbleScale),
    nod: (stemOpts.nod ?? 14) * DEG,
  });
  transformRange(cloud, 0, headEnd, stem.headXf);
  tube(cloud, stem.curve, stem.radius, steps(stemLen, detail), ringSteps(RADIUS, detail), { pal: PAL.stem, part: PART.stem, obj });

  const leafTag = { pal: PAL.leaf, part: PART.leaf, obj };
  const veinTag = { pal: PAL.vein, part: PART.leaf, obj };
  leafAt.forEach((t, i) => {
    const len = 0.3 * (1 + rng.jitter(0.12));
    const fn = sheet({ length: len, width: 0.06, widestAt: 0.4, fullness: 0.9, fold: 0.2, curl: 0.2 });
    const at = stem.curve(t);
    const xf = composeXf(pivotXf(stem.frame(t), at), placement({
      yaw: (i * 137.5 + rng.jitter(15)) * DEG, tilt: (34 + rng.jitter(8)) * DEG, at,
    }));
    surface(cloud, fn, steps(len, detail), steps(0.06, detail), leafTag, xf);
    midrib(cloud, fn, len, detail, veinTag, xf);
  });
}
