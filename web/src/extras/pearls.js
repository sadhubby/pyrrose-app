// Pearl strand: round, creamy beads strung close. On a wrapped bouquet the
// strand spirals down the handle from just under the ribbon, as on a
// pearl-wrapped bridal handle. Over bare stems, which fan out too fast to
// wind down, it is wound twice around the tie instead. Seeded.
import { lerp } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { sphere } from '../engine/sample.js';
import { PART, steps } from '../flowers/parts.js';
import { handleRadius, onHandle } from './handle.js';
import { BAND_HALF, ribbonRadius } from './ribbon.js';

export const PAL = Object.freeze({ pearl: 1, sheen: 2 });

const BEAD = 0.022;
const GAP = BEAD * 2.25;

export function pearlsPalette() {
  const p = [];
  p[PAL.pearl] = [238, 230, 214];
  p[PAL.sheen] = [226, 222, 232]; // a cooler lustre on some beads
  return p;
}

/**
 * @param {import('../engine/sample.js').Cloud} cloud
 * @param {{ detail?: number, obj?: number, variant?: number,
 *   frame: import('../bouquet/arrange.js').Layout['wrapFrame'],
 *   params: { id: string, wrapped?: boolean, ribbon?: string } }} o
 */
export function buildPearls(cloud, { detail = 1, obj = 0, variant = 0, frame, params }) {
  const rng = createRng(`pearls:${variant}`);
  const wrapped = params.wrapped !== false;
  const start = rng.range(0, Math.PI * 2);

  /** @type {(s: number) => number[]} */
  let curve;
  if (wrapped) {
    const turns = rng.range(2.2, 2.7);
    const top = -BAND_HALF - BEAD * 1.4, bottom = frame.bottom.y * 0.84;
    curve = (s) => onHandle(frame, lerp(top, bottom, s), start + s * turns * Math.PI * 2, true, BEAD).p;
  } else {
    // Bare stems fan out above and below the binding as fast as below it,
    // so the strand rides on the fan, pinched to an hourglass at the tie.
    const ribbon = { id: params.ribbon ?? 'satin', wrapped: false };
    curve = (s) => {
      const y = lerp(0.045, -0.045, s), a = start + s * 2 * Math.PI * 2;
      const r = Math.max(ribbonRadius(frame, y, ribbon), handleRadius(frame, -Math.abs(y), false)) + BEAD + 0.01;
      return [r * Math.sin(a), y, r * Math.cos(a)];
    };
  }

  // Walk the curve and drop a bead every GAP of arc length.
  const fine = 600;
  let prev = curve(0), walked = GAP;
  const beadSteps = Math.max(4, steps(Math.PI * BEAD, detail * 1.5));
  for (let i = 0; i <= fine; i++) {
    const p = curve(i / fine);
    walked += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
    prev = p;
    if (walked < GAP) continue;
    walked = 0;
    const pal = rng.next() < 0.3 ? PAL.sheen : PAL.pearl;
    sphere(cloud, p, BEAD * (1 + rng.jitter(0.06)), beadSteps, { pal, part: PART.accent, obj });
  }
}
