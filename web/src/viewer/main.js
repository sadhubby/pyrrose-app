// Recipient page: opens the bouquet carried in the link's fragment
// (`/b/#1.<data>`). A card first ("A bouquet from Sam"), then the bouquet
// assembles stem by stem, then it turns and the note appears beside it.
// States on main[data-state]: loading → card → assembling → bouquet, or problem.
// Contract: docs/architecture/bouquet-viewer.md.
import catalog from '../catalog/flowers.json';
import extrasCatalog from '../catalog/extras.json';
import { assemblyPlan, revealAt } from '../bouquet/assemble.js';
import { buildBouquet } from '../bouquet/build.js';
import { createCamera } from '../engine/math.js';
import { paperOf } from '../engine/paper.js';
import { RAMPS } from '../engine/raster.js';
import { decodeBouquet } from '../share/link.js';
import { createAsciiView } from '../ui/asciiCanvas.js';
import { applyPaper } from '../ui/paper.js';
import { describeBouquet } from '../creator/rules.js';
import { cardTitle, hideCard, showCard } from './reveal.js';
import { hasNote, loadPlayer, showNote } from './note.js';
import { createStrip } from './strip.js';

const catalogs = { flowers: catalog.flowers, extras: extrasCatalog.extras };
const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
const main = /** @type {HTMLElement} */ (document.querySelector('.viewer'));
const canvas = /** @type {HTMLCanvasElement} */ ($('ascii'));
const card = $('card');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const strip = createStrip({
  strip: $('strip'), note: $('note'), hint: $('hint'), live: $('strip-live'), a11yList: $('groups-a11y'),
});

/** @type {ReturnType<typeof createAsciiView> | null} */
let view = null;
let bouquet = null;
let level = 1;
let loading = 0;
let frame = 0;
/** The paper on show: the sender's choice, or the reader's for this visit (never stored). */
let paper = 'night';
/** Ends the running assembly early (a tap), or null when none is running. */
let finishNow = null;

const sceneAt = (detail) => buildBouquet(bouquet, catalogs, { detail });
const setState = (s) => { main.dataset.state = s; };
const paperInputs = /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll('#paper input'));

/** Puts the page, the card and the bouquet on `next`. */
function setPaper(next) {
  paper = next;
  applyPaper(paper);
  view?.setPaper(paper);
  for (const input of paperInputs) input.checked = input.value === paper;
}
for (const input of paperInputs) input.onchange = () => setPaper(input.value === 'cream' ? 'cream' : 'night');

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

/** During the assembly a tap skips to the end; afterwards it selects a flower. */
function onTap(hit, group) {
  if (main.dataset.state === 'assembling') finishNow?.();
  else if (main.dataset.state === 'bouquet') strip.onTap(hit, group);
}
function onHover(hit, group) {
  if (main.dataset.state === 'bouquet') strip.onHover(hit, group);
}

function stopAssembly() {
  cancelAnimationFrame(frame);
  finishNow = null;
  if (view) {
    view.setReveal(null);
    view.lock(false);
    // A flower picked from the screen-reader list during the assembly stays held.
    view.hold(strip.selected >= 0);
  }
}

function showProblem(reason) {
  // No bouquet, so no sender's paper: night, as if the page had just opened.
  setPaper('night');
  hideCard(card);
  setState('problem');
  $('problem').hidden = false;
  $('problem-reason').textContent = reason;
  document.title = 'Pyrrose · a bouquet link';
}

/** Turns the decoded bouquet into the view, then assembles it (or not, with reduced motion). */
function openBouquet(scene, plan) {
  if (!view) {
    view = createAsciiView(canvas, {
      ...scene,
      camera: createCamera({ yaw: 0.6, pitch: 0.42 }),
      ramp: RAMPS.classic,
      paper,
      detail: level,
      detailSource: sceneAt,
      onTap,
      onHover,
      onStats(s) { level = s.detail; },
    });
    strip.attach(view);
    window.__pyrrose = { view, strip };
  }
  const assemble = !reducedMotion.matches;
  // The reveal goes in before the first frame, so the whole bouquet never flashes.
  const reveal = revealAt(plan, 0);
  view.setReveal(assemble ? reveal : null);
  view.setLabels(strip.setBouquet(scene.objects), { draw: false });
  view.setScene(scene, { reset: true, detail: level, source: sceneAt });
  canvas.setAttribute('aria-label', `A bouquet: ${describeBouquet(bouquet, catalogs)}. Drag to turn it.`);
  // The note takes its space now (invisible until 'bouquet'), so the canvas
  // doesn't shrink and the bouquet doesn't jump when it fades in.
  showNote($('note'), bouquet);
  // With nothing to show beside it, phones give the bouquet more room.
  if (hasNote(bouquet)) delete main.dataset.note;
  else main.dataset.note = 'none';

  const finish = () => {
    stopAssembly();
    setState('bouquet');
    loadPlayer($('note'), bouquet.song);
    strip.showHint();
    canvas.focus({ preventScroll: true });
  };
  if (!assemble) {
    finish();
    return;
  }
  setState('assembling');
  view.hold(true);
  view.lock(true);
  finishNow = finish;
  const t0 = performance.now();
  const step = (now) => {
    const t = (now - t0) / 1000;
    if (t >= plan.duration) {
      finish();
      return;
    }
    view.setReveal(revealAt(plan, t, reveal));
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}

async function load() {
  const ticket = ++loading;
  stopAssembly();
  const r = await decodeBouquet(location.hash, catalogs);
  if (ticket !== loading) return; // a newer link arrived while this one decoded
  if (!r.ok) {
    showProblem(r.reason);
    return;
  }
  bouquet = r.bouquet;
  // Each bouquet opens on the paper its sender chose, card included.
  setPaper(paperOf(bouquet));
  $('problem').hidden = true;
  $('note').hidden = true;
  setState('card');
  document.title = cardTitle(bouquet.note?.from);
  const opened = showCard(card, { from: bouquet.note?.from });
  // Build while the card is up, so opening it is instant.
  await nextFrame();
  if (ticket !== loading) return;
  const scene = sceneAt(level);
  const plan = assemblyPlan(scene);
  await opened;
  if (ticket !== loading) return;
  openBouquet(scene, plan);
}

window.addEventListener('hashchange', load);
load();
