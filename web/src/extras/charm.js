// Charm: a small gold heart locket on a fine chain, hanging from the lower
// edge of the ribbon off to the right of the bow, clear of its tails. It
// rests against the handle as a real one does, so it lies on the flaring
// wrap (or the fan of bare stems) rather than through it. The locket is
// puffed, with a seam around its face. Seeded.
import { add, lerp, normalize, scale } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { pushPoint, surface, surfaceNormal, tube } from '../engine/sample.js';
import { PART, steps } from '../flowers/parts.js';
import { onHandle } from './handle.js';
import { BAND_HALF } from './ribbon.js';

export const PAL = Object.freeze({ gold: 1, chain: 2, seam: 3 });

const SIZE = 0.1;    // half-width of the heart
const THICK = 0.016; // half-thickness at its middle
const DROP = 0.13;   // chain length

export function charmPalette() {
  const p = [];
  p[PAL.gold] = [218, 178, 92];
  p[PAL.chain] = [178, 142, 74];
  p[PAL.seam] = [150, 112, 50];
  return p;
}

/** The heart's outline, t ∈ [0, 1): the notch at the top, the tip at the bottom. */
function outline(t) {
  const a = t * Math.PI * 2;
  const x = Math.sin(a) ** 3;
  const y = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16;
  return [x * SIZE, y * SIZE];
}

/** Its puffed face (side +1) or back (−1); u runs from the middle to the rim. */
const MID = [0, -0.3 * SIZE];
const face = (side) => (u, v) => {
  const [x, y] = outline(v);
  return [lerp(MID[0], x, u), lerp(MID[1], y, u), side * THICK * Math.sqrt(Math.max(0, 1 - u * u * 0.85))];
};

/**
 * @param {import('../engine/sample.js').Cloud} cloud
 * @param {{ detail?: number, obj?: number, variant?: number,
 *   frame: import('../bouquet/arrange.js').Layout['wrapFrame'],
 *   params: { id: string, wrapped?: boolean } }} o
 */
export function buildCharm(cloud, { detail = 1, obj = 0, variant = 0, frame, params }) {
  const rng = createRng(`charm:${variant}`);
  const wrapped = params.wrapped !== false;
  const az = 0.85 + rng.jitter(0.15);
  const top = -BAND_HALF + 0.01, bottom = top - DROP;
  const lift = THICK + 0.006;

  // The chain, lying on the handle from the ribbon's edge to the locket's bail.
  const chain = (t) => onHandle(frame, lerp(top, bottom, t), az, wrapped, 0.006).p;
  tube(cloud, chain, 0.004, steps(DROP, detail * 2), 5, { pal: PAL.chain, part: PART.accent, obj });

  // The locket hangs from the bail, flat against the handle.
  const at = onHandle(frame, bottom, az, wrapped, lift);
  const sway = rng.jitter(10) * Math.PI / 180;
  const across = add(scale(at.across, Math.cos(sway)), scale(at.up, Math.sin(sway)));
  const up = add(scale(at.up, Math.cos(sway)), scale(at.across, -Math.sin(sway)));
  const notch = 5 / 16 * SIZE + 0.012;
  const origin = add(at.p, scale(up, -notch));
  const xf = { m: [across[0], up[0], at.n[0], across[1], up[1], at.n[1], across[2], up[2], at.n[2]], t: origin };

  const gold = { pal: PAL.gold, part: PART.accent, obj };
  const around = steps(4.2 * SIZE, detail * 1.6);
  for (const side of [1, -1]) surface(cloud, face(side), steps(SIZE, detail * 1.6), around, gold, xf);
  // The bail: a small ring at the notch.
  tube(cloud, (t) => [0.009 * Math.sin(t * Math.PI * 2), notch - 0.012 + 0.009 * Math.cos(t * Math.PI * 2), 0],
    0.0035, 8, 5, { pal: PAL.chain, part: PART.accent, obj }, xf);

  // The seam: a darker line just inside the rim on the face.
  const seam = { pal: PAL.seam, part: PART.accent, obj };
  const fn = face(1);
  for (let j = 0; j < around; j++) {
    const v = j / around;
    let n = normalize(surfaceNormal(fn, 0.82, v));
    if (n[2] < 0) n = scale(n, -1);
    pushPoint(cloud, add(fn(0.82, v), scale(n, 0.002)), n, seam, xf);
  }
}
