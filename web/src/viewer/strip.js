// The recipient page's flowers: no labels over the bouquet; tapping a flower
// highlights its group, holds the turning and shows its name and meaning in
// a strip where the note was. Tapping empty space (or close) brings the note
// back. Also the one-time hint and the list for screen readers.
// Contract: docs/architecture/bouquet-viewer.md.
import { groupObjects } from '../bouquet/groups.js';

/** Hover highlights only where there is a real hover (a mouse or trackpad). */
const canHover = window.matchMedia('(hover: hover)');

/**
 * @param {{ strip: HTMLElement, note: HTMLElement, hint: HTMLElement, live: HTMLElement, a11yList: HTMLElement }} o
 */
export function createStrip({ strip, note, hint, live, a11yList }) {
  /** @type {ReturnType<typeof import('../ui/asciiCanvas.js').createAsciiView> | null} */
  let view = null;
  /** @type {import('../bouquet/groups.js').LabelGroup[]} */
  let groups = [];
  let objects = [];
  let selected = -1;
  let hovered = -1;
  let hintDone = false;
  const part = (id) => strip.querySelector(`#${id}`);

  function select(index) {
    const g = groups[index];
    if (!g) return clear();
    selected = index;
    hovered = -1;
    view?.setHighlight(index);
    view?.hold(true);
    const name = g.objs.length > 1 ? `${g.name} ×${g.objs.length}` : g.name;
    // With a colour meaning, the flower's own meaning follows it: "Rose: Love and devotion".
    const first = objects.find((o) => o.obj === g.objs[0]);
    const general = g.colorMeaning && first?.meaning ? `${first.name}: ${first.meaning}` : '';
    part('strip-name').textContent = name;
    part('strip-sci').textContent = g.scientificName ?? '';
    part('strip-meaning').textContent = g.meaning;
    part('strip-general').textContent = general;
    strip.hidden = false;
    note.classList.add('away');
    live.textContent = `${name}. ${g.meaning}.`;
    if (!hintDone) {
      hintDone = true;
      hint.hidden = true;
    }
  }

  function clear() {
    const had = selected >= 0;
    selected = -1;
    strip.hidden = true;
    note.classList.remove('away');
    view?.setHighlight(-1);
    if (had) view?.hold(false);
  }

  part('strip-close').onclick = clear;

  return {
    /** @param {ReturnType<typeof import('../ui/asciiCanvas.js').createAsciiView>} v */
    attach(v) { view = v; },
    /**
     * A new bouquet: clears any selection and the hint, fills the screen-reader list.
     * @returns {import('../bouquet/groups.js').LabelGroup[]} the groups, for view.setLabels
     */
    setBouquet(next) {
      clear();
      objects = next;
      groups = groupObjects(next);
      hovered = -1;
      hintDone = false;
      hint.hidden = true;
      live.textContent = '';
      a11yList.replaceChildren(...groups.map((g) => {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = `${g.name} — ${g.meaning}`;
        b.onclick = () => select(g.index);
        li.append(b);
        return li;
      }));
      return groups;
    },
    onTap(_hit, group) {
      if (group >= 0) select(group);
      else clear();
    },
    onHover(_hit, group) {
      if (!canHover.matches || selected >= 0 || group === hovered) return;
      hovered = group;
      view?.setHighlight(group);
    },
    /** Shows "tap a flower to see what it means" until the first selection. */
    showHint() {
      if (!hintDone) hint.hidden = false;
    },
    clear,
    /** The selected group, or -1. */
    get selected() { return selected; },
  };
}
