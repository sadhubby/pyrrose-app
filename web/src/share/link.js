// Share links: the whole bouquet travels in the URL fragment, so a link
// works with no server and the note never reaches one (browsers don't send
// the fragment). Format `1.<data>`: the validated bouquet as JSON,
// deflate-raw, base64url without padding. CompressionStream exists in
// browsers, Node and Deno, so this file is DOM-free.
// Contract: docs/architecture/bouquet-creator.md.
import { validateBouquet } from '../bouquet/schema.js';

export const LINK_VERSION = '1';
/** Far above any real bouquet (about 420 characters with a full note); stops abuse. */
const MAX_FRAGMENT = 8192;
/** Said where links can't be made or opened (Safari before 16.4, Firefox before 113). */
export const OLD_BROWSER = "This browser can't make or open bouquet links. Update it, or try another browser.";

/** Whether this browser has the deflate-raw streams links are made with. */
export function linksSupported() {
  try {
    new CompressionStream('deflate-raw');
    new DecompressionStream('deflate-raw');
    return true;
  } catch {
    return false;
  }
}

async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

function toBase64Url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const s = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (ch) => ch.charCodeAt(0));
}

/**
 * Packs any text the way a link does. `encodeBouquet` uses it; tests use it
 * to make well-formed links that hold bad content.
 * @param {string} text
 * @returns {Promise<string>}
 */
export async function packText(text) {
  const bytes = await pipe(new TextEncoder().encode(text), new CompressionStream('deflate-raw'));
  return `${LINK_VERSION}.${toBase64Url(bytes)}`;
}

/**
 * @param {object} bouquet a bouquet that passed validateBouquet
 * @returns {Promise<string>} the fragment, without '#'
 */
export const encodeBouquet = (bouquet) => packText(JSON.stringify(bouquet));

/**
 * Never throws: every way a link can be broken gives a reason.
 * @param {string} fragment with or without a leading '#'
 * @param {{ flowers: object[], extras: object[] }} catalogs
 * @returns {Promise<{ ok: true, bouquet: object } | { ok: false, reason: string }>}
 */
export async function decodeBouquet(fragment, catalogs) {
  const text = String(fragment ?? '').replace(/^#/, '');
  if (!text) return { ok: false, reason: 'The link has no bouquet in it.' };
  if (text.length > MAX_FRAGMENT) return { ok: false, reason: 'The link is too long to be a bouquet.' };
  const dot = text.indexOf('.');
  if (dot < 0 || text.slice(0, dot) !== LINK_VERSION) {
    return { ok: false, reason: 'The link was made by a different version of Pyrrose.' };
  }
  if (!linksSupported()) return { ok: false, reason: OLD_BROWSER };
  let json;
  try {
    const bytes = await pipe(fromBase64Url(text.slice(dot + 1)), new DecompressionStream('deflate-raw'));
    json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, reason: 'The link is incomplete; it may have been cut off when copied.' };
  }
  let input;
  try {
    input = JSON.parse(json);
  } catch {
    return { ok: false, reason: 'The link is damaged.' };
  }
  const r = validateBouquet(input, catalogs);
  if (!r.ok) return { ok: false, reason: `The bouquet in the link isn't valid: ${r.errors[0].path} ${r.errors[0].message}.` };
  return { ok: true, bouquet: r.bouquet };
}
