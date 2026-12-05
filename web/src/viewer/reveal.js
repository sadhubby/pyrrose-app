// The reveal card: "A bouquet from Sam" and one button, shown before the
// bouquet. Contract: docs/architecture/bouquet-viewer.md.

/** The card's words, also the page title. */
export const cardTitle = (from) => (from ? `A bouquet from ${from}` : 'A bouquet for you');

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/**
 * Shows the card and resolves when "open it" is pressed; the card then fades
 * away over the bouquet (at once with reduced motion).
 * @param {HTMLElement} el the #card section
 * @param {{ from?: string }} o
 * @returns {Promise<void>}
 */
export function showCard(el, { from }) {
  const button = /** @type {HTMLButtonElement} */ (el.querySelector('#card-open'));
  el.querySelector('#card-title').textContent = cardTitle(from);
  el.classList.remove('opening');
  el.hidden = false;
  button.focus();
  return new Promise((resolve) => {
    button.onclick = () => {
      button.onclick = null;
      resolve();
      if (reducedMotion.matches) {
        el.hidden = true;
        return;
      }
      el.classList.add('opening');
      setTimeout(() => {
        if (el.classList.contains('opening')) el.hidden = true;
      }, 450);
    };
  });
}

/** Hides the card at once (a broken link, or a new link arriving). */
export function hideCard(el) {
  el.classList.remove('opening');
  el.hidden = true;
}
