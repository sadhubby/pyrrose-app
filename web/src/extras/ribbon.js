// Ribbon over the binding. Satin: a flat band on the wrap with a two-loop
// bow and short tails, or long twisting tails without a bow. Twine: a thin
// cord wound three times, with a small bow of cord. The bow faces +z.
import { add, normalize, scale } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { sphere, surface, tube } from '../engine/sample.js';
import { PART, ringSteps, steps } from '../flowers/parts.js';
import { wrapRadius } from './wrap.js';

export const PAL = Object.freeze({ ribbon: 1, knot: 2 });

const BAND = 0.085;   // half-height of the satin band
const WIDTH = 0.09;   // satin ribbon width in the bow and tails
const CORD = 0.014;   // twine radius
const BARE = 0.06;    // radius around bare stems (no wrap)

/**
 * Radius of the ribbon's centre at height y: on the wrap's outline, or
 * around bare stems. Accents sit on this.
 * @param {import('../bouquet/arrange.js').Layout['wrapFrame']} frame
 * @param {{ id?: string, wrapped?: boolean }} [o]
 */
export function ribbonRadius(frame, y, { id = 'satin', wrapped = true } = {}) {
  return (wrapped === false ? BARE : wrapRadius(frame, y)) + (id === 'twine' ? CORD : 0.012);
}

/** Front of the bow's knot, where a brooch is pinned. */
export function knotFront(frame, o = {}) {
  const twine = o.id === 'twine';
  return ribbonRadius(frame, 0, o) + (twine ? 0.016 + 0.026 : 0.045 + 0.05);
}

/** Half-height of the satin band. */
export const BAND_HALF = BAND;

/** @param {number[]} [rgb] */
export function ribbonPalette(rgb = [227, 133, 156]) {
  const p = [];
  p[PAL.ribbon] = rgb;
  p[PAL.knot] = rgb.map((c) => Math.round(c * 0.84));
  return p;
}

/**
 * @param {import('../engine/sample.js').Cloud} cloud
 * @param {{ detail?: number, obj?: number, variant?: number,
 *   frame: import('../bouquet/arrange.js').Layout['wrapFrame'],
 *   params: { id: string, style?: 'bow' | 'tails', wrapped?: boolean } }} o
 */
export function buildRibbon(cloud, { detail = 1, obj = 0, variant = 0, frame, params }) {
  const rng = createRng(`ribbon:${params.id}:${variant}`);
  const twine = params.id === 'twine';
  const style = params.style ?? 'bow';
  const tag = { pal: PAL.ribbon, part: PART.ribbon, obj };
  const knotTag = { pal: PAL.knot, part: PART.ribbon, obj };
  const radiusAt = (y) => ribbonRadius(frame, y, params);

  // Band or winding.
  if (twine) {
    const turns = 3;
    const helix = (t) => {
      const a = t * turns * Math.PI * 2;
      const y = -0.05 + 0.1 * t;
      const r = radiusAt(y);
      return [r * Math.sin(a), y, r * Math.cos(a)];
    };
    tube(cloud, helix, CORD, steps(turns * 2 * Math.PI * radiusAt(0), detail), ringSteps(CORD, detail), tag);
  } else {
    surface(cloud, (u, v) => {
      const a = v * Math.PI * 2, y = (u - 0.5) * 2 * BAND, r = radiusAt(y);
      return [r * Math.sin(a), y, r * Math.cos(a)];
    }, steps(2 * BAND, detail), steps(2 * Math.PI * radiusAt(BAND), detail), tag);
  }

  // The knot rests on the band rather than sinking into the wrap behind it.
  const knot = [0, 0, radiusAt(0) + (twine ? 0.016 : 0.045)];
  sphere(cloud, knot, twine ? 0.026 : 0.05, Math.max(4, steps(0.1, detail)), knotTag);

  // A strip of ribbon (satin) or a length of cord (twine) along curve(t).
  const strand = (curve, len, across) => {
    if (twine) {
      tube(cloud, curve, CORD, steps(len, detail), ringSteps(CORD, detail), tag);
      return;
    }
    surface(cloud, (u, v) => {
      const p = curve(u), w = across(u);
      return add(p, scale(w, (v - 0.5) * WIDTH));
    }, steps(len, detail), steps(WIDTH, detail), tag);
  };

  // Bow: two loops out to each side, lifted a little, ribbon width front-to-back.
  if (style === 'bow') {
    // About a quarter of a typical bouquet's width across, as on a real bow.
    const a = twine ? 0.13 : 0.19, b = twine ? 0.08 : 0.12;
    for (const side of [-1, 1]) {
      const lift = 0.03 + rng.range(0, 0.03);
      const loop = (t) => {
        const th = t * Math.PI * 2;
        return add(knot, [side * a * (1 - Math.cos(th)), b * Math.sin(th) + lift * (1 - Math.cos(th)), 0.03 * (1 - Math.cos(th))]);
      };
      strand(loop, Math.PI * (a + b), () => [0, 0, 1]);
    }
  }

  // Tails: short under a bow, long and twisting on their own.
  const tailLen = style === 'bow' ? (twine ? 0.4 : 0.5) : 1.15;
  for (const side of [-1, 1]) {
    const spread = rng.range(0.08, 0.14);
    const twist = rng.range(0.8, 1.6);
    const tail = (t) => add(knot, [side * (0.02 + spread * t), -tailLen * t, 0.02 + 0.05 * t]);
    const across = (t) => normalize([Math.cos(side * (0.3 + twist * t)), 0, Math.sin(side * (0.3 + twist * t))]);
    strand(tail, tailLen, across);
  }
}
