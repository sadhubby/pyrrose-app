import { describe, expect, it } from 'vitest';
import { AFTER_SHARE, EMAIL_HINT, mailtoHref, REFUSED_PICTURE, shareAction, shareText } from '../src/share/message.js';

const title = 'A bouquet from Sam';
const url = 'https://x.example/b/#1.abc-_def';

/** The decoded subject and body of a mailto link. */
function parts(href) {
  const [, query] = href.split('?');
  return Object.fromEntries(query.split('&').map((kv) => {
    const [k, v] = kv.split('=');
    return [k, decodeURIComponent(v)];
  }));
}

describe('shareText', () => {
  it('puts the title before the link', () => {
    expect(shareText(title, url)).toBe(`A bouquet from Sam: ${url}`);
  });
});

describe('mailtoHref', () => {
  it('has no address and the title as its subject', () => {
    expect(mailtoHref(title, url).startsWith('mailto:?subject=A%20bouquet%20from%20Sam&body=')).toBe(true);
  });

  it('writes the title, the link and a line about opening it', () => {
    expect(parts(mailtoHref(title, url)).body).toBe([
      'A bouquet from Sam',
      '',
      url,
      '',
      'Open it to see the bouquet turn and read what each flower means.',
    ].join('\r\n'));
  });

  it('keeps a title with & ? and # whole', () => {
    const odd = 'A bouquet from Sam & Jo?#';
    expect(parts(mailtoHref(odd, url)).subject).toBe(odd);
  });

  it('encodes the link so its fragment stays in the body', () => {
    const href = mailtoHref(title, url);
    expect(href).not.toContain('#');
    expect(parts(href).body).toContain(url);
  });
});

describe('copy', () => {
  it('says the link is copied too', () => {
    expect(AFTER_SHARE).toBe("The link is copied too. If it didn't come through, paste it under the picture.");
    expect(EMAIL_HINT).toBe("Attach the saved picture if you'd like it in the email too.");
  });
});

describe('shareAction', () => {
  const file = {};
  it('waits for the link', () => expect(shareAction({ url: '', file, pictureFailed: false, refused: false })).toBe('wait'));
  it('waits while the picture is drawing', () => expect(shareAction({ url: 'u', file: null, pictureFailed: false, refused: false })).toBe('wait'));
  it('shares both when it can', () => expect(shareAction({ url: 'u', file, pictureFailed: false, refused: false })).toBe('both'));
  it('shares the link alone when the picture failed', () => expect(shareAction({ url: 'u', file: null, pictureFailed: true, refused: false })).toBe('link'));
  it('shares the link alone after an app refused the picture', () => expect(shareAction({ url: 'u', file, pictureFailed: false, refused: true })).toBe('link'));
});

it('says what to do after a refused picture', () => {
  expect(REFUSED_PICTURE).toBe("That app didn't take the picture. Tap share again to send just the link.");
});
