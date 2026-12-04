// Engine lab: one flower or a preset bouquet, orbitable, with knobs for
// colour, ramp, glyphs and detail. URL: ?flower=&color=&obj=&ramp=soft
// &yaw=&pitch=&dist=&still=1&detail=, ?mode=bouquet&preset=&seed=&shape=
// &wrap=&ribbon=&style=&accents=pearls,brooch for a bouquet (all but preset
// and seed override the preset; an empty accents= means none),
// ?json=1 to open the JSON panel, ?labels=0 to hide the labels, and
// ?fx=-rim,-cavity,-glyphs,-cool to
// switch effects off. The URL follows the controls, so a reload or a shared
// link shows the same thing.
import catalog from '../catalog/flowers.json';
import extrasCatalog from '../catalog/extras.json';
import { buildBouquet } from '../bouquet/build.js';
import { groupObjects } from '../bouquet/groups.js';
import { formatErrors, SHAPES, validateBouquet } from '../bouquet/schema.js';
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
const bouquetControls = $('bouquet-controls');
const jsonPanel = $('json');
const legend = $('legend');
const a11yList = $('groups-a11y');
const card = /** @type {HTMLDialogElement} */ ($('info'));
/** Hover highlights only where there is a real hover (a mouse or trackpad). */
const canHover = window.matchMedia('(hover: hover)');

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
  // Overrides on top of the preset; null keeps the preset's choice.
  shape: params.get('shape'),
  wrap: params.get('wrap'),
  ribbon: params.get('ribbon'),
  style: params.get('style'),
  /** @type {string[] | null} */
  accents: params.has('accents') ? params.get('accents').split(',').filter(Boolean) : null,
  /** @type {ReturnType<typeof validateBouquet> | null} */
  result: null,
  /** @type {object | null} */
  input: null,
  /** @type {import('../bouquet/build.js').BouquetObject[]} */
  objects: [],
  note: '',
  showJson: params.get('json') === '1',
  labels: params.get('labels') !== '0',
  /** @type {import('../bouquet/groups.js').LabelGroup[]} */
  groups: [],
  /** Group shown in the info card, or -1. */
  open: -1,
  hovered: -1,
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

/** The preset with the seed and the lab's overrides applied: what gets validated. */
function bouquetInput() {
  const p = state.preset.bouquet;
  const ribbonId = state.ribbon ?? p.ribbon?.id;
  return {
    ...p,
    ...(state.seed !== null && { seed: state.seed }),
    ...(state.shape && { shape: state.shape }),
    ...(state.wrap && { wrap: { id: state.wrap } }),
    ...((state.ribbon || state.style) && {
      ribbon: ribbonId === 'none' ? { id: 'none' } : { id: ribbonId, style: state.style ?? p.ribbon?.style ?? 'bow' },
    }),
    ...(state.accents && { accents: state.accents }),
  };
}

function bouquetAt(level) {
  state.input = bouquetInput();
  state.result = validateBouquet(state.input, catalogs);
  // An invalid override (say ?shape=cascade) shows its errors in the JSON
  // panel and draws the plain preset instead.
  let bouquet = state.result.bouquet;
  if (!bouquet) {
    const fallback = validateBouquet({ ...state.preset.bouquet, ...(state.seed !== null && { seed: state.seed }) }, catalogs);
    if (!fallback.ok) throw new Error(`preset "${state.preset.id}" is invalid:\n${formatErrors(fallback.errors)}`);
    bouquet = fallback.bouquet;
  }
  const scene = buildBouquet(bouquet, catalogs, { detail: level });
  state.seed = bouquet.seed;
  state.objects = scene.objects;
  const stems = bouquet.stems.reduce((s, e) => s + e.count, 0);
  state.note = `${state.preset.name} · ${bouquet.shape} · ${stems} stems · seed ${state.seed}`
    + (scene.missing.length ? ` · not drawn yet: ${scene.missing.join(', ')}` : '')
    + (state.result.ok ? '' : ' · invalid choice, see json');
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
  onHover(hit, group) {
    statusEl.textContent = hit ? describe(hit) : 'drag to orbit · scroll or pinch to zoom';
    if (!canHover.matches || state.open >= 0 || group === state.hovered) return;
    state.hovered = group;
    view.setHighlight(group);
  },
  onTap(_hit, group) {
    if (group >= 0) openCard(group);
    else if (state.open >= 0) card.close();
  },
  onStats(s) {
    statsEl.textContent = `${s.cols}×${s.rows} · ${(s.points / 1000).toFixed(1)}k pts · `
      + `detail ${s.detail} · render ${s.renderMs.toFixed(1)} ms · draw ${s.drawMs.toFixed(1)} ms · ${Math.round(s.fps)} fps`;
    state.level = s.detail;
    syncLegend();
  },
});
// Labels change the framing (gutters), so set them, then frame the scene.
applyLabels();
view.setScene(first, { reset: true, detail: state.level, source: sceneAt });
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
  applyLabels();
  view.setScene(next, { reset, detail: state.level, source: sceneAt });
  renderControls();
}

// ---- labels, legend and info card -------------------------------------------

/** Label groups for the current bouquet (none in flower mode); closes the card. */
function applyLabels() {
  if (state.open >= 0) card.close();
  state.hovered = -1;
  state.groups = state.mode === 'bouquet' ? groupObjects(state.objects) : [];
  view.setLabels(state.labels && state.groups.length ? state.groups : null);
  const row = (g, tag) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.group = String(g.index);
    b.innerHTML = `${tag ? `<span class="num">${g.index + 1}</span>` : ''}<span class="name"></span> <span class="dim">— <span class="meaning"></span></span>`;
    b.querySelector('.name').textContent = g.name;
    b.querySelector('.meaning').textContent = g.meaning;
    b.onclick = () => openCard(g.index);
    li.append(b);
    return li;
  };
  legend.replaceChildren(...state.groups.map((g) => row(g, true)));
  a11yList.replaceChildren(...state.groups.map((g) => row(g, false)));
  canvas.setAttribute('aria-label', state.groups.length
    ? 'ASCII bouquet; drag to rotate. Its flowers are listed after it.'
    : 'ASCII rendering of a flower; drag to rotate');
  syncLegend();
}

/** Phone legend: shown with markers; rows of groups not on screen are dimmed. */
function syncLegend() {
  const on = view.labelMode === 'markers';
  legend.hidden = !on;
  if (!on) return;
  const shown = new Set();
  const o = view.overlay;
  if (o) for (let i = 0; i < o.group.length; i++) if (o.ch[i] && o.group[i] >= 0) shown.add(o.group[i]);
  for (const b of legend.querySelectorAll('button')) b.classList.toggle('dim', !shown.has(Number(b.dataset.group)));
}

function openCard(group) {
  const g = state.groups[group];
  if (!g) return;
  state.open = group;
  view.setHighlight(group);
  $('info-name').textContent = g.name;
  $('info-sci').textContent = g.scientificName ?? '';
  $('info-sci').hidden = !g.scientificName;
  $('info-meaning').textContent = g.colorMeaning
    ? `${g.colorMeaning} (${g.colorId})` : g.meaning;
  // With a colour meaning, the flower's own meaning follows it: "Rose: Love and devotion".
  const first = state.objects.find((o) => o.obj === g.objs[0]);
  const general = first?.meaning;
  $('info-general').textContent = g.colorMeaning && general ? `${first.name}: ${general}` : '';
  $('info-general').hidden = !(g.colorMeaning && general);
  if (!card.open) card.showModal();
}

card.addEventListener('close', () => {
  state.open = -1;
  state.hovered = -1;
  view.setHighlight(-1);
});
// A click on the transparent backdrop (outside the card's box) closes it.
card.addEventListener('click', (e) => {
  const r = card.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) card.close();
});
$('info-close').onclick = () => card.close();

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
      Object.assign(state, { seed: null, shape: null, wrap: null, ribbon: null, style: null, accents: null });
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
  bouquetControls.hidden = flowerMode;
  jsonPanel.hidden = flowerMode || !state.showJson;
  if (!flowerMode) renderBouquetControls();
  syncUrl();
}

/** A row of toggle buttons; `current` is pressed, and picking one calls `pick`. */
function choices(el, options, current, pick) {
  el.replaceChildren(...options.map(([value, label]) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.setAttribute('aria-pressed', String(value === current));
    b.onclick = () => {
      pick(value);
      refresh();
    };
    return b;
  }));
}

function renderBouquetControls() {
  // Pressed states follow what is drawn: the validated bouquet when valid.
  const shown = state.result?.bouquet ?? state.input;
  const of = (kind) => extrasCatalog.extras.filter((e) => e.kind === kind).map((e) => [e.id, e.name.split(' ')[0].toLowerCase()]);
  choices($('shape'), SHAPES.map((s) => [s, s]), shown.shape, (v) => { state.shape = v; });
  choices($('wrap'), [...of('wrap'), ['none', 'none']], shown.wrap?.id, (v) => { state.wrap = v; });
  choices($('ribbon'), [...of('ribbon'), ['none', 'none']], shown.ribbon?.id, (v) => {
    state.ribbon = v;
    if (v === 'none') state.style = null; // a bare bouquet has no style to keep
  });
  const ribbon = extrasCatalog.extras.find((e) => e.id === shown.ribbon?.id);
  choices($('ribbon-style'), (ribbon?.styles ?? []).map((s) => [s, s]), shown.ribbon?.style, (v) => { state.style = v; });
  // Accents toggle on and off independently; each press adds or removes one.
  const on = shown.accents ?? [];
  $('accents').replaceChildren(...of('accent').map(([id, label]) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.setAttribute('aria-pressed', String(on.includes(id)));
    b.onclick = () => {
      state.accents = on.includes(id) ? on.filter((a) => a !== id) : [...on, id];
      refresh();
    };
    return b;
  }));

  const labelsToggle = $('labels-toggle');
  labelsToggle.setAttribute('aria-pressed', String(state.labels));
  labelsToggle.onclick = () => {
    state.labels = !state.labels;
    refresh();
  };

  const toggle = $('json-toggle');
  toggle.setAttribute('aria-expanded', String(state.showJson));
  toggle.setAttribute('aria-pressed', String(state.showJson));
  const r = state.result;
  $('json-status').textContent = r.ok ? '✓ valid bouquet (validateBouquet)' : `✗ invalid; drawing the preset instead\n${formatErrors(r.errors)}`;
  $('json-status').className = r.ok ? 'ok' : 'bad';
  $('json-text').textContent = JSON.stringify(r.ok ? r.bouquet : state.input, null, 2);
}

/** Mirrors the lab's state into the URL without adding history entries. */
function syncUrl() {
  const url = new URL(location.href);
  const q = url.searchParams;
  for (const k of ['mode', 'flower', 'color', 'obj', 'preset', 'seed', 'shape', 'wrap', 'ribbon', 'style', 'accents', 'labels']) q.delete(k);
  if (state.mode === 'flower') {
    q.set('flower', state.flower.id);
    if (state.colorId) q.set('color', state.colorId);
    if (state.obj !== 1) q.set('obj', String(state.obj));
  } else {
    q.set('mode', 'bouquet');
    q.set('preset', state.preset.id);
    q.set('seed', String(state.seed));
    for (const k of ['shape', 'wrap', 'ribbon', 'style']) if (state[k]) q.set(k, state[k]);
    if (state.accents) q.set('accents', state.accents.join(','));
    if (!state.labels) q.set('labels', '0');
  }
  if (url.href !== location.href) history.replaceState(null, '', url);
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
$('json-toggle').onclick = () => {
  state.showJson = !state.showJson;
  renderControls();
};
copyButton.onclick = async () => {
  await navigator.clipboard.writeText(view.toText());
  copyButton.textContent = 'copied';
  setTimeout(() => { copyButton.textContent = 'copy as text'; }, 1200);
};

renderControls();
