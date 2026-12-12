// Render-time benchmark: a bouquet-sized load (30 roses on a dome) rendered
// repeatedly into a desktop-sized grid. Run with `npm run bench`.
// `--json` (npm run bench:json) prints one JSON line to stdout,
// {"node":"v24…","cases":[{"label":…,"ms":…},…]}, and the usual lines to
// stderr; scripts/compareBench.js compares two of them.
import { DEG, createCamera, frameDistance } from '../src/engine/math.js';
import { appendCloud, computeBounds, createCloud } from '../src/engine/sample.js';
import { createGrid, render } from '../src/engine/raster.js';
import { GOLDEN, placement } from '../src/flowers/parts.js';
import { buildRose } from '../src/flowers/rose.js';
import { buildBouquet } from '../src/bouquet/build.js';
import { validateBouquet } from '../src/bouquet/schema.js';
import { PRESETS } from '../src/lab/presets.js';
import flowers from '../src/catalog/flowers.json' with { type: 'json' };
import extras from '../src/catalog/extras.json' with { type: 'json' };

const FRAMES = 200;
const STEMS = 30;
const JSON_OUT = process.argv.includes('--json');
/** @type {{ label: string, ms: number }[]} */
const cases = [];
const log = JSON_OUT ? console.error : console.log;

function bouquet(detail) {
  const rose = createCloud();
  buildRose(rose, { detail });
  const all = createCloud(rose.n * STEMS);
  for (let i = 0; i < STEMS; i++) {
    const t = Math.sqrt((i + 0.5) / STEMS);
    appendCloud(all, rose, {
      obj: i,
      xf: placement({ yaw: i * GOLDEN, tilt: t * 50 * DEG, at: [0, 3 - t * 0.6, 0] }),
    });
  }
  return all;
}

function bench(label, cloud, W, H, opts = {}) {
  const grid = createGrid(W, H, 0.55);
  const bounds = computeBounds(cloud);
  const cam = createCamera({ target: bounds.center, pitch: 0.35 });
  cam.distance = frameDistance(bounds, cam.fov, (W * 0.55) / H);
  for (let i = 0; i < 20; i++) render(cloud, cam, grid, opts); // warm-up / JIT
  const t0 = performance.now();
  for (let i = 0; i < FRAMES; i++) {
    cam.yaw = i * 0.03;
    render(cloud, cam, grid, opts);
  }
  const ms = (performance.now() - t0) / FRAMES;
  cases.push({ label, ms: Math.round(ms * 1000) / 1000 });
  log(`${label.padEnd(34)} ${String(cloud.n).padStart(7)} pts  ${W}×${H}  ${ms.toFixed(2)} ms/frame`);
  return ms;
}

log(`node ${process.version}, ${FRAMES} frames each\n`);
const single = createCloud();
buildRose(single);
bench('1 rose, detail 1', single, 140, 46);
bench('30 roses, detail 1', bouquet(1), 140, 46);
bench('30 roses, detail 0.6', bouquet(0.6), 140, 46);
bench('30 roses, detail 0.6 (phone)', bouquet(0.6), 64, 64);

// The real thing: the 30-stem "mixed" preset through schema → arrange → build.
const catalogs = { flowers: flowers.flowers, extras: extras.extras };
const mixed = validateBouquet(PRESETS.find((p) => p.id === 'mixed').bouquet, catalogs).bouquet;
for (const detail of [0.6, 1]) {
  const t0 = performance.now();
  const { cloud } = buildBouquet(mixed, catalogs, { detail });
  const buildMs = performance.now() - t0;
  bench(`mixed preset, detail ${detail}`, cloud, 140, 46);
  log(`${''.padEnd(34)} built in ${buildMs.toFixed(0)} ms`);
  if (detail === 0.6) {
    bench('mixed 0.6, mid-assembly reveal', cloud, 140, 46, { reveal: midReveal(cloud) });
    const whole = midReveal(cloud);
    whole.limit.fill(Infinity);
    bench('mixed 0.6, reveal all (check cost)', cloud, 140, 46, { reveal: whole });
  }
}
if (JSON_OUT) console.log(JSON.stringify({ node: process.version, cases }));

/** Every object on the +y axis, revealed to the middle of its height. */
function midReveal(cloud) {
  let size = 0;
  for (let i = 0; i < cloud.n; i++) size = Math.max(size, cloud.obj[i] + 1);
  const lo = new Float32Array(size).fill(Infinity), hi = new Float32Array(size).fill(-Infinity);
  for (let i = 0; i < cloud.n; i++) {
    const o = cloud.obj[i], y = cloud.pos[i * 3 + 1];
    if (y < lo[o]) lo[o] = y;
    if (y > hi[o]) hi[o] = y;
  }
  const r = { mode: new Uint8Array(size).fill(1), vec: new Float32Array(size * 3), limit: new Float32Array(size) };
  for (let o = 0; o < size; o++) { r.vec[o * 3 + 1] = 1; r.limit[o] = (lo[o] + hi[o]) / 2; }
  return r;
}
