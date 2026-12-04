// Step 3: greenery, filler and trailing vines. Every item is listed with its
// meaning and a count from 0; 0 leaves it out.
import { canAdd, canDecrease, canIncrease, fillerHint, meaningLine } from '../rules.js';
import { redraw, stepper } from './controls.js';

const SECTIONS = [
  { list: 'greenery', title: 'Greenery' },
  { list: 'filler', title: 'Filler' },
  { list: 'trailing', title: 'Trailing vines' },
];

export default {
  id: 'greenery',
  title: 'Greenery and vines',
  /** @type {import('../main.js').Step['render']} */
  render(body, store, ctx) {
    const { catalogs } = ctx;
    const holder = document.createElement('div');
    holder.className = 'sections';
    const hint = document.createElement('p');
    hint.className = 'hint';
    body.append(holder, hint);

    /** Count up or down; 0 removes the entry, the first up adds it. */
    function step(list, id, delta) {
      store.update((d) => {
        const entries = d.bouquet[list];
        const i = entries.findIndex((e) => e.id === id);
        if (i < 0) entries.push({ id, count: 1 });
        else if (entries[i].count + delta <= 0) entries.splice(i, 1);
        else entries[i].count += delta;
        const j = entries.findIndex((e) => e.id === id);
        const cap = j < 0 ? canAdd(d.bouquet, list) : canIncrease(d.bouquet, list, j);
        if (delta > 0 && !cap.ok) ctx.announce(cap.reason);
      });
    }

    function itemRow(b, list, x) {
      const i = b[list].findIndex((e) => e.id === x.id);
      const count = i < 0 ? 0 : b[list][i].count;
      const row = document.createElement('div');
      row.className = 'entry';
      const head = document.createElement('div');
      head.className = 'entry-head';
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = x.name;
      head.append(name, stepper({
        name: x.name,
        count,
        key: `${list}:${x.id}`,
        dec: count === 0 ? { ok: false, reason: 'None in the bouquet' } : canDecrease(b, list, i),
        inc: i < 0 ? canAdd(b, list) : canIncrease(b, list, i),
        onDec: () => step(list, x.id, -1),
        onInc: () => step(list, x.id, 1),
      }));
      const meaning = document.createElement('p');
      meaning.className = 'meaning dim';
      meaning.textContent = meaningLine({ id: x.id }, catalogs);
      row.append(head, meaning);
      return row;
    }

    const sync = (d) => {
      const b = d.bouquet;
      redraw(holder, () => SECTIONS.map(({ list, title }) => {
        const section = document.createElement('section');
        const h = document.createElement('h3');
        h.textContent = title;
        section.append(h, ...catalogs.extras.filter((x) => x.kind === list).map((x) => itemRow(b, list, x)));
        return section;
      }));
      hint.textContent = fillerHint(b, catalogs) ?? '';
    };
    sync(store.get());
    ctx.onChange(sync);
  },
};
