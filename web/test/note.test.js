import { expect, it } from 'vitest';
import { hasNote } from '../src/viewer/note.js';

it('counts a note or a song as something to show', () => {
  expect(hasNote({})).toBe(false);
  expect(hasNote({ note: {} })).toBe(false);
  expect(hasNote({ note: { message: 'hi' } })).toBe(true);
  expect(hasNote({ note: { from: 'Sam' } })).toBe(true);
  expect(hasNote({ song: { spotifyTrackId: '4uLU6hMCjMI75M1A2tKUQC' } })).toBe(true);
});
