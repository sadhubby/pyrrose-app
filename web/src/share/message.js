// Words that travel with a shared bouquet: the text beside its picture and
// the email. Only the title and the link go out; the note stays inside the
// link. DOM-free. Contract: docs/architecture/bouquet-sharing.md.

export const AFTER_SHARE = "The link is copied too. If it didn't come through, paste it under the picture.";
export const EMAIL_HINT = "Attach the saved picture if you'd like it in the email too.";
export const REFUSED_PICTURE = "That app didn't take the picture. Tap share again to send just the link.";
const EMAIL_CLOSING = 'Open it to see the bouquet turn and read what each flower means.';

/** "A bouquet from Sam: https://…" */
export const shareText = (title, url) => `${title}: ${url}`;

/**
 * A mail link with no address (the sender picks it in their mail app), the
 * title as subject, and the link in the body.
 */
export function mailtoHref(title, url) {
  const body = [title, '', url, '', EMAIL_CLOSING].join('\r\n');
  return `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}

/**
 * What "share" sends on this tap. Phones open one share sheet per tap, so a
 * refused picture can't be followed by the link in the same tap: the next
 * tap sends the link alone.
 * @param {{ url: string, file: object | null, pictureFailed: boolean, refused: boolean }} s
 * @returns {'wait' | 'both' | 'link'}
 */
export function shareAction({ url, file, pictureFailed, refused }) {
  if (!url) return 'wait';
  if (file && !refused) return 'both';
  if (file || pictureFailed) return 'link';
  return 'wait'; // the picture is still being drawn
}

