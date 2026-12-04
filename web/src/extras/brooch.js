// Brooch: a vintage cluster pinned at the front of the binding, in the
// middle of the bow if there is one. A scalloped gold plate holds a large
// faceted crystal, a ring of small crystals alternating with seed pearls,
// and a beaded rim. Facets snap the crystals' normals to flat faces, so as
// the bouquet turns they flash between light and dark. Seeded.
import { DEG, add, normalize, scale } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { pushPoint, sphere, surface } from '../engine/sample.js';
import { PART, steps } from '../flowers/parts.js';
import { knotFront, ribbonRadius } from './ribbon.js';

export const PAL = Object.freeze({ metal: 1, crystal: 2, pearl: 3 });

const PLATE = 0.092;
const GEM = 0.04;

export function broochPalette() {
  const p = [];
  p[PAL.metal] = [212, 176, 98];
  p[PAL.crystal] = [234, 240, 252];
  p[PAL.pearl] = [238, 230, 214];
  return p;
}

/**
 * A faceted dome on the plate (z up out of it): points on a sphere cap,
 * each with the normal of the facet it falls in.
 */
function gem(cloud, at, radius, facets, detail, tag, xf) {
  const n = Math.max(4, steps(radius * 2, detail * 2));
  const ring = facets * 2;
  for (let i = 0; i <= n; i++) {
    const th = (i / n) * 80 * DEG;                       // 0 = top of the stone
    const k = Math.min(2, Math.floor(th / (28 * DEG)));  // table, crown, girdle
    const thFacet = k === 0 ? 0 : (k + 0.5) * 28 * DEG;
    const m = Math.max(1, Math.round(ring * Math.sin(th)) + 4);
    for (let j = 0; j < m; j++) {
      const ph = (j / m) * Math.PI * 2;
      const phFacet = (Math.floor((ph / (Math.PI * 2)) * facets) + 0.5) * (Math.PI * 2 / facets) + k * (Math.PI / facets);
      const dir = [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)];
      const nrm = k === 0 ? [0, 0, 1] : [Math.sin(thFacet) * Math.cos(phFacet), Math.sin(thFacet) * Math.sin(phFacet), Math.cos(thFacet)];
      pushPoint(cloud, add(at, scale(dir, radius)), normalize(nrm), tag, xf);
    }
  }
}

/**
 * @param {import('../engine/sample.js').Cloud} cloud
 * @param {{ detail?: number, obj?: number, variant?: number,
 *   frame: import('../bouquet/arrange.js').Layout['wrapFrame'],
 *   params: { id: string, wrapped?: boolean, ribbon?: string } }} o
 */
export function buildBrooch(cloud, { detail = 1, obj = 0, variant = 0, frame, params }) {
  const rng = createRng(`brooch:${variant}`);
  const ribbon = { id: params.ribbon ?? 'satin', wrapped: params.wrapped !== false };
  const z = params.ribbon === 'none' ? ribbonRadius(frame, 0, ribbon) + 0.004 : knotFront(frame, ribbon) - 0.012;
  // Facing forward and tipped up a little, so it reads from a standing view.
  const tip = 12 * DEG, spin = rng.range(0, Math.PI * 2);
  const c = Math.cos(tip), s = Math.sin(tip);
  const xf = { m: [1, 0, 0, 0, c, s, 0, -s, c], t: [0, 0.01, z] };
  const metal = { pal: PAL.metal, part: PART.accent, obj };
  const crystal = { pal: PAL.crystal, part: PART.accent, obj };
  const pearl = { pal: PAL.pearl, part: PART.accent, obj };

  // Scalloped, gently domed plate.
  const lobes = 12;
  surface(cloud, (u, v) => {
    const a = v * Math.PI * 2;
    const r = u * PLATE * (1 + 0.07 * Math.cos(lobes * a + spin));
    return [r * Math.cos(a), r * Math.sin(a), 0.014 * (1 - u * u)];
  }, steps(PLATE, detail * 1.5), steps(2 * Math.PI * PLATE, detail * 1.5), metal, xf);

  // The centre stone, then small crystals alternating with seed pearls.
  gem(cloud, [0, 0, 0.006], GEM, 8, detail, crystal, xf);
  const around = 8;
  for (let k = 0; k < around; k++) {
    const a = spin + (k / around) * Math.PI * 2;
    const at = [0.062 * Math.cos(a), 0.062 * Math.sin(a), 0.01];
    if (k % 2) sphere(cloud, at, 0.013, Math.max(4, steps(0.04, detail * 1.5)), pearl, xf);
    else gem(cloud, at, 0.017, 6, detail, crystal, xf);
  }
  // A beaded rim of gold.
  const beads = 18;
  for (let k = 0; k < beads; k++) {
    const a = spin + ((k + 0.5) / beads) * Math.PI * 2;
    sphere(cloud, [0.088 * Math.cos(a), 0.088 * Math.sin(a), 0.006], 0.008, 4, metal, xf);
  }
}
