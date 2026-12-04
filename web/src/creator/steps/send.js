// Step 6: send. The bouquet is packed into a link to /b/; copy it, share it,
// or open it. Email comes with the backend (Phase E).
import { validateBouquet } from '../../bouquet/schema.js';
import { encodeBouquet, linksSupported, OLD_BROWSER } from '../../share/link.js';
import { describeBouquet } from '../rules.js';

export default {
  id: 'send',
  title: 'Send',
  /** @type {import('../main.js').Step['render']} */
  render(body, store, ctx) {
    const r = validateBouquet(store.get().bouquet, ctx.catalogs);
    const summary = document.createElement('p');
    summary.className = 'summary';
    if (!r.ok) {
      summary.textContent = `Something in the bouquet needs fixing first: ${r.errors[0].path} ${r.errors[0].message}.`;
      body.append(summary);
      return;
    }
    const bouquet = r.bouquet;
    summary.textContent = describeBouquet(bouquet, ctx.catalogs);
    if (!linksSupported()) {
      const problem = document.createElement('p');
      problem.className = 'hint';
      problem.textContent = OLD_BROWSER;
      body.append(summary, problem);
      return;
    }
    const to = bouquet.note?.to ? `For ${bouquet.note.to}. ` : '';

    const field = document.createElement('input');
    field.className = 'link';
    field.readOnly = true;
    field.setAttribute('aria-label', 'Bouquet link');
    field.value = 'making the link…';

    const actions = document.createElement('div');
    actions.className = 'actions';
    const button = (text, fn, primary = false) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      if (primary) b.className = 'primary';
      b.disabled = true;
      b.onclick = fn;
      actions.append(b);
      return b;
    };
    let url = '';
    const copy = button('copy link', async () => {
      try {
        await navigator.clipboard.writeText(url);
        ctx.announce('Copied. Paste it in a message to send it.');
      } catch {
        field.select();
        ctx.announce('Select the link and copy it.');
      }
    }, true);
    const share = 'share' in navigator ? button('share…', () => {
      navigator.share({ title: 'A bouquet for you', text: `${to}A bouquet made with Pyrrose.`, url }).catch(() => {});
    }) : null;
    const open = document.createElement('a');
    open.textContent = 'open it';
    open.target = '_blank';
    open.rel = 'noopener';
    open.className = 'open';
    actions.append(open);

    const warning = document.createElement('p');
    warning.className = 'dim';
    warning.textContent = 'Anyone with this link can read your note.';

    const over = document.createElement('button');
    over.type = 'button';
    over.className = 'remove';
    over.textContent = 'start over';
    over.onclick = () => {
      if (confirm('Start a new bouquet? This one will be cleared.')) store.reset();
    };

    body.append(summary, field, actions, warning, over);

    let alive = true;
    encodeBouquet(bouquet).then((fragment) => {
      if (!alive) return;
      url = new URL(`../b/#${fragment}`, location.href).href;
      field.value = url;
      open.href = url;
      copy.disabled = false;
      if (share) share.disabled = false;
    }).catch(() => {
      if (!alive) return;
      field.value = '';
      ctx.announce("The link couldn't be made. Try again, or try another browser.");
    });
    return () => { alive = false; };
  },
};
