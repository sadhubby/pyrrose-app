// Engine lab: one flower, orbitable, with knobs for colour, ramp and detail.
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
const detailInput = /** @type {HTMLInputElement} */ ($('detail'));
const statusEl = $('status');
const statsEl = $('stats');
const copyButton = $('copy');

const params = new URLSearchParams(location.search);
const state = {
  flower: catalog.flowers.find((f) => f.id === params.get('flower')) ?? catalog.flowers[0],
  colorId: params.get('color') ?? '',
  ramp: params.get('ramp') === 'soft' ? 'soft' : 'classic',
  detail: Number(params.get('detail')) || 1,
};
detailInput.value = String(state.detail);

function scene() {
  return buildFlower(state.flower, state.colorId, { detail: state.detail });
}

const first = scene();
state.colorId = first.color.id;
const view = createAsciiView(canvas, {
  ...first,
  camera: createCamera({ yaw: 0.6, pitch: 0.42 }),
  ramp: RAMPS[state.ramp],
  onHover(hit) {
    statusEl.textContent = hit
      ? `${state.flower.name.toLowerCase()} · ${PART_NAMES[hit.part]}`
      : 'drag to orbit · scroll or pinch to zoom';
  },
  onStats(s) {
    statsEl.textContent = `${s.cols}×${s.rows} · ${(s.points / 1000).toFixed(1)}k pts · `
      + `render ${s.renderMs.toFixed(1)} ms · draw ${s.drawMs.toFixed(1)} ms · ${Math.round(s.fps)} fps`;
  },
});
window.__pyrrose = { view, state };

function refresh({ reset = false } = {}) {
  const next = scene();
  state.colorId = next.color.id;
  view.setScene(next, { reset });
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
  $('meaning').textContent = `${state.flower.name} — ${state.flower.meaning}`;
}

rampButton.onclick = () => {
  state.ramp = state.ramp === 'classic' ? 'soft' : 'classic';
  view.setRamp(RAMPS[state.ramp]);
  renderControls();
};
detailInput.oninput = () => {
  state.detail = Number(detailInput.value);
  refresh();
};
copyButton.onclick = async () => {
  await navigator.clipboard.writeText(view.toText());
  copyButton.textContent = 'copied';
  setTimeout(() => { copyButton.textContent = 'copy as text'; }, 1200);
};

renderControls();
