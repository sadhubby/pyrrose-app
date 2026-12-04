// Small pieces shared by the steps: a count stepper, and redrawing a list
// without losing the keyboard focus.

/**
 * Redraws `el` with `draw()` and puts the focus back on the element with the
 * same data-focus key, so a stepper keeps focus across redraws.
 */
export function redraw(el, draw) {
  const key = /** @type {HTMLElement} */ (document.activeElement)?.dataset?.focus;
  el.replaceChildren(...draw());
  if (key) /** @type {HTMLElement | null} */ (el.querySelector(`[data-focus="${key}"]`))?.focus();
}

/**
 * − count + with labels a screen reader can follow. A side that can't move is
 * aria-disabled, not disabled, so it keeps the keyboard focus (pressing on at
 * a limit does nothing); its reason is in the title.
 * @param {{ name: string, count: number, key: string,
 *   dec: { ok: boolean, reason?: string }, inc: { ok: boolean, reason?: string },
 *   onDec: () => void, onInc: () => void }} o
 */
export function stepper(o) {
  const wrap = document.createElement('span');
  wrap.className = 'stepper';
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-label', `${o.name}, ${o.count}`);
  const button = (text, label, can, fn, key) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.dataset.focus = key;
    b.setAttribute('aria-label', label);
    b.setAttribute('aria-disabled', String(!can.ok));
    b.title = can.ok ? '' : can.reason ?? '';
    b.onclick = () => { if (can.ok) fn(); };
    return b;
  };
  const count = document.createElement('output');
  count.textContent = String(o.count);
  wrap.append(
    button('−', `Fewer: ${o.name}`, o.dec, o.onDec, `${o.key}:dec`),
    count,
    button('+', `More: ${o.name}`, o.inc, o.onInc, `${o.key}:inc`),
  );
  return wrap;
}
