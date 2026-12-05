// The note beside the bouquet: who it's for, the message, who it's from,
// and Spotify's player when there is a song. Nothing waits on Spotify: the
// player loads lazily in its own frame.
// Contract: docs/architecture/bouquet-viewer.md.
import { embedUrl } from '../ui/spotify.js';

/**
 * @param {HTMLElement} el the #note section
 * @param {{ note?: { to?: string, from?: string, message?: string }, song?: { spotifyTrackId: string } }} bouquet
 */
export function showNote(el, { note, song }) {
  el.querySelector('#note-to').textContent = note?.to ? `To ${note.to}` : '';
  el.querySelector('#note-message').textContent = note?.message ?? '';
  el.querySelector('#note-from').textContent = note?.from ? `From ${note.from}` : '';
  const player = el.querySelector('#player');
  if (song) {
    const frame = document.createElement('iframe');
    frame.src = embedUrl(song.spotifyTrackId);
    frame.title = 'Spotify player';
    frame.loading = 'lazy';
    frame.allow = 'encrypted-media';
    frame.height = '152';
    player.replaceChildren(frame);
  } else {
    player.replaceChildren();
  }
  el.hidden = !(note?.to || note?.message || note?.from || song);
}
