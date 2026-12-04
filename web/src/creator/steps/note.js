// Step 5: the note (to, from, message) and a Spotify song, both optional.
import { LIMITS } from '../../bouquet/schema.js';
import { embedUrl, parseSpotifyTrack, trackUrl } from '../../ui/spotify.js';
import { textLength } from '../rules.js';

const FIELDS = [
  { key: 'to', label: 'To', placeholder: 'Their name', multiline: false },
  { key: 'from', label: 'From', placeholder: 'Your name', multiline: false },
  { key: 'message', label: 'Message', placeholder: 'A few words to go with it', multiline: true },
];

/** The first `limit` code points, so an emoji is never cut in half. */
const clip = (text, limit) => (textLength(text) > limit ? [...text].slice(0, limit).join('') : text);

export default {
  id: 'note',
  title: 'Note and song',
  /** @type {import('../main.js').Step['render']} */
  render(body, store, ctx) {
    const start = store.get().bouquet;
    const form = document.createElement('div');
    form.className = 'fields';

    for (const f of FIELDS) {
      const limit = LIMITS[f.key];
      const label = document.createElement('label');
      label.className = 'field';
      const name = document.createElement('span');
      name.textContent = f.label;
      const input = f.multiline ? document.createElement('textarea') : document.createElement('input');
      input.name = f.key;
      input.placeholder = f.placeholder;
      if (f.multiline) input.rows = 5;
      else input.autocomplete = 'off';
      input.value = start.note?.[f.key] ?? '';
      const count = document.createElement('span');
      count.className = 'count dim';
      const show = () => { count.textContent = `${textLength(input.value)} / ${limit}`; };
      show();
      input.addEventListener('input', () => {
        const clipped = clip(input.value, limit);
        if (clipped !== input.value) {
          input.value = clipped;
          ctx.announce(`${f.label} can be up to ${limit} characters`);
        }
        show();
        store.update((d) => {
          const note = { ...d.bouquet.note, [f.key]: input.value };
          if (!input.value) delete note[f.key];
          if (Object.keys(note).length) d.bouquet.note = note;
          else delete d.bouquet.note;
        });
      });
      label.append(name, input, count);
      form.append(label);
    }

    // Song: a pasted link shows Spotify's player; anything else says why not.
    const song = document.createElement('label');
    song.className = 'field';
    const songName = document.createElement('span');
    songName.textContent = 'Song (optional)';
    const songInput = document.createElement('input');
    songInput.name = 'song';
    songInput.inputMode = 'url';
    songInput.autocomplete = 'off';
    songInput.placeholder = 'Paste a Spotify song link';
    songInput.value = start.song ? trackUrl(start.song.spotifyTrackId) : '';
    const reason = document.createElement('span');
    reason.className = 'hint';
    song.append(songName, songInput, reason);
    const player = document.createElement('div');
    player.className = 'player';
    form.append(song, player);
    body.append(form);

    let shownId = null;
    function showPlayer(id) {
      if (id === shownId) return;
      shownId = id;
      if (!id) {
        player.replaceChildren();
        return;
      }
      const frame = document.createElement('iframe');
      frame.src = embedUrl(id);
      frame.title = 'Spotify player';
      frame.loading = 'lazy';
      frame.allow = 'encrypted-media';
      frame.height = '152';
      player.replaceChildren(frame);
    }
    function readSong() {
      const text = songInput.value.trim();
      const r = text ? parseSpotifyTrack(text) : null;
      reason.textContent = r && !r.ok ? r.reason : '';
      showPlayer(r?.ok ? r.id : null);
      store.update((d) => {
        if (r?.ok) d.bouquet.song = { spotifyTrackId: r.id };
        else delete d.bouquet.song;
      });
    }
    songInput.addEventListener('input', readSong);
    if (start.song) showPlayer(start.song.spotifyTrackId);
  },
};
