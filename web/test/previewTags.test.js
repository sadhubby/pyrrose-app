import { describe, expect, it } from 'vitest';
import { previewTags } from '../scripts/previewTags.js';

/** The tags as { property-or-name: content }. */
function parse(html) {
  const out = {};
  for (const m of html.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]*)"/g)) out[m[1]] = m[2];
  return out;
}

const page = { title: 'A bouquet for you', description: 'Live 3D ASCII flowers, made for you.', path: 'b/' };

describe('previewTags', () => {
  it('writes a large card with the picture when the site address is known', () => {
    const t = parse(previewTags({ ...page, siteUrl: 'https://example.org/pyrrose/' }));
    expect(t).toMatchObject({
      'og:title': 'A bouquet for you',
      'og:description': 'Live 3D ASCII flowers, made for you.',
      'og:type': 'website',
      'og:url': 'https://example.org/pyrrose/b/',
      'og:image': 'https://example.org/pyrrose/card.png',
      'og:image:width': '1200',
      'og:image:height': '630',
      'twitter:card': 'summary_large_image',
      'twitter:image': 'https://example.org/pyrrose/card.png',
    });
  });

  it('adds the slash a site address without one needs', () => {
    expect(parse(previewTags({ ...page, siteUrl: 'https://example.org/pyrrose' }))['og:image'])
      .toBe('https://example.org/pyrrose/card.png');
  });

  it('leaves out the picture and address rather than guess them', () => {
    const t = parse(previewTags(page));
    expect(t['og:title']).toBe('A bouquet for you');
    expect(t['twitter:card']).toBe('summary');
    expect(t).not.toHaveProperty('og:image');
    expect(t).not.toHaveProperty('og:url');
    expect(t).not.toHaveProperty('twitter:image');
  });

  it('escapes the words', () => {
    const html = previewTags({ ...page, title: 'Sam & "Jo" <3' });
    expect(parse(html)['og:title']).toBe('Sam &amp; &quot;Jo&quot; &lt;3');
  });
});
