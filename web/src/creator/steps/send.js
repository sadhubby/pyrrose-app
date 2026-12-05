// Step 6: send. The bouquet is packed into a link to /b/ and drawn as a
// picture; phones share both together, computers save the picture and copy
// the link, and "email it" opens the sender's own mail app.
// Contract: docs/architecture/bouquet-sharing.md.
import { validateBouquet } from '../../bouquet/schema.js';
import { cardTitle } from '../../bouquet/words.js';
import { bouquetPicture } from '../../share/drawPicture.js';
import { encodeBouquet, linksSupported, OLD_BROWSER } from '../../share/link.js';
import { AFTER_SHARE, EMAIL_HINT, mailtoHref, shareText } from '../../share/message.js';
import { pictureFileName } from '../../share/picture.js';
import { describeBouquet } from '../rules.js';

/** Whether this device can share a PNG through the share sheet (most phones). */
function canShareFiles() {
  try {
    return !!navigator.canShare?.({ files: [new File([''], 'bouquet.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}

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
    const from = bouquet.note?.from;
    const title = cardTitle(from);
    const fileName = pictureFileName(from);
    const sharesFiles = canShareFiles();

    const picture = document.createElement('img');
    picture.className = 'picture';
    picture.alt = `The picture that goes with the link: ${title}.`;
    picture.hidden = true;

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
    /** A link-styled action, hidden until it has somewhere to go. */
    const link = (text, attrs = {}) => {
      const a = document.createElement('a');
      a.textContent = text;
      a.className = 'open';
      a.hidden = true;
      Object.assign(a, attrs);
      actions.append(a);
      return a;
    };

    let url = '';
    /** @type {File | null} */
    let file = null;
    let pictureUrl = '';

    const copyLink = async () => {
      try {
        await navigator.clipboard.writeText(url);
        ctx.announce('Copied. Paste it in a message to send it.');
      } catch {
        field.select();
        ctx.announce('Select the link and copy it.');
      }
    };
    const shareBoth = async () => {
      const text = shareText(title, url);
      try {
        await navigator.share({ files: [file], text });
      } catch (e) {
        if (e?.name === 'AbortError') return;
        // The picture was refused: send the link on its own.
        try {
          await navigator.share({ title, text });
        } catch (e2) {
          if (e2?.name !== 'AbortError') ctx.announce("Sharing didn't work. Use copy link instead.");
        }
        return;
      }
      try {
        await navigator.clipboard.writeText(url);
        ctx.announce(AFTER_SHARE);
      } catch {
        ctx.announce("If the link didn't come through, use copy link and paste it under the picture.");
      }
    };

    const share = sharesFiles ? button('share', shareBoth, true) : null;
    const copy = button('copy link', copyLink, !sharesFiles);
    const save = sharesFiles ? null : link('save picture', { download: fileName });
    const email = link('email it');
    const open = link('open it', { target: '_blank', rel: 'noopener' });

    const emailHint = document.createElement('p');
    emailHint.className = 'dim';
    emailHint.textContent = EMAIL_HINT;
    emailHint.hidden = true;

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

    body.append(summary, picture, field, actions, emailHint, warning, over);

    let alive = true;
    const ready = () => {
      if (share) share.disabled = !(url && file);
    };
    encodeBouquet(bouquet).then((fragment) => {
      if (!alive) return;
      url = new URL(`../b/#${fragment}`, location.href).href;
      field.value = url;
      open.href = url;
      email.href = mailtoHref(title, url);
      open.hidden = email.hidden = emailHint.hidden = false;
      copy.disabled = false;
      ready();
    }).catch(() => {
      if (!alive) return;
      field.value = '';
      ctx.announce("The link couldn't be made. Try again, or try another browser.");
    });
    // Drawing takes a moment; let the step show first. The picture must be
    // ready before "share" is tapped: phones only open the sheet during a tap.
    setTimeout(() => {
      if (!alive) return;
      bouquetPicture(bouquet, ctx.catalogs).then((blob) => {
        if (!alive) return;
        file = new File([blob], fileName, { type: 'image/png' });
        pictureUrl = URL.createObjectURL(blob);
        picture.src = pictureUrl;
        picture.hidden = false;
        if (save) {
          save.href = pictureUrl;
          save.hidden = false;
        }
        ready();
      }).catch(() => {
        if (alive) ctx.announce("The picture couldn't be made. The link still works.");
      });
    }, 0);
    return () => {
      alive = false;
      if (pictureUrl) URL.revokeObjectURL(pictureUrl);
    };
  },
};
