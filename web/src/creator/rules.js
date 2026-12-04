// The creator's rules, apart from the screens that show them: the caps on
// counts, what blocks a step, the soft hints from the bouquet research, and
// the words used for a bouquet and its meanings. DOM-free, so it is tested
// in Node.
// Contract: docs/architecture/bouquet-creator.md.
import { LIMITS } from '../bouquet/schema.js';

/** Wrap and ribbon colours offered, each led by the catalog default. */
export const SWATCHES = Object.freeze({
  wrap: Object.freeze(['#c8a27a', '#efe6d6', '#8f6a4a', '#d9b8c4', '#2f3b2c']),
  ribbon: Object.freeze(['#e3859c', '#f2efe8', '#c9a868', '#6f2a3a', '#7d9bb8']),
});

const sum = (list) => (list ?? []).reduce((s, e) => s + e.count, 0);
export const stemTotal = (b) => sum(b.stems);
export const extrasTotal = (b) => sum(b.filler) + sum(b.greenery);
export const trailingTotal = (b) => sum(b.trailing);

/** Code points, as the schema counts a note. */
export const textLength = (s) => [...String(s ?? '')].length;

const ENTRY_FULL = `${LIMITS.maxCount} is the most for one kind`;
/** The cap a list shares with others, and what to say when it is reached. */
function listCap(b, list) {
  if (list === 'stems') return { left: LIMITS.stems - stemTotal(b), reason: `${LIMITS.stems} flowers is the most for one bouquet` };
  if (list === 'trailing') return { left: LIMITS.trailing - trailingTotal(b), reason: `${LIMITS.trailing} vines is the most for one bouquet` };
  return { left: LIMITS.extras - extrasTotal(b), reason: `${LIMITS.extras} is the most greenery and filler for one bouquet` };
}

/**
 * @param {'stems' | 'filler' | 'greenery' | 'trailing'} list
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function canIncrease(b, list, index) {
  if ((b[list]?.[index]?.count ?? 0) >= LIMITS.maxCount) return { ok: false, reason: ENTRY_FULL };
  const cap = listCap(b, list);
  return cap.left > 0 ? { ok: true } : { ok: false, reason: cap.reason };
}

/** Whether one more entry (count 1) fits in a list. */
export function canAdd(b, list) {
  const cap = listCap(b, list);
  return cap.left > 0 ? { ok: true } : { ok: false, reason: cap.reason };
}

/**
 * What stops the sender leaving a step, or null.
 * @param {'shape' | 'flowers' | 'greenery' | 'finishing' | 'note' | 'send'} step
 */
export function blocker(step, b) {
  if (step === 'flowers' && stemTotal(b) === 0) return 'Add at least one flower';
  return null;
}

const flowerOf = (id, catalogs) => catalogs.flowers.find((f) => f.id === id);
const stemsWithRole = (b, catalogs, role) => (b.stems ?? [])
  .filter((e) => flowerOf(e.flower, catalogs)?.role === role)
  .reduce((s, e) => s + e.count, 0);

/** The research rule of thumb for flowers: a focal flower, and about twice as many secondary. */
export function balanceHint(b, catalogs) {
  const focal = stemsWithRole(b, catalogs, 'focal');
  if (focal === 0) {
    const names = catalogs.flowers.filter((f) => f.role === 'focal').map((f) => f.name.toLowerCase());
    return `A focal flower (${names.slice(0, -1).join(', ')} or ${names.at(-1)}) gives the bouquet a centre.`;
  }
  if (stemsWithRole(b, catalogs, 'secondary') < focal) {
    return 'Secondary flowers, about twice as many as the focal ones, fill out the shape.';
  }
  return null;
}

/** Filler is about three stems for each focal one; hint below two. */
export function fillerHint(b, catalogs) {
  const focal = stemsWithRole(b, catalogs, 'focal');
  if (focal === 0 || sum(b.filler) >= 2 * focal) return null;
  return "Filler such as baby's breath, about 3 for each focal flower, softens the gaps.";
}

/** Vines a cascade gets when it is picked with none: the schema needs at least one. */
const CASCADE_VINES = Object.freeze([{ id: 'ivy', count: 2 }]);

/**
 * The bouquet in another shape. A cascade is its trailing vines, and the
 * schema refuses one without, so picking cascade with no vines adds ivy.
 * @returns {object} a new bouquet; the input is not changed
 */
export function withShape(b, shape) {
  const out = { ...b, shape };
  if (shape === 'cascade' && trailingTotal(b) === 0) out.trailing = CASCADE_VINES.map((v) => ({ ...v }));
  return out;
}

/** Whether one can be taken off an entry: a cascade keeps at least one vine. */
export function canDecrease(b, list, _index) {
  if (list === 'trailing' && b.shape === 'cascade' && trailingTotal(b) <= 1) {
    return { ok: false, reason: 'A cascade needs at least one vine' };
  }
  return { ok: true };
}

export function cascadeHint(b) {
  return b.shape === 'cascade' ? 'A cascade trails vines down the front; change them in step 3.' : null;
}

const capitalise = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const extraOf = (id, catalogs) => catalogs.extras.find((e) => e.id === id);

/** "Red rose · romantic love": the colour's meaning when it has one, else the flower's. */
export function meaningLine(entry, catalogs) {
  if (entry.flower) {
    const f = flowerOf(entry.flower, catalogs);
    const colour = f.colors.find((c) => c.id === entry.color);
    return `${capitalise(entry.color)} ${f.name.toLowerCase()} · ${lowerFirst(colour?.meaning ?? f.meaning)}`;
  }
  const x = extraOf(entry.id, catalogs);
  return `${x.name} · ${lowerFirst(x.meaning ?? '')}`;
}

/** Flower names as counted: roses, daisies; ranunculus and lavender don't change. */
function plural(name, count) {
  if (count === 1 || name === 'ranunculus' || name === 'lavender') return name;
  return name.endsWith('y') ? `${name.slice(0, -1)}ies` : `${name}s`;
}

/**
 * The bouquet in words, for the preview's label and the send step:
 * "3 red roses, 3 baby's breath, 3 eucalyptus, kraft paper, satin ribbon (bow)".
 */
export function describeBouquet(b, catalogs) {
  const parts = (b.stems ?? []).map((e) => `${e.count} ${e.color} ${plural(flowerOf(e.flower, catalogs).name.toLowerCase(), e.count)}`);
  for (const list of ['filler', 'greenery', 'trailing']) {
    for (const e of b[list] ?? []) parts.push(`${e.count} ${extraOf(e.id, catalogs).name.toLowerCase()}`);
  }
  if (b.wrap?.id === 'none') parts.push('bare stems');
  else if (b.wrap) parts.push(extraOf(b.wrap.id, catalogs).name.toLowerCase());
  if (b.ribbon && b.ribbon.id !== 'none') {
    parts.push(`${extraOf(b.ribbon.id, catalogs).name.toLowerCase()}${b.ribbon.style ? ` (${b.ribbon.style})` : ''}`);
  }
  for (const id of b.accents ?? []) parts.push(extraOf(id, catalogs).name.toLowerCase());
  return parts.join(', ');
}
