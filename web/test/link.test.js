import { afterEach, describe, expect, it, vi } from 'vitest';
import flowerCatalog from '../src/catalog/flowers.json';
import extrasCatalog from '../src/catalog/extras.json';
import { buildBouquet } from '../src/bouquet/build.js';
import { validateBouquet } from '../src/bouquet/schema.js';
import { createCamera } from '../src/engine/math.js';
import { createGrid, RAMPS, render } from '../src/engine/raster.js';
import { toText } from '../src/engine/export.js';
import { decodeBouquet, encodeBouquet, LINK_VERSION, linksSupported, OLD_BROWSER, packText } from '../src/share/link.js';
import { PRESETS } from '../src/lab/presets.js';
import { GOLDEN, GOLDEN_BOUQUET } from './fixtures/links.js';

const catalogs = { flowers: flowerCatalog.flowers, extras: extrasCatalog.extras };
const valid = (input) => {
  const r = validateBouquet(input, catalogs);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.bouquet;
};
const mixed = valid({
  ...PRESETS.find((p) => p.id === 'mixed').bouquet,
  seed: 48213,
  note: { to: 'Alex', from: 'Sam', message: 'Happy birthday! These made me think of you.' },
  song: { spotifyTrackId: '4uLU6hMCjMI75M1A2tKUQC' },
});

function draw(bouquet) {
  const { cloud, bounds } = buildBouquet(bouquet, catalogs, { detail: 0.5 });
  const grid = createGrid(100, 50);
  render(cloud, createCamera({ target: bounds.center, yaw: 0.6, pitch: 0.3, distance: Math.max(...bounds.size) * 2 }), grid);
  return toText(grid, RAMPS.classic);
}

describe('share link', () => {
  it('round-trips a full bouquet', async () => {
    const fragment = await encodeBouquet(mixed);
    expect(fragment.startsWith(`${LINK_VERSION}.`)).toBe(true);
    expect(fragment).toMatch(/^1\.[A-Za-z0-9_-]+$/);
    const r = await decodeBouquet(fragment, catalogs);
    expect(r).toEqual({ ok: true, bouquet: mixed });
    expect(await decodeBouquet(`#${fragment}`, catalogs)).toEqual(r);
  });

  it('draws the same grid after the round trip', async () => {
    const r = await decodeBouquet(await encodeBouquet(mixed), catalogs);
    expect(draw(r.bouquet)).toBe(draw(mixed));
  });

  it('keeps emoji and non-Latin text exact', async () => {
    const b = valid({ ...mixed, note: { message: '🌹 ありがとう — für dich' } });
    const r = await decodeBouquet(await encodeBouquet(b), catalogs);
    expect(r.bouquet.note.message).toBe('🌹 ありがとう — für dich');
  });

  it('round-trips cream paper', async () => {
    const b = valid({ ...mixed, paper: 'cream' });
    const r = await decodeBouquet(await encodeBouquet(b), catalogs);
    expect(r.bouquet.paper).toBe('cream');
  });

  it('gives a night bouquet the same link as before', async () => {
    expect(await encodeBouquet(valid(GOLDEN_BOUQUET))).toBe(GOLDEN);
  });

  it('decodes the golden link', async () => {
    expect(await decodeBouquet(GOLDEN, catalogs)).toEqual({ ok: true, bouquet: GOLDEN_BOUQUET });
  });

  it('rejects broken links with a reason', async () => {
    const good = await encodeBouquet(mixed);
    const broken = [
      '', '2.abc', '1.!!!', good.slice(0, Math.floor(good.length / 2)),
      await packText('not json'), await packText(JSON.stringify({ stems: [] })),
    ];
    for (const fragment of broken) {
      const r = await decodeBouquet(fragment, catalogs);
      expect(r.ok, fragment).toBe(false);
      expect(r.reason, fragment).toMatch(/\w/);
    }
  });

  it('is short', async () => {
    expect((await encodeBouquet(mixed)).length).toBeLessThan(600);
  });
});

describe('browsers without deflate-raw streams', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('are detected', () => {
    expect(linksSupported()).toBe(true);
    vi.stubGlobal('CompressionStream', undefined);
    vi.stubGlobal('DecompressionStream', undefined);
    expect(linksSupported()).toBe(false);
  });

  it('are detected when the stream refuses deflate-raw', () => {
    const refuses = class { constructor() { throw new TypeError('Unsupported compression format'); } };
    vi.stubGlobal('CompressionStream', refuses);
    vi.stubGlobal('DecompressionStream', refuses);
    expect(linksSupported()).toBe(false);
  });

  it('get "update your browser", not "the link is broken"', async () => {
    const good = await encodeBouquet(mixed);
    vi.stubGlobal('DecompressionStream', undefined);
    expect(await decodeBouquet(good, catalogs)).toEqual({ ok: false, reason: OLD_BROWSER });
    expect(OLD_BROWSER).toMatch(/browser/);
  });
});
