import { describe, expect, it } from 'vitest';
import { embedUrl, parseSpotifyTrack, trackUrl } from '../src/ui/spotify.js';

const ID = '4uLU6hMCjMI75M1A2tKUQC';

describe('parseSpotifyTrack', () => {
  it.each([
    `https://open.spotify.com/track/${ID}`,
    `https://open.spotify.com/track/${ID}?si=abc123`,
    `https://open.spotify.com/intl-de/track/${ID}`,
    `spotify:track:${ID}`,
    ID,
    `  Listen to this! https://open.spotify.com/track/${ID}?si=x  `,
  ])('finds the track in %s', (t) => expect(parseSpotifyTrack(t)).toEqual({ ok: true, id: ID }));

  it.each(['album', 'playlist', 'artist', 'episode', 'show'])('rejects a %s link with a reason', (kind) => {
    const r = parseSpotifyTrack(`https://open.spotify.com/${kind}/${ID}`);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/only songs/i);
  });

  it.each(['', 'hello', `https://open.spotify.com/track/${ID.slice(1)}`, `https://example.com/track/${ID}`])(
    'rejects %j',
    (t) => expect(parseSpotifyTrack(t).ok).toBe(false),
  );

  it('builds the embed and track urls', () => {
    expect(embedUrl(ID)).toBe(`https://open.spotify.com/embed/track/${ID}`);
    expect(trackUrl(ID)).toBe(`https://open.spotify.com/track/${ID}`);
  });
});
