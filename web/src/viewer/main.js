// Bare recipient page: opens the bouquet carried in the link's fragment
// (`/b/#1.<data>`), with labels and the info card, the note as plain text
// and a plain song link. Phase F adds the reveal and the styling.
// Contract: docs/architecture/bouquet-creator.md.
import catalog from '../catalog/flowers.json';
import extrasCatalog from '../catalog/extras.json';
import { buildBouquet } from '../bouquet/build.js';
import { createCamera } from '../engine/math.js';
import { RAMPS } from '../engine/raster.js';
import { decodeBouquet } from '../share/link.js';
import { createAsciiView } from '../ui/asciiCanvas.js';
import { createLabelsUi } from '../ui/labelsUi.js';
import { trackUrl } from '../ui/spotify.js';

const catalogs = { flowers: catalog.flowers, extras: extrasCatalog.extras };
const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
const main = /** @type {HTMLElement} */ (document.querySelector('.viewer'));
const canvas = /** @type {HTMLCanvasElement} */ ($('ascii'));

const labelsUi = createLabelsUi({
  canvas,
  legend: $('legend'),
  a11yList: $('groups-a11y'),
  card: /** @type {HTMLDialogElement} */ ($('info')),
});

/** @type {ReturnType<typeof createAsciiView> | null} */
let view = null;
let bouquet = null;
let level = 1;
let loading = 0;

const sceneAt = (detail) => buildBouquet(bouquet, catalogs, { detail });

function showNote(note, song) {
  $('note-to').textContent = note?.to ? `To ${note.to}` : '';
  $('note-message').textContent = note?.message ?? '';
  $('note-from').textContent = note?.from ? `From ${note.from}` : '';
  const link = /** @type {HTMLAnchorElement} */ ($('song'));
  link.hidden = !song;
  if (song) link.href = trackUrl(song.spotifyTrackId);
  $('note').hidden = !note && !song;
}

function showProblem(reason) {
  main.dataset.state = 'problem';
  $('problem').hidden = false;
  $('problem-reason').textContent = reason;
  $('note').hidden = true;
  $('legend').hidden = true;
  labelsUi.setBouquet(null);
}

async function load() {
  const ticket = ++loading;
  const r = await decodeBouquet(location.hash, catalogs);
  if (ticket !== loading) return; // a newer link arrived while this one decoded
  if (!r.ok) {
    showProblem(r.reason);
    return;
  }
  main.dataset.state = 'bouquet';
  $('problem').hidden = true;
  bouquet = r.bouquet;
  const scene = sceneAt(level);
  if (!view) {
    view = createAsciiView(canvas, {
      ...scene,
      camera: createCamera({ yaw: 0.6, pitch: 0.42 }),
      ramp: RAMPS.classic,
      detail: level,
      detailSource: sceneAt,
      onHover: labelsUi.onHover,
      onTap: labelsUi.onTap,
      onStats(s) {
        level = s.detail;
        labelsUi.sync();
      },
    });
    labelsUi.attach(view);
    window.__pyrrose = { view };
  }
  // Labels change the framing (gutters), so set them before the scene.
  labelsUi.setBouquet(scene.objects);
  view.setScene(scene, { reset: true, detail: level, source: sceneAt });
  showNote(bouquet.note, bouquet.song);
}

window.addEventListener('hashchange', load);
load();
