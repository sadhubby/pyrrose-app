// Bouquet format v2: validates and normalises what the creator sends. Plain
// JS with no imports and no DOM, so the Phase E edge function (Deno) can
// import it unchanged; the flower and extras catalogs are passed in.
// Contract: docs/architecture/bouquet-format.md.

export const BOUQUET_VERSION = 2;
/** Layout algorithms this build can draw; the newest is the default. */
export const LAYOUT_VERSIONS = Object.freeze([1]);
export const SHAPES = Object.freeze(['round', 'posy', 'cascade', 'biedermeier']);
export const RIBBON_STYLES = Object.freeze(['bow', 'tails']);

export const LIMITS = Object.freeze({
  /** per entry, inclusive */
  minCount: 1,
  maxCount: 12,
  /** flower stems in total */
  stems: 30,
  /** filler + greenery in total */
  extras: 24,
  /** trailing vines in total */
  trailing: 8,
  to: 40,
  from: 40,
  message: 500,
});

const TRACK_ID = /^[A-Za-z0-9]{22}$/;
const HEX = /^#[0-9a-f]{6}$/i;
const TOP_KEYS = [
  'version', 'layoutVersion', 'seed', 'shape', 'stems', 'filler', 'greenery',
  'trailing', 'wrap', 'ribbon', 'accents', 'note', 'song', 'paper',
];
/** Night is the default and is never written, so dark bouquets' links stay as they were. */
const PAPERS = ['cream', 'night'];

/**
 * @typedef {{ path: string, message: string }} BouquetError
 * @typedef {{ flower: string, color: string, count: number }} StemEntry
 * @typedef {{ id: string, count: number }} ExtraEntry
 * @typedef {object} Bouquet
 * @property {2} version
 * @property {number} layoutVersion
 * @property {number} seed               uint32
 * @property {'round' | 'posy' | 'cascade' | 'biedermeier'} shape
 * @property {StemEntry[]} stems
 * @property {ExtraEntry[]} filler
 * @property {ExtraEntry[]} greenery
 * @property {ExtraEntry[]} trailing
 * @property {{ id: string, color?: string }} wrap
 * @property {{ id: string, color?: string, style?: 'bow' | 'tails' }} ribbon
 * @property {string[]} accents          accent ids, each at most once
 * @property {{ to?: string, from?: string, message?: string }} [note]
 * @property {{ spotifyTrackId: string }} [song]
 * @property {'cream'} [paper]  cream paper; absent means night
 *
 * @typedef {{ id: string, name?: string, colors: { id: string }[] }} FlowerEntry
 * @typedef {{ id: string, name?: string, kind: string, defaultColor?: string, styles?: string[] }} ExtraCatalogEntry
 */

/**
 * Checks a bouquet and returns it normalised: defaults filled in, text
 * trimmed, colours lower-cased, keys in a fixed order. Collects every error
 * rather than stopping at the first.
 *
 * @param {unknown} input
 * @param {{ flowers: FlowerEntry[], extras: ExtraCatalogEntry[] }} catalogs
 * @param {{ randomSeed?: () => number }} [opts]  seed source when none is given
 * @returns {{ ok: true, bouquet: Bouquet, errors: [] } | { ok: false, bouquet: null, errors: BouquetError[] }}
 */
export function validateBouquet(input, { flowers, extras }, { randomSeed = defaultRandomSeed } = {}) {
  /** @type {BouquetError[]} */
  const errors = [];
  const fail = (path, message) => { errors.push({ path, message }); };

  if (!isObject(input)) return { ok: false, bouquet: null, errors: [{ path: '', message: 'must be an object' }] };
  unknownKeys(input, TOP_KEYS, '', fail);

  const version = input.version ?? BOUQUET_VERSION;
  if (version !== BOUQUET_VERSION) fail('version', `must be ${BOUQUET_VERSION}`);

  const layoutVersion = input.layoutVersion ?? LAYOUT_VERSIONS[LAYOUT_VERSIONS.length - 1];
  if (!LAYOUT_VERSIONS.includes(layoutVersion)) fail('layoutVersion', `must be one of ${LAYOUT_VERSIONS.join(', ')}`);

  const seed = input.seed ?? randomSeed();
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) fail('seed', 'must be a whole number from 0 to 4294967295');

  const shape = input.shape ?? 'round';
  if (!SHAPES.includes(shape)) fail('shape', `must be one of ${SHAPES.join(', ')}`);

  const stems = stemList(input.stems, flowers, fail);
  const filler = extraList(input.filler, 'filler', extras, fail);
  const greenery = extraList(input.greenery, 'greenery', extras, fail);
  const extraTotal = [...filler, ...greenery].reduce((s, e) => s + e.count, 0);
  if (extraTotal > LIMITS.extras) {
    fail('filler', `filler and greenery add up to ${extraTotal}; the most is ${LIMITS.extras}`);
  }
  const trailing = extraList(input.trailing, 'trailing', extras, fail);
  const trailingTotal = trailing.reduce((s, e) => s + e.count, 0);
  if (trailingTotal > LIMITS.trailing) {
    fail('trailing', `has ${trailingTotal} vines; the most is ${LIMITS.trailing}`);
  }
  // The trailing vines are what make a cascade; without them it is a round bouquet.
  if (shape === 'cascade' && Array.isArray(input.trailing ?? []) && trailing.length === 0) {
    fail('trailing', 'a cascade needs at least one trailing vine');
  }
  const accents = accentList(input.accents, extras, fail);

  const wrap = finishing(input.wrap, 'wrap', { id: 'kraft' }, extras, fail);
  const ribbon = finishing(input.ribbon, 'ribbon', { id: 'satin', style: 'bow' }, extras, fail);
  const note = noteOf(input.note, fail);
  const song = songOf(input.song, fail);
  const paper = input.paper === undefined ? 'night' : input.paper;
  if (!PAPERS.includes(paper)) fail('paper', 'must be cream or night');

  if (errors.length) return { ok: false, bouquet: null, errors };
  /** @type {Bouquet} */
  const bouquet = {
    version, layoutVersion, seed, shape, stems, filler, greenery,
    trailing, wrap, ribbon, accents,
    ...(note && { note }),
    ...(song && { song }),
    ...(paper === 'cream' && { paper }),
  };
  return { ok: true, bouquet, errors: [] };
}

/** One line per error, e.g. `stems[1].color: "teal" is not a colour of tulip`. */
export function formatErrors(errors) {
  return errors.map((e) => (e.path ? `${e.path}: ${e.message}` : e.message)).join('\n');
}

function stemList(value, flowers, fail) {
  if (value === undefined) {
    fail('stems', 'add at least one flower');
    return [];
  }
  if (!Array.isArray(value)) {
    fail('stems', 'must be a list');
    return [];
  }
  if (value.length === 0) fail('stems', 'add at least one flower');

  const out = [];
  const seen = new Map();
  value.forEach((entry, i) => {
    const path = `stems[${i}]`;
    if (!isObject(entry)) return fail(path, 'must be an object');
    unknownKeys(entry, ['flower', 'color', 'count'], path, fail);
    const flower = flowers.find((f) => f.id === entry.flower);
    if (!flower) return fail(`${path}.flower`, `unknown flower ${quote(entry.flower)}`);

    const color = entry.color ?? flower.colors[0].id;
    if (!flower.colors.some((c) => c.id === color)) {
      fail(`${path}.color`, `${quote(color)} is not a colour of ${flower.id}`);
      return;
    }
    const count = countOf(entry.count, `${path}.count`, fail);
    const key = `${flower.id}|${color}`;
    if (seen.has(key)) return fail(path, `duplicates stems[${seen.get(key)}]`);
    seen.set(key, i);
    if (count !== null) out.push({ flower: flower.id, color, count });
  });

  const total = out.reduce((s, e) => s + e.count, 0);
  if (total > LIMITS.stems) fail('stems', `has ${total} stems; the most is ${LIMITS.stems}`);
  return out;
}

function extraList(value, kind, extras, fail) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    fail(kind, 'must be a list');
    return [];
  }
  const out = [];
  const seen = new Map();
  value.forEach((entry, i) => {
    const path = `${kind}[${i}]`;
    if (!isObject(entry)) return fail(path, 'must be an object');
    unknownKeys(entry, ['id', 'count'], path, fail);
    const extra = extras.find((e) => e.id === entry.id);
    if (!extra) return fail(`${path}.id`, `unknown ${kind} ${quote(entry.id)}`);
    if (extra.kind !== kind) return fail(`${path}.id`, `"${extra.id}" is ${extra.kind}, not ${kind}`);
    const count = countOf(entry.count, `${path}.count`, fail);
    if (seen.has(extra.id)) return fail(path, `duplicates ${kind}[${seen.get(extra.id)}]`);
    seen.set(extra.id, i);
    if (count !== null) out.push({ id: extra.id, count });
  });
  return out;
}

/** Wrap or ribbon: an id from the catalog (or "none"), a colour and, for ribbons, a style. */
function finishing(value, kind, fallback, extras, fail) {
  const v = value ?? fallback;
  if (!isObject(v)) {
    fail(kind, 'must be an object');
    return null;
  }
  const keys = kind === 'ribbon' ? ['id', 'color', 'style'] : ['id', 'color'];
  unknownKeys(v, keys, kind, fail);
  const id = v.id ?? fallback.id;
  // "none" carries nothing else; a stale colour or style from the creator is dropped.
  if (id === 'none') return { id: 'none' };

  const entry = extras.find((e) => e.id === id && e.kind === kind);
  if (!entry) {
    fail(`${kind}.id`, `unknown ${kind} ${quote(id)}`);
    return null;
  }
  const color = v.color ?? entry.defaultColor;
  if (typeof color !== 'string' || !HEX.test(color)) fail(`${kind}.color`, 'must be a colour like #c8a27a');
  const out = { id, color: typeof color === 'string' ? color.toLowerCase() : color };
  if (kind === 'ribbon') {
    const style = v.style ?? fallback.style;
    const styles = entry.styles ?? RIBBON_STYLES;
    if (!styles.includes(style)) fail('ribbon.style', `must be one of ${styles.join(', ')}`);
    out.style = style;
  }
  return out;
}

function noteOf(value, fail) {
  if (value === undefined || value === null) return null;
  if (!isObject(value)) {
    fail('note', 'must be an object');
    return null;
  }
  unknownKeys(value, ['to', 'from', 'message'], 'note', fail);
  const out = {};
  for (const key of ['to', 'from', 'message']) {
    const raw = value[key];
    if (raw === undefined || raw === null) continue;
    if (typeof raw !== 'string') {
      fail(`note.${key}`, 'must be text');
      continue;
    }
    const text = key === 'message' ? cleanMessage(raw) : cleanLine(raw);
    const len = [...text].length; // code points, so an emoji counts once
    if (len > LIMITS[key]) fail(`note.${key}`, `is ${len} characters; the most is ${LIMITS[key]}`);
    if (text) out[key] = text;
  }
  return Object.keys(out).length ? out : null;
}

function songOf(value, fail) {
  if (value === undefined || value === null) return null;
  if (!isObject(value)) {
    fail('song', 'must be an object');
    return null;
  }
  unknownKeys(value, ['spotifyTrackId'], 'song', fail);
  const id = value.spotifyTrackId;
  if (id === undefined || id === null || id === '') return null;
  if (typeof id !== 'string' || !TRACK_ID.test(id)) {
    fail('song.spotifyTrackId', 'must be a Spotify track id (22 letters and digits)');
    return null;
  }
  return { spotifyTrackId: id };
}

/** Accents: a list of accent ids, e.g. ["pearls", "brooch"], each at most once. */
function accentList(value, extras, fail) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    fail('accents', 'must be a list');
    return [];
  }
  const out = [];
  value.forEach((id, i) => {
    const path = `accents[${i}]`;
    const extra = extras.find((e) => e.id === id);
    if (!extra) return fail(path, `unknown accent ${quote(id)}`);
    if (extra.kind !== 'accent') return fail(path, `"${extra.id}" is ${extra.kind}, not an accent`);
    const seen = out.indexOf(extra.id);
    if (seen >= 0) return fail(path, `duplicates accents[${value.indexOf(id)}]`);
    out.push(extra.id);
  });
  return out;
}

function countOf(value, path, fail) {
  const count = value ?? 1;
  if (!Number.isInteger(count) || count < LIMITS.minCount || count > LIMITS.maxCount) {
    fail(path, `must be a whole number from ${LIMITS.minCount} to ${LIMITS.maxCount}`);
    return null;
  }
  return count;
}

function unknownKeys(obj, allowed, path, fail) {
  for (const key of Object.keys(obj)) {
    if (!allowed.includes(key)) fail(path ? `${path}.${key}` : key, 'is not a bouquet field');
  }
}

// Names, one line: control characters and runs of whitespace become one space.
const cleanLine = (s) => s.replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim();
// Messages keep line breaks (CRLF → LF) but lose other control characters.
const cleanMessage = (s) => s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim();

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const quote = (v) => (typeof v === 'string' ? `"${v}"` : String(v));

function defaultRandomSeed() {
  const c = globalThis.crypto;
  if (c?.getRandomValues) return c.getRandomValues(new Uint32Array(1))[0];
  return Math.floor(Math.random() * 2 ** 32);
}
