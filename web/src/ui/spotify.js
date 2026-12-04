// Spotify song links: finds the track id in whatever the sender pasted (a
// share-sheet message, a link with ?si=, a spotify: URI or a bare id) and
// builds the embed and track URLs. DOM-free.
// Contract: docs/architecture/bouquet-creator.md.

const ID = /^[A-Za-z0-9]{22}$/;
const LINK = /open\.spotify\.com\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(?:embed\/)?([a-z]+)\/([A-Za-z0-9]+)/i;
const URI = /spotify:([a-z]+):([A-Za-z0-9]+)/i;

const NOT_A_SONG = 'Only songs can be added, not albums, playlists or podcasts.';
const NOT_SPOTIFY = "That doesn't look like a Spotify song link.";

/**
 * @param {string} text
 * @returns {{ ok: true, id: string } | { ok: false, reason: string }}
 */
export function parseSpotifyTrack(text) {
  const t = String(text ?? '').trim();
  if (ID.test(t)) return { ok: true, id: t };
  const m = t.match(LINK) ?? t.match(URI);
  if (!m) return { ok: false, reason: NOT_SPOTIFY };
  const [, kind, id] = m;
  if (kind.toLowerCase() !== 'track') return { ok: false, reason: NOT_A_SONG };
  return ID.test(id) ? { ok: true, id } : { ok: false, reason: NOT_SPOTIFY };
}

/** The player Spotify serves for embedding in an iframe. */
export const embedUrl = (id) => `https://open.spotify.com/embed/track/${id}`;

/** The song's page, for a plain link. */
export const trackUrl = (id) => `https://open.spotify.com/track/${id}`;
