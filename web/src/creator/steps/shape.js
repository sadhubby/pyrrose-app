// Step 1: the bouquet's shape, each shown as a small ASCII picture of the
// draft in that shape.
import { cascadeHint, withShape } from '../rules.js';
import { shapeThumb } from '../thumbs.js';

const SHAPES = [
  { id: 'round', name: 'Round', line: 'full and even' },
  { id: 'posy', name: 'Posy', line: 'small and loose' },
  { id: 'cascade', name: 'Cascade', line: 'a teardrop that trails down' },
  { id: 'biedermeier', name: 'Biedermeier', line: 'rings of colour' },
];

export default {
  id: 'shape',
  title: 'Shape',
  /** @type {import('../main.js').Step['render']} */
  render(body, store, ctx) {
    const list = document.createElement('div');
    list.className = 'options shapes';
    list.setAttribute('role', 'radiogroup');
    list.setAttribute('aria-label', 'Shape');
    const hint = document.createElement('p');
    hint.className = 'hint';

    const buttons = SHAPES.map((s) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'option';
      b.setAttribute('role', 'radio');
      b.dataset.shape = s.id;
      b.innerHTML = '<span class="thumb" aria-hidden="true"></span><span class="name"></span><span class="line dim"></span>';
      b.querySelector('.name').textContent = s.name;
      b.querySelector('.line').textContent = s.line;
      b.onclick = () => store.update((d) => ({ ...d, bouquet: withShape(d.bouquet, s.id) }));
      return b;
    });
    list.append(...buttons);
    body.append(list, hint);

    const sync = (d) => {
      for (const b of buttons) b.setAttribute('aria-checked', String(b.dataset.shape === d.bouquet.shape));
      hint.textContent = cascadeHint(d.bouquet) ?? '';
    };
    sync(store.get());
    ctx.onChange(sync);

    // Thumbnails take a few tens of milliseconds each: draw them one per
    // task after the step shows, so opening it never stalls.
    let cancelled = false;
    const bouquet = store.get().bouquet;
    buttons.forEach((b, i) => setTimeout(() => {
      if (!cancelled) b.querySelector('.thumb').innerHTML = shapeThumb(withShape(bouquet, SHAPES[i].id), SHAPES[i].id, ctx.catalogs);
    }, 16 * (i + 1)));
    return () => { cancelled = true; };
  },
};
