// Words that travel with a shared bouquet: the text beside its picture and
// the email. Only the title and the link go out; the note stays inside the
// link. DOM-free. Contract: docs/architecture/bouquet-sharing.md.

export const AFTER_SHARE = "The link is copied too. If it didn't come through, paste it under the picture.";
export const EMAIL_HINT = "Attach the saved picture if you'd like it in the email too.";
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
