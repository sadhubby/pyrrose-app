// Puts the page on night or cream paper: the CSS variables follow
// `:root[data-paper]` (style.css), and the phone's browser bar follows the
// page through every theme-color meta tag.
// Contract: docs/architecture/cream-paper-theme.md.
import { PAPERS } from '../engine/paper.js';

/** @param {import('../engine/paper.js').Paper} paper */
export function applyPaper(paper) {
  const p = paper === 'cream' ? 'cream' : 'night';
  document.documentElement.dataset.paper = p;
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    meta.setAttribute('content', PAPERS[p].background);
  }
}
