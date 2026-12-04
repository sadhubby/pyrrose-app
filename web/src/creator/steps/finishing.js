// Step 4: wrap, ribbon, accents, and "shuffle" for a new arrangement of the
// same choices.
import { SWATCHES } from '../rules.js';
import { redraw } from './controls.js';

const WRAPS = [{ id: 'kraft', name: 'Kraft paper' }, { id: 'tissue', name: 'Tissue paper' }, { id: 'none', name: 'Bare stems' }];
const RIBBONS = [{ id: 'satin', name: 'Satin ribbon' }, { id: 'twine', name: 'Twine' }, { id: 'none', name: 'No ribbon' }];
const STYLES = [{ id: 'bow', name: 'Bow' }, { id: 'tails', name: 'Long tails' }];
const ACCENTS = [{ id: 'pearls', name: 'Pearl strand' }, { id: 'brooch', name: 'Brooch' }, { id: 'charm', name: 'Heart charm' }];

/** A new arrangement seed (uint32). */
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

export default {
  id: 'finishing',
  title: 'Finishing',
  /** @type {import('../main.js').Step['render']} */
  render(body, store, ctx) {
    const { catalogs } = ctx;
    const defaultColor = (id) => catalogs.extras.find((e) => e.id === id)?.defaultColor;
    const holder = document.createElement('div');
    holder.className = 'sections';
    body.append(holder);

    const heading = (text) => {
      const h = document.createElement('h3');
      h.textContent = text;
      return h;
    };
    /** A row of pressable choices; `on` marks the chosen ones. */
    const choices = (key, items, on, pick, multi = false) => {
      const row = document.createElement('div');
      row.className = 'choices';
      if (!multi) row.setAttribute('role', 'radiogroup');
      for (const it of items) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'choice';
        b.textContent = it.name;
        b.dataset.focus = `${key}:${it.id}`;
        if (multi) b.setAttribute('aria-pressed', String(on(it.id)));
        else {
          b.setAttribute('role', 'radio');
          b.setAttribute('aria-checked', String(on(it.id)));
        }
        b.onclick = () => pick(it.id);
        row.append(b);
      }
      return row;
    };
    /** Five colour dots, led by this wrap's or ribbon's own default. */
    const swatches = (key, label, id, current, list, pick) => {
      const def = defaultColor(id);
      const colours = [def, ...list.filter((c) => c !== def)].slice(0, 5);
      const row = document.createElement('div');
      row.className = 'swatches';
      row.setAttribute('role', 'radiogroup');
      row.setAttribute('aria-label', label);
      colours.forEach((c, i) => {
        const s = document.createElement('button');
        s.type = 'button';
        s.className = 'swatch';
        s.style.setProperty('--swatch', c);
        s.dataset.focus = `${key}:${c}`;
        s.setAttribute('role', 'radio');
        s.setAttribute('aria-checked', String(c === current));
        s.setAttribute('aria-label', i === 0 ? `${label}: natural` : `${label}: colour ${i + 1}`);
        s.onclick = () => pick(c);
        row.append(s);
      });
      return row;
    };
    const set = (fn) => store.update((d) => { fn(d.bouquet); });

    const sync = (d) => {
      const b = d.bouquet;
      redraw(holder, () => {
        const wrap = document.createElement('section');
        wrap.append(heading('Wrap'), choices('wrap', WRAPS, (id) => b.wrap.id === id,
          (id) => set((x) => { x.wrap = id === 'none' ? { id } : { id, color: defaultColor(id) }; })));
        if (b.wrap.id !== 'none') {
          wrap.append(swatches('wrap-color', 'Wrap colour', b.wrap.id, b.wrap.color, SWATCHES.wrap,
            (c) => set((x) => { x.wrap.color = c; })));
        }

        const ribbon = document.createElement('section');
        ribbon.append(heading('Ribbon'), choices('ribbon', RIBBONS, (id) => b.ribbon.id === id,
          (id) => set((x) => {
            x.ribbon = id === 'none' ? { id } : { id, color: defaultColor(id), style: x.ribbon.style ?? 'bow' };
          })));
        if (b.ribbon.id !== 'none') {
          ribbon.append(
            swatches('ribbon-color', 'Ribbon colour', b.ribbon.id, b.ribbon.color, SWATCHES.ribbon,
              (c) => set((x) => { x.ribbon.color = c; })),
            choices('ribbon-style', STYLES, (id) => b.ribbon.style === id, (id) => set((x) => { x.ribbon.style = id; })),
          );
        }

        const accents = document.createElement('section');
        accents.append(heading('Accents'), choices('accent', ACCENTS, (id) => b.accents.includes(id),
          (id) => set((x) => {
            x.accents = x.accents.includes(id) ? x.accents.filter((a) => a !== id) : [...x.accents, id];
          }), true));

        const shuffle = document.createElement('section');
        const sb = document.createElement('button');
        sb.type = 'button';
        sb.className = 'add';
        sb.dataset.focus = 'shuffle';
        sb.textContent = 'shuffle the arrangement';
        sb.onclick = () => {
          set((x) => { x.seed = newSeed(); });
          ctx.announce('Rearranged: same flowers, new places');
        };
        const note = document.createElement('p');
        note.className = 'dim';
        note.textContent = 'Same flowers, arranged a new way.';
        shuffle.append(sb, note);
        return [wrap, ribbon, accents, shuffle];
      });
    };
    sync(store.get());
    ctx.onChange(sync);
  },
};
