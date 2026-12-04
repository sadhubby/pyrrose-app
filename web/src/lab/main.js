// Engine lab: one flower or a preset bouquet, orbitable, with knobs for
// colour, ramp, glyphs and detail. URL: ?flower=&color=&obj=&ramp=soft
// &yaw=&pitch=&dist=&still=1&detail=, ?mode=bouquet&preset=&seed= for a
// bouquet, and ?fx=-rim,-cavity,-glyphs,-cool to switch effects off.
import catalog from '../catalog/flowers.json';
import extrasCatalog from '../catalog/extras.json';
import { buildBouquet } from '../bouquet/build.js';
import { formatErrors, validateBouquet } from '../bouquet/schema.js';
import { PRESETS } from './presets.js';
import { createCamera } from '../engine/math.js';
import { RAMPS } from '../engine/raster.js';
import { buildFlower, PART_NAMES } from '../flowers/index.js';
import { createAsciiView } from '../ui/asciiCanvas.js';

const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
const canvas = /** @type {HTMLCanvasElement} */ ($('ascii'));
const flowerButtons = $('flowers');
const swatches = $('swatches');
const rampButton = $('ramp');
const glyphButton = $('glyphs');
const detailInput = /** @type {HTMLInputElement} */ ($('detail'));
const statusEl = $('status');
const statsEl = $('stats');
const copyButton = $('copy');

const params = new URLSearchParams(location.search);
const num = (k, d) => (params.has(k) ? Number(params.get(k)) : d);
const state = {
  flower: catalog.flowers.find((f) => f.id === params.get('flower')) ?? catalog.flowers[0],
  colorId: params.get('color') ?? '',
  ramp: params.get('ramp') === 'soft' ? 'soft' : 'classic',
  bias: num('detail', 1),
  level: 1,
  obj: num('obj', 1),
  mode: params.get('mode') === 'bouquet' ? 'bouquet' : 'flower',
  preset: PRESETS.find((p) => p.id === params.get('preset')) ?? PRESETS[0],
  seed: params.has('seed') ? num('seed', 0) : null,
  /** @type {import('../bouquet/build.js').BouquetObject[]} */
  objects: [],
  note: '',
};
const catalogs = { flowers: catalog.flowers, extras: extrasCatalog.extras };
detailInput.value = String(state.bias);

// Effects switched off via ?fx=-rim,-cavity,…
const off = new Set((params.get('fx') ?? '').split(',').map((f) => f.replace(/^-/, '')).filter(Boolean));
const renderOptions = {
  ...(off.has('rim') && { rim: 0 }),
  ...(off.has('cavity') && { cavity: 0 }),
  ...(off.has('glyphs') && { glyphs: false, edges: 0.55 }),
  ...(off.has('cool') && { cool: false }),
};
state.glyphs = !off.has('glyphs');

/** Rebuilds the current scene at a detail level (the view calls this on zoom). */
const sceneAt = (level) => (state.mode === 'bouquet'
  ? bouquetAt(level)
  : buildFlower(state.flower, state.colorId, { detail: level, obj: state.obj }));

function bouquetAt(level) {
  const input = { ...state.preset.bouquet, ...(state.seed !== null && { seed: state.seed }) };
  const result = validateBouquet(input, catalogs);
  if (!result.ok) throw new Error(`preset "${state.preset.id}" is invalid:\n${formatErrors(result.errors)}`);
  const scene = buildBouquet(result.bouquet, catalogs, { detail: level });
  state.seed = result.bouquet.seed;
  state.objects = scene.objects;
  const stems = result.bouquet.stems.reduce((s, e) => s + e.count, 0);
  state.note = `${state.preset.name} · ${stems} stems · seed ${state.seed}`
    + (scene.missing.length ? ` · not drawn yet: ${scene.missing.join(', ')}` : '');
  return scene;
}

const first = sceneAt(state.level);
if (first.color) state.colorId = first.color.id;
const view = createAsciiView(canvas, {
  ...first,
  camera: createCamera({ yaw: num('yaw', 0.6), pitch: num('pitch', 0.42) }),
  ramp: RAMPS[state.ramp],
  still: params.get('still') === '1',
  renderOptions,
  detail: state.level,
  detailSource: sceneAt,
  detailBias: state.bias,
  onHover(hit) {
    statusEl.textContent = hit ? describe(hit) : 'drag to orbit · scroll or pinch to zoom';
  },
  onStats(s) {
    statsEl.textContent = `${s.cols}×${s.rows} · ${(s.points / 1000).toFixed(1)}k pts · `
      + `detail ${s.detail} · render ${s.renderMs.toFixed(1)} ms · draw ${s.drawMs.toFixed(1)} ms · ${Math.round(s.fps)} fps`;
    state.level = s.detail;
  },
});
// ?dist= scales the framed distance (0.5 = twice as close), for repeatable shots.
if (params.has('dist')) {
  view.camera.distance *= num('dist', 1);
  view.invalidate();
}
window.__pyrrose = { view, state };

/** What the pointer is over: a flower's part, or a bouquet's object (a preview of Phase C labels). */
function describe(hit) {
  if (state.mode === 'flower') return `${state.flower.name.toLowerCase()} · ${PART_NAMES[hit.part]}`;
  const o = state.objects.find((x) => x.obj === hit.obj);
  if (!o) return PART_NAMES[hit.part];
  const name = o.colorId ? `${o.name} (${o.colorId})` : o.name;
  return `${name} · ${o.colorMeaning ?? o.meaning ?? o.kind}`;
}

function refresh({ reset = false } = {}) {
  const next = sceneAt(state.level);
  if (next.color) state.colorId = next.color.id;
  view.setScene(next, { reset, detail: state.level, source: sceneAt });
  renderControls();
}

function renderControls() {
  const flowerMode = state.mode === 'flower';
  flowerButtons.replaceChildren(...catalog.flowers.map((f) => {
    const b = document.createElement('button');
    b.textContent = f.name;
    b.setAttribute('aria-pressed', String(flowerMode && f.id === state.flower.id));
    b.onclick = () => {
      state.mode = 'flower';
      state.flower = f;
      state.colorId = '';
      refresh({ reset: true });
    };
    return b;
  }), ...PRESETS.map((p) => {
    const b = document.createElement('button');
    b.textContent = p.name;
    b.title = 'Preset bouquet';
    b.setAttribute('aria-pressed', String(!flowerMode && p.id === state.preset.id));
    b.onclick = () => {
      state.mode = 'bouquet';
      state.preset = p;
      state.seed = null;
      refresh({ reset: true });
    };
    return b;
  }));
  swatches.replaceChildren(...(flowerMode ? state.flower.colors : []).map((c) => {
    const b = document.createElement('button');
    b.className = 'swatch';
    b.style.setProperty('--swatch', c.hex);
    b.title = `${c.id}${c.meaning ? ` — ${c.meaning}` : ''}`;
    b.setAttribute('aria-label', c.id);
    b.setAttribute('aria-pressed', String(c.id === state.colorId));
    b.onclick = () => {
      state.colorId = c.id;
      refresh();
    };
    return b;
  }));
  rampButton.textContent = `ramp: ${state.ramp}`;
  glyphButton.textContent = `glyphs: ${state.glyphs ? 'shape' : 'shade'}`;
  $('vary').textContent = flowerMode ? `vary #${state.obj}` : 'shuffle';
  $('meaning').textContent = flowerMode ? `${state.flower.name} — ${state.flower.meaning}` : state.note;
}

rampButton.onclick = () => {
  state.ramp = state.ramp === 'classic' ? 'soft' : 'classic';
  view.setRamp(RAMPS[state.ramp]);
  renderControls();
};
glyphButton.onclick = () => {
  state.glyphs = !state.glyphs;
  view.setRenderOptions(state.glyphs ? { glyphs: true, edges: 0 } : { glyphs: false, edges: 0.55 });
  renderControls();
};
$('vary').onclick = () => {
  // Flower: the next variant. Bouquet: a new seed, so a new arrangement.
  if (state.mode === 'flower') state.obj += 1;
  else state.seed = (state.seed + 0x9e3779b9) >>> 0;
  refresh();
};
detailInput.oninput = () => {
  state.bias = Number(detailInput.value);
  view.setDetailBias(state.bias);
};
copyButton.onclick = async () => {
  await navigator.clipboard.writeText(view.toText());
  copyButton.textContent = 'copied';
  setTimeout(() => { copyButton.textContent = 'copy as text'; }, 1200);
};

renderControls();
