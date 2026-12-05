// The note beside the bouquet: who it's for, the message, who it's from,
// and Spotify's player when there is a song. The player's space is kept from
// the start, and it loads once the bouquet has assembled.
// Contract: docs/architecture/bouquet-viewer.md.
import { embedUrl } from '../ui/spotify.js';

/**
 * Whether the bouquet has anything to show beside it: note text or a song.
 * @param {{ note?: { to?: string, from?: string, message?: string }, song?: object }} bouquet
 */
export const hasNote = ({ note, song }) => !!(note?.to || note?.message || note?.from || song);

/**
 * Fills in the note's text and keeps the player's space; the player itself
 * comes later (loadPlayer), so Spotify doesn't load while the stems grow in.
 * @param {HTMLElement} el the #note section
 * @param {{ note?: { to?: string, from?: string, message?: string }, song?: { spotifyTrackId: string } }} bouquet
 */
export function showNote(el, bouquet) {
  const { note, song } = bouquet;
  el.querySelector('#note-to').textContent = note?.to ? `To ${note.to}` : '';
  el.querySelector('#note-message').textContent = note?.message ?? '';
  el.querySelector('#note-from').textContent = note?.from ? `From ${note.from}` : '';
  const player = /** @type {HTMLElement} */ (el.querySelector('#player'));
  player.replaceChildren();
  if (song) player.dataset.song = song.spotifyTrackId;
  else delete player.dataset.song;
  el.hidden = !hasNote(bouquet);
}

/**
 * Adds Spotify's player in the space showNote kept for it.
 * @param {HTMLElement} el the #note section
 * @param {{ spotifyTrackId: string } | undefined} song
 */
export function loadPlayer(el, song) {
  const player = el.querySelector('#player');
  if (!song || player.firstChild) return;
  const frame = document.createElement('iframe');
  frame.src = embedUrl(song.spotifyTrackId);
  frame.title = 'Spotify player';
  frame.allow = 'encrypted-media';
  frame.height = '152';
  player.replaceChildren(frame);
}
