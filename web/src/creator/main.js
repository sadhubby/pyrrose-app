// The creator: a live preview pinned above (or, on wide screens, beside) six
// steps taken one at a time. The draft store is the only state; steps change
// it through store.update and the preview follows.
// Contract: docs/architecture/bouquet-creator.md.
import catalog from '../catalog/flowers.json';
import extrasCatalog from '../catalog/extras.json';
import { buildBouquet } from '../bouquet/build.js';
import { validateBouquet } from '../bouquet/schema.js';
import { createCamera } from '../engine/math.js';
import { RAMPS } from '../engine/raster.js';
import { createAsciiView } from '../ui/asciiCanvas.js';
import { paperOf } from '../engine/paper.js';
import { applyPaper } from '../ui/paper.js';
import { createDraftStore } from './draft.js';
import { blocker, describeBouquet } from './rules.js';
import shape from './steps/shape.js';
import flowers from './steps/flowers.js';
import greenery from './steps/greenery.js';
import finishing from './steps/finishing.js';
import note from './steps/note.js';
import send from './steps/send.js';

/**
 * A step: `render` fills the body once when the step opens and may return a
 * cleanup function; it listens for draft changes itself through ctx.onChange.
 * @typedef {{ id: string, title: string, render: (body: HTMLElement, store: ReturnType<typeof createDraftStore>, ctx: StepContext) => (void | (() => void)) }} Step
 * @typedef {{ catalogs: object, announce: (text: string) => void, onChange: (fn: (draft: object) => void) => void, go: (step: number) => void }} StepContext
 */
/** @type {Step[]} */
const STEPS = [shape, flowers, greenery, finishing, note, send];
/** Wait this long after the last change before rebuilding the preview. */
const REBUILD_MS = 150;

const catalogs = { flowers: catalog.flowers, extras: extrasCatalog.extras };
const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
const canvas = /** @type {HTMLCanvasElement} */ ($('ascii'));
const back = /** @type {HTMLButtonElement} */ ($('back'));
const next = /** @type {HTMLButtonElement} */ ($('next'));

let storage;
try { storage = window.localStorage; } catch { storage = { getItem: () => null, setItem() {} }; }
const store = createDraftStore({ storage, catalogs });
/** The paper the page and preview are on: the draft's choice. */
let paper = paperOf(store.get().bouquet);
applyPaper(paper);
addEventListener('pagehide', () => store.flush());

// ---- preview --------------------------------------------------------------------

/** The last bouquet that validated: what the preview shows. */
let shown = store.get().bouquet;
let level = 0.75;
const sceneAt = (detail) => buildBouquet(shown, catalogs, { detail });

const first = sceneAt(level);
const view = createAsciiView(canvas, {
  ...first,
  camera: createCamera({ yaw: 0.6, pitch: 0.42 }),
  ramp: RAMPS.classic,
  paper,
  detail: level,
  detailSource: sceneAt,
  onStats(s) { level = s.detail; },
});
view.setScene(first, { reset: true, detail: level, source: sceneAt });
/** The distance the current scene was framed at, so a rebuild keeps the zoom. */
let framed = view.camera.distance;

function describePreview() {
  canvas.setAttribute('aria-label', `Your bouquet: ${describeBouquet(shown, catalogs)}. Drag to rotate.`);
}
describePreview();

let rebuildTimer = 0;
function rebuild() {
  const r = validateBouquet(store.get().bouquet, catalogs);
  if (!r.ok) return; // keep the last valid bouquet on screen
  shown = r.bouquet;
  const zoom = view.camera.distance / framed;
  // Re-centre on the new bouquet and keep the sender's angle and zoom.
  view.setScene(sceneAt(level), { reset: true, detail: level, source: sceneAt });
  framed = view.camera.distance;
  view.camera.distance *= zoom;
  view.invalidate();
  describePreview();
}

let lastBouquet = JSON.stringify(store.get().bouquet);
store.subscribe((d) => {
  const json = JSON.stringify(d.bouquet);
  if (json === lastBouquet) return;
  lastBouquet = json;
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(rebuild, REBUILD_MS);
});

// ---- steps ------------------------------------------------------------------------

const title = $('step-title');
const body = $('step-body');
const notice = $('notice');
const dots = $('dots');
let openStep = -1;
let cleanup = [];

const ctx = /** @type {StepContext} */ ({
  catalogs,
  announce(text) { notice.textContent = text; },
  onChange(fn) { cleanup.push(store.subscribe(fn)); },
  go,
});

/** Moves to a step: up to one past the furthest visited, and never past a blocker. */
function go(step) {
  store.update((d) => {
    d.step = step;
    d.visited = Math.max(d.visited, step);
  });
}

function renderNav(d) {
  const block = blocker(STEPS[d.step].id, d.bouquet);
  back.disabled = d.step === 0;
  next.hidden = d.step === STEPS.length - 1;
  next.disabled = Boolean(block);
  next.title = block ?? '';
  dots.replaceChildren(...STEPS.map((s, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', `Step ${i + 1}: ${s.title}`);
    if (i === d.step) b.setAttribute('aria-current', 'step');
    // A dot jumps to any step already reached, unless this step is blocked.
    b.disabled = i > d.visited || (i > d.step && Boolean(block));
    b.onclick = () => go(i);
    li.append(b);
    return li;
  }));
  return block;
}

let lastBlock = null;
function renderStep(d) {
  const block = renderNav(d);
  if (block !== lastBlock) {
    if (block) ctx.announce(block);
    else if (notice.textContent === lastBlock) ctx.announce('');
    lastBlock = block;
  }
  if (d.step === openStep) return;
  const moved = openStep !== -1;
  for (const fn of cleanup.splice(0)) fn();
  openStep = d.step;
  const step = STEPS[d.step];
  $('step-count').textContent = `step ${d.step + 1} of ${STEPS.length}`;
  title.textContent = step.title;
  notice.textContent = block ?? '';
  body.replaceChildren();
  const done = step.render(body, store, ctx);
  if (typeof done === 'function') cleanup.push(done);
  if (moved) title.focus();
}

// ---- paper ------------------------------------------------------------------------

const paperInputs = /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll('#paper input'));
for (const input of paperInputs) {
  input.checked = input.value === paper;
  input.onchange = () => store.update((d) => {
    if (input.value === 'cream') d.bouquet.paper = 'cream';
    else delete d.bouquet.paper;
  });
}
store.subscribe((d) => {
  const next = paperOf(d.bouquet);
  if (next === paper) return;
  paper = next;
  applyPaper(paper);
  view.setPaper(paper);
  for (const input of paperInputs) input.checked = input.value === paper;
  // The shape step drew its thumbnails, and the send step its link and
  // picture, on the old paper: draw them again.
  if (['shape', 'send'].includes(STEPS[d.step].id)) {
    openStep = -1;
    renderStep(d);
  }
});

back.onclick = () => go(store.get().step - 1);
next.onclick = () => go(store.get().step + 1);
store.subscribe(renderStep);
renderStep(store.get());

window.__pyrrose = { view, store };
