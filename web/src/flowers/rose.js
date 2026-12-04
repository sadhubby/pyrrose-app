// Rose: 15 petals spiralled at the golden angle. Inner petals stand upright,
// cupped and curled inward into a bud; outer petals leave the hip almost
// sideways and bend back up along their length, so the bloom is a bowl
// rather than a cone, and their rims roll back at the tip. Every petal is
// jittered a little (seeded by obj), so no two roses in a bouquet match.
import { DEG, add, lerp, normalize, scale } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { sphere, surface, tube } from '../engine/sample.js';
import {
  GOLDEN, PART, growDirection, midrib, placement, ringSteps, sheet, stemCurve, steps,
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

/** @param {import('../engine/sample.js').Cloud} cloud */
export function buildRose(cloud, { detail = 1, obj = 0 } = {}) {
  const rng = createRng(`rose:${obj}`);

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
      tilt: (lerp(8, 70, t ** 1.2) + rng.jitter(4)) * DEG,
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

  // Stem with a few thorns.
  const stemTag = { pal: PAL.stem, part: PART.stem, obj };
  const stem = stemCurve(-0.08, -3, 0.07, 0.4);
  tube(cloud, stem, 0.032, steps(2.92, detail), ringSteps(0.032, detail), stemTag);
  for (const at of [0.22, 0.5, 0.71, 0.86]) thorn(cloud, stem(at + rng.jitter(0.03)), rng.range(0, 360) * DEG, detail, stemTag);

  // Two leaf sprays: a petiole with a terminal leaflet and two side leaflets.
  leafSpray(cloud, stem(0.38), (40 + rng.jitter(15)) * DEG, detail, obj);
  leafSpray(cloud, stem(0.62), (215 + rng.jitter(15)) * DEG, detail, obj);
}

/** A small hooked cone pointing out and slightly down from the stem. */
function thorn(cloud, at, yaw, detail, tag) {
  const out = [Math.sin(yaw), 0, Math.cos(yaw)];
  const dir = normalize([out[0], -0.45, out[2]]);
  const base = add(at, scale(out, 0.028));
  const len = 0.07;
  tube(cloud, (t) => add(base, scale(dir, len * t)), (t) => 0.014 * (1 - t) + 0.001,
    steps(len, detail * 1.5), ringSteps(0.014, detail), tag);
}

function leafSpray(cloud, at, yaw, detail, obj) {
  const tilt = 52 * DEG;
  const len = 0.34;
  const dir = growDirection(yaw, tilt);
  const stemTag = { pal: PAL.stem, part: PART.stem, obj };
  tube(cloud, (t) => add(at, scale(dir, len * t)), 0.012, steps(len, detail), ringSteps(0.012, detail), stemTag);

  const leafTag = { pal: PAL.leaf, part: PART.leaf, obj };
  const veinTag = { pal: PAL.vein, part: PART.leaf, obj };
  const leaflet = (base, yawOff, tiltOff, size) => {
    const length = 0.27 * size;
    const fn = sheet({
      length, width: 0.16 * size, widestAt: 0.45, fullness: 0.6,
      fold: 0.25, curl: 0.06, serration: 0.12, teeth: 7,
    });
    const xf = placement({ yaw: yaw + yawOff, tilt: tilt + tiltOff, at: base });
    surface(cloud, fn, steps(length, detail), steps(0.16 * size, detail), leafTag, xf);
    midrib(cloud, fn, length, detail, veinTag, xf);
  };
  leaflet(add(at, scale(dir, len)), 0, 8 * DEG, 1);
  leaflet(add(at, scale(dir, len * 0.55)), 62 * DEG, 18 * DEG, 0.85);
  leaflet(add(at, scale(dir, len * 0.55)), -62 * DEG, 18 * DEG, 0.85);
}
