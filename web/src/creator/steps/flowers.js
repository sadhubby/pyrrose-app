// Step 2: the flowers. One row per entry (flower and colour) with colour
// swatches, a count and its meaning; "Add a flower" lists all eight.
import { balanceHint, canAdd, canIncrease, meaningLine } from '../rules.js';
import { redraw, stepper } from './controls.js';

const capitalise = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export default {
  id: 'flowers',
  title: 'Flowers',
  /** @type {import('../main.js').Step['render']} */
  render(body, store, ctx) {
    const { catalogs } = ctx;
    const flowerOf = (id) => catalogs.flowers.find((f) => f.id === id);
    const list = document.createElement('div');
    list.className = 'entries';
    const hint = document.createElement('p');
    hint.className = 'hint';
    const addToggle = document.createElement('button');
    addToggle.type = 'button';
    addToggle.className = 'add';
    addToggle.textContent = '+ add a flower';
    addToggle.dataset.focus = 'add';
    addToggle.setAttribute('aria-expanded', 'false');
    const picker = document.createElement('div');
    picker.className = 'picker';
    picker.hidden = true;
    body.append(list, addToggle, picker, hint);

    /** Changes one entry; announces when it reaches a cap. */
    const change = (index, fn) => store.update((d) => {
      fn(d.bouquet.stems[index]);
      const cap = canIncrease(d.bouquet, 'stems', index);
      if (!cap.ok) ctx.announce(cap.reason);
    });

    function entryRow(e, i, stems) {
      const f = flowerOf(e.flower);
      const name = `${capitalise(e.color)} ${f.name.toLowerCase()}`;
      const row = document.createElement('div');
      row.className = 'entry';
      const head = document.createElement('div');
      head.className = 'entry-head';
      const title = document.createElement('span');
      title.className = 'name';
      title.textContent = name;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'remove';
      remove.textContent = 'remove';
      remove.setAttribute('aria-label', `Remove ${name}`);
      remove.onclick = () => store.update((d) => { d.bouquet.stems.splice(i, 1); });
      head.append(title, stepper({
        name,
        count: e.count,
        key: `stems:${i}`,
        dec: e.count > 1 ? { ok: true } : { ok: false, reason: 'Use remove to take it out' },
        inc: canIncrease(store.get().bouquet, 'stems', i),
        onDec: () => change(i, (x) => { x.count -= 1; }),
        onInc: () => change(i, (x) => { x.count += 1; }),
      }), remove);

      const swatches = document.createElement('div');
      swatches.className = 'swatches';
      swatches.setAttribute('role', 'radiogroup');
      swatches.setAttribute('aria-label', `${f.name} colour`);
      for (const c of f.colors) {
        const s = document.createElement('button');
        s.type = 'button';
        s.className = 'swatch';
        s.style.setProperty('--swatch', c.hex);
        s.setAttribute('role', 'radio');
        s.setAttribute('aria-checked', String(c.id === e.color));
        s.setAttribute('aria-label', c.id);
        s.dataset.focus = `stems:${i}:color:${c.id}`;
        // Two entries can't share a flower and colour: the schema counts them as one.
        const taken = c.id !== e.color && stems.some((o) => o.flower === e.flower && o.color === c.id);
        s.disabled = taken;
        s.title = taken ? `${capitalise(c.id)} is already in the bouquet` : c.id;
        s.onclick = () => change(i, (x) => { x.color = c.id; });
        swatches.append(s);
      }
      const meaning = document.createElement('p');
      meaning.className = 'meaning dim';
      meaning.textContent = meaningLine(e, catalogs);
      row.append(head, swatches, meaning);
      return row;
    }

    function pickerRows(b) {
      const room = canAdd(b, 'stems');
      return catalogs.flowers.map((f) => {
        const free = f.colors.find((c) => !b.stems.some((e) => e.flower === f.id && e.color === c.id));
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pick';
        btn.dataset.focus = `pick:${f.id}`;
        btn.innerHTML = '<span class="name"></span> <span class="dim"></span>';
        btn.querySelector('.name').textContent = f.name;
        btn.querySelector('.dim').textContent = `· ${f.meaning.toLowerCase()}`;
        btn.disabled = !room.ok || !free;
        btn.title = !room.ok ? room.reason : !free ? `Every colour of ${f.name.toLowerCase()} is in` : '';
        btn.onclick = () => {
          store.update((d) => { d.bouquet.stems.push({ flower: f.id, color: free.id, count: 1 }); });
          setPicker(false);
          ctx.announce(`Added ${free.id} ${f.name.toLowerCase()}`);
        };
        return btn;
      });
    }

    function setPicker(open) {
      picker.hidden = !open;
      addToggle.setAttribute('aria-expanded', String(open));
      addToggle.textContent = open ? '− close the list' : '+ add a flower';
    }
    addToggle.onclick = () => setPicker(picker.hidden);

    const sync = (d) => {
      const b = d.bouquet;
      redraw(list, () => b.stems.map((e, i) => entryRow(e, i, b.stems)));
      redraw(picker, () => pickerRows(b));
      const room = canAdd(b, 'stems');
      addToggle.title = room.ok ? '' : room.reason;
      hint.textContent = balanceHint(b, catalogs) ?? '';
    };
    sync(store.get());
    ctx.onChange(sync);
  },
};
