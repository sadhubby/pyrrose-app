// Paper wrap: sheets of kraft or tissue gathered at the binding (where the
// ribbon goes) and flaring up around the bouquet and down past the stems,
// following the layout's hourglass wrapFrame. Pleats fade out toward the
// gathered waist, the top edge rises to a point at each sheet's corner, and
// kraft gets a fine seeded crinkle that shows up in the shading.
import { lerp } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { surface } from '../engine/sample.js';
import { PART, steps } from '../flowers/parts.js';

export const PAL = Object.freeze({ paper: 1 });

const LOOK = {
  kraft: { scale: 1, pleats: 8, pleat: 0.07, crinkle: 0.012, corners: 0.16 },
  // Tissue: a little bigger and softer, more and gentler pleats, barely crinkled.
  tissue: { scale: 1.08, pleats: 11, pleat: 0.05, crinkle: 0.004, corners: 0.2 },
};

/** @param {number[]} [rgb] */
export function wrapPalette(rgb = [200, 162, 122]) {
  const p = [];
  p[PAL.paper] = rgb;
  return p;
}

/**
 * Radius of the wrap's smooth outline at height y (no pleats or crinkle).
 * The ribbon sits on this.
 * @param {import('../bouquet/arrange.js').Layout['wrapFrame']} frame
 */
export function wrapRadius(frame, y, scale = 1, topY = frame.top.y * scale) {
  const { waist, top, bottom } = frame;
  if (y >= 0) return waist.r + (top.r * scale - waist.r) * Math.min(1, y / topY) ** 1.25;
  return waist.r + (bottom.r * scale - waist.r) * Math.min(1, y / bottom.y) ** 1.4;
}

/**
 * @param {import('../engine/sample.js').Cloud} cloud
 * @param {{ detail?: number, obj?: number, variant?: number,
 *   frame: import('../bouquet/arrange.js').Layout['wrapFrame'], params: { id: string } }} o
 */
export function buildWrap(cloud, { detail = 1, obj = 0, variant = 0, frame, params }) {
  const look = LOOK[params.id] ?? LOOK.kraft;
  const rng = createRng(`wrap:${params.id}:${variant}`);
  const sheets = rng.int(4, 5);
  const sheetPhase = rng.range(0, Math.PI * 2);
  const pleatPhase = rng.range(0, Math.PI * 2);
  const ph = Array.from({ length: 3 }, () => rng.range(0, Math.PI * 2));

  const top = frame.top.y * look.scale;
  const bottom = frame.bottom.y * look.scale;
  const topEdge = (phi) => top * (1 + look.corners * Math.abs(Math.cos((sheets * (phi + sheetPhase)) / 2)) ** 4);

  /** The paper between heights `from(φ)` and `to(φ)`. */
  const band = (from, to) => (u, v) => {
    const phi = v * Math.PI * 2;
    const edge = topEdge(phi);
    const y = lerp(from(edge), to(edge), u);
    let r = wrapRadius(frame, y, look.scale, edge);
    // Pleats grow away from the gathered waist.
    const away = y >= 0 ? y / edge : y / bottom;
    r *= 1 + look.pleat * away * Math.sin(look.pleats * phi + pleatPhase);
    // Crinkle: a few crossed waves, fine enough to read as texture.
    r += look.crinkle * (Math.sin(41 * phi + 9 * y + ph[0]) * Math.sin(23 * y + 7 * phi + ph[1])
      + 0.5 * Math.sin(67 * phi + 31 * y + ph[2]));
    return [r * Math.sin(phi), y, r * Math.cos(phi)];
  };
  // Skirt and cone are sampled separately, each around its own widest edge,
  // so the narrow skirt is not sampled as densely as the wide top.
  const tag = { pal: PAL.paper, part: PART.paper, obj };
  const ring = (r) => steps(2 * Math.PI * r * look.scale, detail);
  surface(cloud, band(() => bottom, () => 0), steps(-bottom, detail), ring(frame.bottom.r), tag);
  surface(cloud, band(() => 0, (edge) => edge), steps(top * (1 + look.corners), detail), ring(frame.top.r), tag);
}
