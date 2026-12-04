// The page side of bouquet labels, shared by the lab and the recipient page:
// hover highlight, the info card, the phone legend and the list for screen
// readers. The canvas view draws the labels themselves.
// Contract: docs/architecture/bouquet-labels.md.
import { groupObjects } from '../bouquet/groups.js';

/** Hover highlights only where there is a real hover (a mouse or trackpad). */
const canHover = window.matchMedia('(hover: hover)');

/**
 * Create it, pass its onHover/onTap to createAsciiView, then attach the view.
 * The card holds elements with ids info-name, info-sci, info-meaning,
 * info-general and info-close.
 * @param {{ canvas: HTMLCanvasElement, legend: HTMLElement, a11yList: HTMLElement, card: HTMLDialogElement }} o
 */
export function createLabelsUi({ canvas, legend, a11yList, card }) {
  /** @type {ReturnType<typeof import('./asciiCanvas.js').createAsciiView> | null} */
  let view = null;
  /** @type {import('../bouquet/groups.js').LabelGroup[]} */
  let groups = [];
  let objects = [];
  let open = -1;
  let hovered = -1;
  const part = (id) => card.querySelector(`#${id}`);

  function openCard(group) {
    const g = groups[group];
    if (!g) return;
    open = group;
    view?.setHighlight(group);
    part('info-name').textContent = g.name;
    part('info-sci').textContent = g.scientificName ?? '';
    part('info-sci').hidden = !g.scientificName;
    part('info-meaning').textContent = g.colorMeaning ? `${g.colorMeaning} (${g.colorId})` : g.meaning;
    // With a colour meaning, the flower's own meaning follows it: "Rose: Love and devotion".
    const first = objects.find((o) => o.obj === g.objs[0]);
    const general = g.colorMeaning && first?.meaning ? `${first.name}: ${first.meaning}` : '';
    part('info-general').textContent = general;
    part('info-general').hidden = !general;
    if (!card.open) card.showModal();
  }

  card.addEventListener('close', () => {
    open = -1;
    hovered = -1;
    view?.setHighlight(-1);
  });
  // A click on the transparent backdrop (outside the card's box) closes it.
  card.addEventListener('click', (e) => {
    const r = card.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) card.close();
  });
  part('info-close').onclick = () => card.close();

  function row(g, numbered) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.group = String(g.index);
    b.innerHTML = `${numbered ? `<span class="num">${g.index + 1}</span>` : ''}<span class="name"></span> <span class="dim">— <span class="meaning"></span></span>`;
    b.querySelector('.name').textContent = g.name;
    b.querySelector('.meaning').textContent = g.meaning;
    b.onclick = () => openCard(g.index);
    li.append(b);
    return li;
  }

  /** Phone legend: shown with markers; rows of groups not on screen are dimmed. */
  function sync() {
    const on = view?.labelMode === 'markers';
    legend.hidden = !on;
    if (!on) return;
    const shown = new Set();
    const o = view.overlay;
    if (o) for (let i = 0; i < o.group.length; i++) if (o.ch[i] && o.group[i] >= 0) shown.add(o.group[i]);
    for (const b of legend.querySelectorAll('button')) b.classList.toggle('dim', !shown.has(Number(b.dataset.group)));
  }

  return {
    /** @param {ReturnType<typeof import('./asciiCanvas.js').createAsciiView>} v */
    attach(v) { view = v; },
    /**
     * The bouquet's objects (from buildBouquet), or null for none (a single
     * flower). Closes the card. Set it before setScene: labels change framing.
     */
    setBouquet(next, { labels = true } = {}) {
      if (open >= 0) card.close();
      hovered = -1;
      objects = next ?? [];
      groups = next ? groupObjects(next) : [];
      view?.setLabels(labels && groups.length ? groups : null);
      legend.replaceChildren(...groups.map((g) => row(g, true)));
      a11yList.replaceChildren(...groups.map((g) => row(g, false)));
      canvas.setAttribute('aria-label', groups.length
        ? 'ASCII bouquet; drag to rotate. Its flowers are listed after it.'
        : 'ASCII rendering of a flower; drag to rotate');
      sync();
    },
    onHover(_hit, group) {
      if (!canHover.matches || open >= 0 || group === hovered) return;
      hovered = group;
      view?.setHighlight(group);
    },
    onTap(_hit, group) {
      if (group >= 0) openCard(group);
      else if (open >= 0) card.close();
    },
    sync,
    /** Group shown in the card, or -1. */
    get open() { return open; },
  };
}
