// Rose: 15 petals spiralled at the golden angle. Inner petals stand upright,
// cupped and curled inward into a bud; outer petals leave the hip almost
// sideways and bend back up along their length, so the bloom is a bowl
// rather than a cone, and their rims roll back at the tip. Every petal, the
// bloom's openness and the stem's bends are seeded by obj, so no two roses
// in a bouquet match. The bloom is built upright, then leaned onto the stem.
import { DEG, add, lerp, mat3Apply, normalize, scale } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { composeXf, pivotXf, sphere, surface, transformRange, tube } from '../engine/sample.js';
import {
  GOLDEN, PART, growDirection, midrib, naturalStem, placement, ringSteps, sheet, stemWobble, steps,
} from './parts.js';

/** Palette indices used by this recipe. */
export const PAL = Object.freeze({
  petal: 1, sepal: 3, stem: 4, leaf: 5, petalInner: 6, petalMid: 7, vein: 8,
});

const PETALS = 15;

/** @param {number[]} petalRgb */
export function rosePalette(petalRgb) {
  const p = [];
  p[PAL.petal] = petalRgb;
  // Deeper tones toward the centre make the rings of petals read as rings.
  p[PAL.petalMid] = petalRgb.map((c) => Math.round(c * 0.84));
  p[PAL.petalInner] = petalRgb.map((c) => Math.round(c * 0.66));
  p[PAL.sepal] = [63, 107, 47];
  p[PAL.stem] = [79, 127, 58];
  p[PAL.leaf] = [91, 143, 69];
  p[PAL.vein] = [58, 96, 44];
  return p;
}

/** Stem starts this far below the bloom's origin (under the hip). */
const STEM_TOP = -0.08;

/**
 * @param {import('../engine/sample.js').Cloud} cloud
 * @param {import('./parts.js').RecipeOptions} [o]
 */
export function buildRose(cloud, {
  detail = 1, obj = 0, variant = obj, stem: stemOpts = {}, length = 3, bindAt, wobbleScale = 1,
} = {}) {
  const rng = createRng(`rose:${variant}`);
  const stemLen = length + STEM_TOP;
  // In a bouquet the stem bends only above the binding, and leaves below it are stripped.
  const bendUntil = bindAt ? Math.min(1, (bindAt + STEM_TOP) / stemLen) : 1;
  // Some roses are more open, some closer to a bud.
  const open = 1 + rng.jitter(0.1);

  for (let i = 0; i < PETALS; i++) {
    const t = i / (PETALS - 1);
    const length = lerp(0.4, 0.58, t) * (1 + rng.jitter(0.06));
    const width = lerp(0.28, 0.58, t) * (1 + rng.jitter(0.05));
    const fn = sheet({
      length, width, widestAt: 0.62, fullness: 0.45,
      cup: lerp(0.6, 0.25, t),
      curl: lerp(-0.15, -0.75, t),
      curlPower: 2,
      reflex: t > 0.6 ? lerp(0, 0.9, (t - 0.6) / 0.4) : 0,
      roll: t > 0.45 ? lerp(0, 0.5, (t - 0.45) / 0.55) : 0,
    });
    const xf = placement({
      yaw: i * GOLDEN + rng.jitter(6 * DEG),
      tilt: (lerp(8, 70, t ** 1.2) * open + rng.jitter(4)) * DEG,
      r0: lerp(0.015, 0.06, t),
    });
    const pal = t < 0.3 ? PAL.petalInner : t < 0.65 ? PAL.petalMid : PAL.petal;
    surface(cloud, fn, steps(length, detail), steps(width, detail), { pal, part: PART.petal, obj }, xf);
  }

  // Hip and sepals under the bloom.
  const green = { pal: PAL.sepal, part: PART.sepal, obj };
  sphere(cloud, [0, -0.05, 0], 0.075, steps(0.12, detail), green);
  for (let i = 0; i < 5; i++) {
    const fn = sheet({ length: 0.3, width: 0.08, widestAt: 0.3, curl: 0.12 });
    surface(cloud, fn, steps(0.3, detail), steps(0.08, detail), green,
      placement({ yaw: (i * 72 + 36 + rng.jitter(8)) * DEG, tilt: (112 + rng.jitter(8)) * DEG, r0: 0.05, at: [0, -0.03, 0] }));
  }
  const headEnd = cloud.n;

  // Two or three leaf sprays, alternating sides, in the upper part of the
  // stem (of the part above the binding, in a bouquet).
  const sprays = rng.int(2, 3);
  const leafAt = Array.from({ length: sprays }, (_, i) =>
    (lerp(0.32, 0.68, sprays === 1 ? 0.5 : i / (sprays - 1)) + rng.jitter(0.04)) * bendUntil);

  const stem = naturalStem({
    top: STEM_TOP, bottom: -length, radius: 0.034, rng, bendUntil, nodes: leafAt,
    wobble: stemWobble(stemOpts.wobble ?? 0.11, stemLen * bendUntil, wobbleScale),
    nod: (stemOpts.nod ?? 8) * DEG,
  });
  // The bloom was built upright; lean it the way the top of the stem points.
  transformRange(cloud, 0, headEnd, stem.headXf);

  const stemTag = { pal: PAL.stem, part: PART.stem, obj };
  tube(cloud, stem.curve, stem.radius, steps(stemLen, detail), ringSteps(0.034, detail), stemTag);
  for (const at of [0.22, 0.5, 0.71, 0.86]) {
    thorn(cloud, stem, at + rng.jitter(0.03), rng.range(0, 360) * DEG, detail, stemTag);
  }
  leafAt.forEach((t, i) => {
    const yaw = (40 + i * 175 + rng.jitter(15)) * DEG;
    const droop = rng.jitter(10) * DEG;
    leafSpray(cloud, stem, t, yaw, droop, detail, obj);
  });
}

/** A small hooked cone pointing out and slightly down from the stem at t. */
function thorn(cloud, stem, t, yaw, detail, tag) {
  const at = stem.curve(t);
  const frame = stem.frame(t);
  const out = mat3Apply(frame, [Math.sin(yaw), 0, Math.cos(yaw)]);
  const dir = mat3Apply(frame, normalize([Math.sin(yaw), -0.45, Math.cos(yaw)]));
  const base = add(at, scale(out, stem.radius(t) * 0.85));
  const len = 0.07;
  tube(cloud, (u) => add(base, scale(dir, len * u)), (u) => 0.014 * (1 - u) + 0.001,
    steps(len, detail * 1.5), ringSteps(0.014, detail), tag);
}

/**
 * A petiole with a terminal leaflet and two side leaflets, built as if the
 * stem were upright and then turned with the stem's frame at t.
 */
function leafSpray(cloud, stem, t, yaw, droop, detail, obj) {
  const at = stem.curve(t);
  const onStem = pivotXf(stem.frame(t), at);
  const tilt = 52 * DEG + droop;
  const len = 0.34;
  const dir = growDirection(yaw, tilt);
  const stemTag = { pal: PAL.stem, part: PART.stem, obj };
  tube(cloud, (u) => add(at, scale(dir, len * u)), 0.012, steps(len, detail), ringSteps(0.012, detail), stemTag, onStem);

  const leafTag = { pal: PAL.leaf, part: PART.leaf, obj };
  const veinTag = { pal: PAL.vein, part: PART.leaf, obj };
  const leaflet = (base, yawOff, tiltOff, size) => {
    const length = 0.27 * size;
    const fn = sheet({
      length, width: 0.16 * size, widestAt: 0.45, fullness: 0.6,
      fold: 0.25, curl: 0.06, serration: 0.12, teeth: 7,
    });
    const xf = composeXf(onStem, placement({ yaw: yaw + yawOff, tilt: tilt + tiltOff, at: base }));
    surface(cloud, fn, steps(length, detail), steps(0.16 * size, detail), leafTag, xf);
    midrib(cloud, fn, length, detail, veinTag, xf);
  };
  leaflet(add(at, scale(dir, len)), 0, 8 * DEG, 1);
  leaflet(add(at, scale(dir, len * 0.55)), 62 * DEG, 18 * DEG, 0.85);
  leaflet(add(at, scale(dir, len * 0.55)), -62 * DEG, 18 * DEG, 0.85);
}
