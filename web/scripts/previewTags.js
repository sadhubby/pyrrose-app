// The link-preview card tags (Open Graph and Twitter) for a page. Every
// bouquet link gets the same card: chat apps never see the part after `#`.
// The picture and the page address need the site's full address, so
// without it they are left out rather than guessed.
// Contract: docs/architecture/bouquet-sharing.md.

/** The card picture, in web/public/, made by the lab's "save card image". */
export const CARD_IMAGE = { file: 'card.png', width: 1200, height: 630 };

const ESCAPES = { '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' };
const escape = (s) => String(s).replace(/[&"<>]/g, (ch) => ESCAPES[ch]);

/**
 * @param {{ title: string, description: string, path: string, siteUrl?: string }} page
 *   path is the page's address under the site, such as "b/" or ""
 * @returns {string} meta tags, one per line
 */
export function previewTags({ title, description, path, siteUrl }) {
  const site = siteUrl ? (siteUrl.endsWith('/') ? siteUrl : `${siteUrl}/`) : '';
  const tags = [
    ['property', 'og:title', title],
    ['property', 'og:description', description],
    ['property', 'og:type', 'website'],
    ['name', 'twitter:card', site ? 'summary_large_image' : 'summary'],
  ];
  if (site) {
    const image = site + CARD_IMAGE.file;
    tags.push(
      ['property', 'og:url', site + path],
      ['property', 'og:image', image],
      ['property', 'og:image:width', CARD_IMAGE.width],
      ['property', 'og:image:height', CARD_IMAGE.height],
      ['name', 'twitter:image', image],
    );
  }
  return tags.map(([attr, key, value]) => `<meta ${attr}="${key}" content="${escape(value)}" />`).join('\n');
}
