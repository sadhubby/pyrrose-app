import { describe, expect, it } from 'vitest';
import flowerCatalog from '../src/catalog/flowers.json';
import extrasCatalog from '../src/catalog/extras.json';
import { formatErrors, LIMITS, validateBouquet } from '../src/bouquet/schema.js';

const catalogs = { flowers: flowerCatalog.flowers, extras: extrasCatalog.extras };
const check = (input) => validateBouquet(input, catalogs, { randomSeed: () => 1234 });
const paths = (input) => check(input).errors.map((e) => e.path);

const full = {
  version: 2,
  layoutVersion: 1,
  seed: 48213,
  shape: 'round',
  stems: [{ flower: 'rose', color: 'red', count: 3 }, { flower: 'tulip', color: 'yellow', count: 4 }],
  filler: [{ id: 'babys-breath', count: 5 }],
  greenery: [{ id: 'eucalyptus', count: 4 }],
  trailing: [],
  wrap: { id: 'kraft', color: '#c8a27a' },
  ribbon: { id: 'satin', color: '#f2c4ce', style: 'bow' },
  accents: [],
  note: { to: 'Alex', from: 'Sam', message: 'Happy birthday!' },
  song: { spotifyTrackId: '4uLU6hMCjMI75M1A2tKUQC' },
};

describe('validateBouquet: valid input', () => {
  it('accepts a full bouquet and returns it unchanged', () => {
    const r = check(full);
    expect(r.errors).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.bouquet).toEqual(full);
  });

  it('fills in defaults for a minimal bouquet', () => {
    const r = check({ stems: [{ flower: 'rose' }] });
    expect(r.ok).toBe(true);
    expect(r.bouquet).toEqual({
      version: 2,
      layoutVersion: 1,
      seed: 1234,
      shape: 'round',
      stems: [{ flower: 'rose', color: 'red', count: 1 }],
      filler: [],
      greenery: [],
      trailing: [],
      wrap: { id: 'kraft', color: '#c8a27a' },
      ribbon: { id: 'satin', color: '#e3859c', style: 'bow' },
      accents: [],
    });
  });

  it('puts keys in a fixed order, so equal bouquets serialise equally', () => {
    const shuffled = Object.fromEntries(Object.entries(full).reverse());
    expect(JSON.stringify(check(shuffled).bouquet)).toBe(JSON.stringify(full));
  });

  it('picks a random uint32 seed when none is given', () => {
    const { bouquet } = validateBouquet({ stems: [{ flower: 'rose' }] }, catalogs);
    expect(Number.isInteger(bouquet.seed) && bouquet.seed >= 0 && bouquet.seed <= 0xffffffff).toBe(true);
  });

  it('trims and cleans note text, and drops empty fields', () => {
    const r = check({
      stems: [{ flower: 'rose' }],
      note: { to: '  Alex\t\nB.  ', from: '   ', message: '  line one\r\nline two\u0007  ' },
    });
    expect(r.bouquet.note).toEqual({ to: 'Alex B.', message: 'line one\nline two' });
  });

  it('leaves out an empty note and an empty song', () => {
    const r = check({ stems: [{ flower: 'rose' }], note: { to: ' ' }, song: { spotifyTrackId: '' } });
    expect(r.ok).toBe(true);
    expect('note' in r.bouquet).toBe(false);
    expect('song' in r.bouquet).toBe(false);
  });

  it('counts message length in characters, not UTF-16 units', () => {
    const r = check({ stems: [{ flower: 'rose' }], note: { message: '🌹'.repeat(LIMITS.message) } });
    expect(r.ok).toBe(true);
  });

  it('lower-cases colours and keeps "none" bare', () => {
    const r = check({
      stems: [{ flower: 'rose' }],
      wrap: { id: 'none', color: '#ffffff' },
      ribbon: { id: 'twine', color: '#AABBCC', style: 'tails' },
    });
    expect(r.bouquet.wrap).toEqual({ id: 'none' });
    expect(r.bouquet.ribbon).toEqual({ id: 'twine', color: '#aabbcc', style: 'tails' });
  });

  it('accepts exactly the limits', () => {
    const r = check({
      stems: [
        { flower: 'rose', color: 'red', count: 12 },
        { flower: 'rose', color: 'white', count: 12 },
        { flower: 'tulip', color: 'red', count: 6 },
      ],
      filler: [{ id: 'babys-breath', count: 12 }],
      greenery: [{ id: 'eucalyptus', count: 6 }, { id: 'fern', count: 6 }],
      note: { to: 'a'.repeat(40), from: 'b'.repeat(40), message: 'c'.repeat(500) },
    });
    expect(r.errors).toEqual([]);
  });
});

describe('validateBouquet: rejections', () => {
  const base = { stems: [{ flower: 'rose' }] };

  it.each([
    ['not an object', null, ''],
    ['a list', [], ''],
    ['an unknown field', { ...base, colour: 'red' }, 'colour'],
    ['a different version', { ...base, version: 1 }, 'version'],
    ['an unknown layout version', { ...base, layoutVersion: 2 }, 'layoutVersion'],
    ['a fractional seed', { ...base, seed: 1.5 }, 'seed'],
    ['a negative seed', { ...base, seed: -1 }, 'seed'],
    ['an unknown shape', { ...base, shape: 'square' }, 'shape'],
    ['no stems', {}, 'stems'],
    ['empty stems', { stems: [] }, 'stems'],
    ['an unknown flower', { stems: [{ flower: 'orchid' }] }, 'stems[0].flower'],
    ['an unknown colour', { stems: [{ flower: 'rose' }, { flower: 'tulip', color: 'teal' }] }, 'stems[1].color'],
    ['count 0', { stems: [{ flower: 'rose', count: 0 }] }, 'stems[0].count'],
    ['count 13', { stems: [{ flower: 'rose', count: 13 }] }, 'stems[0].count'],
    ['a fractional count', { stems: [{ flower: 'rose', count: 2.5 }] }, 'stems[0].count'],
    ['a count given as text', { stems: [{ flower: 'rose', count: '3' }] }, 'stems[0].count'],
    ['a duplicate stem', { stems: [{ flower: 'rose' }, { flower: 'rose', color: 'red' }] }, 'stems[1]'],
    ['an unknown stem field', { stems: [{ flower: 'rose', size: 2 }] }, 'stems[0].size'],
    ['greenery used as filler', { ...base, filler: [{ id: 'fern' }] }, 'filler[0].id'],
    ['an unknown greenery', { ...base, greenery: [{ id: 'moss' }] }, 'greenery[0].id'],
    ['greenery used as a vine', { ...base, trailing: [{ id: 'fern' }] }, 'trailing[0].id'],
    ['an unknown vine', { ...base, trailing: [{ id: 'wisteria' }] }, 'trailing[0].id'],
    ['accents that are not a list', { ...base, accents: 'pearls' }, 'accents'],
    ['an unknown accent', { ...base, accents: ['pearls', 'tiara'] }, 'accents[1]'],
    ['a ribbon used as an accent', { ...base, accents: ['satin'] }, 'accents[0]'],
    ['an accent listed twice', { ...base, accents: ['brooch', 'pearls', 'brooch'] }, 'accents[2]'],
    ['an unknown wrap', { ...base, wrap: { id: 'foil' } }, 'wrap.id'],
    ['a ribbon id used as wrap', { ...base, wrap: { id: 'satin' } }, 'wrap.id'],
    ['a bad colour', { ...base, wrap: { id: 'kraft', color: 'brown' } }, 'wrap.color'],
    ['a bad ribbon style', { ...base, ribbon: { id: 'satin', style: 'knot' } }, 'ribbon.style'],
    ['a 41-character name', { ...base, note: { to: 'a'.repeat(41) } }, 'note.to'],
    ['a 501-character message', { ...base, note: { message: 'm'.repeat(501) } }, 'note.message'],
    ['a message that is not text', { ...base, note: { message: 42 } }, 'note.message'],
    ['a Spotify link instead of an id', { ...base, song: { spotifyTrackId: 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC' } }, 'song.spotifyTrackId'],
    ['a short Spotify id', { ...base, song: { spotifyTrackId: '4uLU6hMCjMI75M1A2tKUQ' } }, 'song.spotifyTrackId'],
  ])('rejects %s', (_name, input, path) => {
    const r = check(input);
    expect(r.ok).toBe(false);
    expect(r.bouquet).toBeNull();
    expect(r.errors.map((e) => e.path)).toContain(path);
  });

  it('accepts every shape', () => {
    for (const shape of ['round', 'posy', 'biedermeier']) expect(check({ ...base, shape }).ok, shape).toBe(true);
    expect(check({ ...base, shape: 'cascade', trailing: [{ id: 'ivy' }] }).ok).toBe(true);
  });

  it('keeps accents in the order given', () => {
    expect(check({ ...base, accents: ['charm', 'pearls', 'brooch'] }).bouquet.accents).toEqual(['charm', 'pearls', 'brooch']);
    expect(check({ ...base, accents: null }).bouquet.accents).toEqual([]);
  });

  it('needs at least one trailing vine for a cascade', () => {
    expect(check({ ...base, shape: 'cascade' }).errors)
      .toEqual([{ path: 'trailing', message: 'a cascade needs at least one trailing vine' }]);
    expect(check({ ...base, shape: 'cascade', trailing: [{ id: 'ivy' }] }).ok).toBe(true);
  });

  it('rejects 31 stems in total', () => {
    const r = check({
      stems: [
        { flower: 'rose', color: 'red', count: 12 },
        { flower: 'rose', color: 'white', count: 12 },
        { flower: 'tulip', color: 'red', count: 7 },
      ],
    });
    expect(r.errors).toEqual([{ path: 'stems', message: 'has 31 stems; the most is 30' }]);
  });

  it('accepts trailing vines up to 8 in total', () => {
    const ok = check({ ...base, trailing: [{ id: 'ivy', count: 5 }, { id: 'jasmine', count: 3 }] });
    expect(ok.bouquet.trailing).toEqual([{ id: 'ivy', count: 5 }, { id: 'jasmine', count: 3 }]);
    expect(check({ ...base, trailing: [{ id: 'ivy', count: 6 }, { id: 'amaranthus', count: 3 }] }).errors)
      .toEqual([{ path: 'trailing', message: 'has 9 vines; the most is 8' }]);
  });

  it('rejects more than 24 filler and greenery together', () => {
    const r = check({ ...base, filler: [{ id: 'babys-breath', count: 12 }], greenery: [{ id: 'fern', count: 12 }, { id: 'eucalyptus', count: 1 }] });
    expect(r.errors).toEqual([{ path: 'filler', message: 'filler and greenery add up to 25; the most is 24' }]);
  });

  it('collects every error, not just the first', () => {
    expect(paths({ shape: 'square', stems: [{ flower: 'orchid' }], note: { to: 5 } }))
      .toEqual(['shape', 'stems[0].flower', 'note.to']);
  });

  it('formats errors one per line', () => {
    const { errors } = check({ stems: [{ flower: 'rose' }, { flower: 'tulip', color: 'teal' }] });
    expect(formatErrors(errors)).toBe('stems[1].color: "teal" is not a colour of tulip');
  });
});

describe('catalogs', () => {
  it('extras have unique ids and known kinds', () => {
    const ids = extrasCatalog.extras.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of extrasCatalog.extras) {
      expect(['greenery', 'filler', 'trailing', 'wrap', 'ribbon', 'accent']).toContain(e.kind);
      if (e.kind === 'wrap' || e.kind === 'ribbon') expect(e.defaultColor).toMatch(/^#[0-9a-f]{6}$/);
      // Plants carry a meaning; paper, ribbon and accents do not.
      else if (e.kind !== 'accent') expect(e.meaning).toBeTruthy();
    }
  });
});

describe('validateBouquet: paper', () => {
  it('keeps cream paper and leaves night out', () => {
    expect(check({ ...full, paper: 'cream' }).bouquet.paper).toBe('cream');
    expect('paper' in check({ ...full, paper: 'night' }).bouquet).toBe(false);
    expect('paper' in check(full).bouquet).toBe(false);
  });
  it('rejects an unknown paper', () => {
    for (const paper of ['blue', 1, null]) {
      expect(check({ ...full, paper }).errors).toContainEqual({ path: 'paper', message: 'must be cream or night' });
    }
  });
});
