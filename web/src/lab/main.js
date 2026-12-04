// Engine lab: one flower, orbitable, with knobs for colour, ramp, glyphs and
// detail. URL: ?flower=&color=&ramp=soft&yaw=&pitch=&dist=&still=1&detail=
// and ?fx=-rim,-cavity,-glyphs,-cool to switch effects off for comparison.
import catalog from '../catalog/flowers.json';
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
};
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

/** Rebuilds the current flower at a detail level (the view calls this on zoom). */
const sceneAt = (level) => buildFlower(state.flower, state.colorId, { detail: level, obj: state.obj });

const first = sceneAt(state.level);
state.colorId = first.color.id;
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
    statusEl.textContent = hit
      ? `${state.flower.name.toLowerCase()} · ${PART_NAMES[hit.part]}`
      : 'drag to orbit · scroll or pinch to zoom';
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

function refresh({ reset = false } = {}) {
  const next = sceneAt(state.level);
  state.colorId = next.color.id;
  view.setScene(next, { reset, detail: state.level, source: sceneAt });
  renderControls();
}

function renderControls() {
  flowerButtons.replaceChildren(...catalog.flowers.map((f) => {
    const b = document.createElement('button');
    b.textContent = f.name;
    b.setAttribute('aria-pressed', String(f.id === state.flower.id));
    b.onclick = () => {
      state.flower = f;
      state.colorId = '';
      refresh({ reset: true });
    };
    return b;
  }));
  swatches.replaceChildren(...state.flower.colors.map((c) => {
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
  $('vary').textContent = `vary #${state.obj}`;
  $('meaning').textContent = `${state.flower.name} — ${state.flower.meaning}`;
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
  state.obj += 1;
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
