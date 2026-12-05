// Cherry blossom (Prunus serrulata): a spray, not a single bloom. A thin,
// red-brown twig rises from the flower's origin and forks into side twigs
// that arch outward. Clusters of small five-petal blossoms sit along them on
// short stalks, each petal rounded, a little cupped and notched at the tip,
// around a deeper-pink centre with a few pale stamens. Deeper-pink buds sit
// near the twig tips, with the odd small leaf. Like lavender, the spray grows
// up from the origin, so in a bouquet it rises above the dome. Twigs,
// clusters and buds are seeded per flower.
import { DEG, add, alignY, normalize, scale } from '../engine/math.js';
import { createRng } from '../engine/random.js';
import { composeXf, pushPoint, sphere, surface, transformRange, tube } from '../engine/sample.js';
import { PART, naturalStem, placement, ringSteps, sheet, stemWobble, steps } from './parts.js';

/** Palette indices used by this recipe. */
export const PAL = Object.freeze({ petal: 1, sepal: 3, stem: 4, leaf: 5, centre: 6, bud: 7, stamen: 8, twig: 9 });

const TWIG = 1.35; // main twig, from the origin up to its tip
const TWIG_RADIUS = 0.014;
const RADIUS = 0.016; // the woody stem below
const PETAL = 0.042;
const RISE = 0.9; // how far a spray in a bouquet turns from its slot toward the sky
const NOTCH = 0.22; // how deep the notch at each petal tip is, as a share of its length

/** @param {number[]} petalRgb */
export function cherryBlossomPalette(petalRgb) {
  const p = [];
  p[PAL.petal] = petalRgb;
  // The centre and buds are deeper, redder takes on the petal colour.
  p[PAL.centre] = [petalRgb[0] * 0.9, petalRgb[1] * 0.55, petalRgb[2] * 0.7].map(Math.round);
  p[PAL.bud] = [petalRgb[0] * 0.92, petalRgb[1] * 0.62, petalRgb[2] * 0.76].map(Math.round);
  p[PAL.stamen] = [242, 218, 150];
  p[PAL.sepal] = [150, 82, 78];
  p[PAL.stem] = [118, 70, 62];
  p[PAL.twig] = [132, 78, 68];
  p[PAL.leaf] = [112, 152, 82];
  return p;
}

/** A rounded, cupped petal with a small notch at the middle of its tip. */
function notchedPetal() {
  const base = sheet({ length: PETAL, width: PETAL * 0.95, widestAt: 0.62, fullness: 0.45, cup: 0.35, curl: 0.12, curlPower: 2 });
  return (u, v) => {
    const p = base(u, v);
    const s = Math.abs((v - 0.5) * 2);
    const dip = NOTCH * PETAL * Math.max(0, 1 - s / 0.35) * u ** 6;
    return [p[0], p[1] - dip, p[2]];
  };
}

/**
 * A twig from `from` along `dir`, drooping toward its tip.
 * @returns {(u: number) => number[]}
 */
function twigCurve(from, dir, len, droop) {
  return (u) => add(add(from, scale(dir, len * u)), [0, -droop * len * u * u, 0]);
}

/** Turns a part built upright on +y to face `dir`, at `at`. */
function facing(dir, at) {
  const d = normalize(dir[1] < -0.85 ? add(dir, [0, 0.4, 0]) : dir);
  return { m: alignY(d), t: at };
}

/** @param {import('../engine/sample.js').Cloud} cloud @param {import('./parts.js').RecipeOptions} [o] */
export function buildCherryBlossom(cloud, {
  detail = 1, obj = 0, variant = obj, stem: stemOpts = {}, length = 3, bindAt, wobbleScale = 1, up,
} = {}) {
  const rng = createRng(`cherryBlossom:${variant}`);
  const fine = detail * 2; // small parts sample finer, so lower detail still saves points
  const twigTag = { pal: PAL.twig, part: PART.stem, obj };
  const petalTag = { pal: PAL.petal, part: PART.petal, obj };
  const budTag = { pal: PAL.bud, part: PART.petal, obj };
  const centreTag = { pal: PAL.centre, part: PART.center, obj };
  const stamenTag = { pal: PAL.stamen, part: PART.center, obj };
  const leafTag = { pal: PAL.leaf, part: PART.leaf, obj };
  const petal = notchedPetal();

  const blossom = (at, dir) => {
    const xf = facing(dir, at);
    const turn = rng.range(0, 72) * DEG;
    for (let k = 0; k < 5; k++) {
      const tilt = (64 + rng.jitter(8)) * DEG;
      const px = composeXf(xf, placement({ yaw: turn + k * 72 * DEG + rng.jitter(5 * DEG), tilt, r0: 0.004 }));
      surface(cloud, petal, steps(PETAL, fine), steps(PETAL, fine), petalTag, px);
    }
    sphere(cloud, [0, 0.004, 0], 0.011, steps(0.03, fine), centreTag, xf);
    for (let k = 0; k < 5; k++) {
      const a = turn + (k + 0.5) * 72 * DEG;
      pushPoint(cloud, [Math.sin(a) * 0.009, 0.016, Math.cos(a) * 0.009], [0, 1, 0], stamenTag, xf);
    }
  };
  const bud = (at, dir) => {
    const len = 0.03 * (1 + rng.jitter(0.15));
    const d = normalize(dir);
    tube(cloud, (u) => add(at, scale(d, len * u)), (u) => 0.011 * Math.sin(Math.PI * (0.1 + 0.85 * u)) ** 0.8,
      steps(len, fine), ringSteps(0.011, fine), budTag);
  };
  // A cluster of 2–4 blossoms (or buds) on short stalks around a point on a twig.
  const cluster = (at, out, n, budShare) => {
    for (let k = 0; k < n; k++) {
      const a = rng.range(0, Math.PI * 2);
      const dir = normalize(add(add(scale(out, 0.9), [0, 0.7, 0]), [Math.sin(a) * 0.8, rng.jitter(0.3), Math.cos(a) * 0.8]));
      const stalk = 0.035 * (1 + rng.jitter(0.3));
      const end = add(at, scale(dir, stalk));
      tube(cloud, (u) => add(at, scale(dir, stalk * u)), () => 0.003, steps(stalk, fine), 5, twigTag);
      if (rng.next() < budShare) bud(end, dir);
      else blossom(end, dir);
    }
  };
  const leaf = (at, dir) => {
    const len = 0.075 * (1 + rng.jitter(0.15));
    const fn = sheet({ length: len, width: len * 0.45, widestAt: 0.45, fullness: 0.8, fold: 0.2, curl: 0.15, serration: 0.08, teeth: 10 });
    surface(cloud, fn, steps(len, fine), steps(len * 0.45, fine), leafTag, facing(dir, at));
  };

  // The main twig leans a little and arches; side twigs fork off it.
  const lean = rng.range(0, Math.PI * 2);
  const mainDir = normalize([Math.sin(lean) * 0.12, 1, Math.cos(lean) * 0.12]);
  const twigs = [{ curve: twigCurve([0, 0, 0], mainDir, TWIG * (1 + rng.jitter(0.08)), 0.06), len: TWIG, out: [0, 0, 0], main: true }];
  const sides = rng.int(2, 3);
  for (let i = 0; i < sides; i++) {
    const at = twigs[0].curve(0.42 + i * 0.14 + rng.jitter(0.04));
    const yaw = lean + Math.PI + (i * 2 * Math.PI) / sides + rng.jitter(0.35); // spread round the main twig
    const out = [Math.sin(yaw), 0, Math.cos(yaw)];
    const dir = normalize(add(scale(out, 0.75 + rng.jitter(0.15)), [0, 1, 0]));
    const len = 0.5 * (1 + rng.jitter(0.15));
    twigs.push({ curve: twigCurve(at, dir, len, 0.28 + rng.jitter(0.08)), len, out, main: false });
  }

  for (const t of twigs) {
    tube(cloud, t.curve, (u) => TWIG_RADIUS * (t.main ? 1 - 0.5 * u : 0.75 - 0.35 * u), steps(t.len, detail), ringSteps(TWIG_RADIUS, detail), twigTag);
    const tip = t.curve(1);
    const tipDir = normalize(add(t.curve(1), scale(t.curve(0.95), -1)));
    // Clusters along the outer part of the twig, buds at its tip.
    const along = t.main ? [0.55, 0.66, 0.76, 0.85, 0.93] : [0.38, 0.56, 0.74, 0.9];
    for (const u of along) {
      const at = t.curve(u + rng.jitter(0.04));
      const out = t.main ? [Math.sin(rng.range(0, 6.3)), 0, Math.cos(rng.range(0, 6.3))] : t.out;
      cluster(at, out, rng.int(2, 3), 0.2);
    }
    bud(tip, add(tipDir, [0, 0.4, 0]));
    if (rng.next() < 0.7) bud(tip, add(tipDir, [rng.jitter(0.6), 0.5, rng.jitter(0.6)]));
    // The odd small leaf near the tip.
    if (!t.main || rng.next() < 0.5) leaf(t.curve(0.82 + rng.jitter(0.05)), add(scale(tipDir, 0.6), add(t.out, [0, 0.3, 0])));
  }
  const headEnd = cloud.n;
  // In a bouquet, a spray on the rim would lean out with its slot; real
  // cherry branches rise, so turn the spray most of the way back to the sky.
  if (up) transformRange(cloud, 0, headEnd, { m: alignY(normalize(add(scale([0, 1, 0], 1 - RISE), scale(up, RISE)))), t: [0, 0, 0] });

  // The woody stem runs from just inside the spray down to the cut.
  const top = 0.04;
  const stemLen = length + top;
  const bendUntil = bindAt ? Math.min(1, (bindAt + top) / stemLen) : 1;
  const stem = naturalStem({
    top, bottom: -length, radius: RADIUS, rng, bendUntil,
    wobble: stemWobble(stemOpts.wobble ?? 0.08, stemLen * bendUntil, wobbleScale),
    nod: (stemOpts.nod ?? 6) * DEG,
  });
  transformRange(cloud, 0, headEnd, stem.headXf);
  tube(cloud, stem.curve, stem.radius, steps(stemLen, detail), ringSteps(RADIUS, detail), { pal: PAL.stem, part: PART.stem, obj });
}
