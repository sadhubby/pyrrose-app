import { describe, expect, it } from 'vitest';
import { waitForVersion } from '../scripts/waitForDeploy.js';

const URL_ = 'https://example.test/pyrrose-app/';
const json = (body) => ({ ok: true, status: 200, text: async () => JSON.stringify(body) });

/** A fake clock: sleep advances it instead of waiting. */
function clock() {
  let now = 0;
  return { now: () => now, sleep: async (ms) => { now += ms; } };
}

describe('waitForVersion', () => {
  it('resolves once the live sha matches', async () => {
    const replies = [json({ sha: 'old' }), json({ sha: 'new' })];
    const asked = [];
    const fetchFn = async (url, init) => { asked.push({ url, init }); return replies.shift(); };
    const c = clock();
    const r = await waitForVersion({ url: URL_, sha: 'new', fetchFn, sleep: c.sleep, now: c.now });
    expect(r).toEqual({ sha: 'new', tries: 2 });
    expect(asked[0].url).toMatch(/^https:\/\/example\.test\/pyrrose-app\/version\.json\?t=\d+$/);
    expect(asked[0].init).toEqual({ cache: 'no-store' });
  });

  it('treats 404 and bad JSON as not yet', async () => {
    const replies = [
      { ok: false, status: 404, text: async () => 'Not Found' },
      { ok: true, status: 200, text: async () => '<html>' },
      Promise.reject(new TypeError('fetch failed')),
      json({ sha: 'new' }),
    ];
    const fetchFn = async () => replies.shift();
    const c = clock();
    const r = await waitForVersion({ url: URL_, sha: 'new', fetchFn, sleep: c.sleep, now: c.now });
    expect(r).toEqual({ sha: 'new', tries: 4 });
  });

  it('gives up after the timeout', async () => {
    const fetchFn = async () => json({ sha: 'old' });
    const c = clock();
    await expect(waitForVersion({ url: URL_, sha: 'new', fetchFn, sleep: c.sleep, now: c.now }))
      .rejects.toThrow('live site still on old after 600 s');
  });

  it('says nothing when the site never answered', async () => {
    const fetchFn = async () => ({ ok: false, status: 404, text: async () => '' });
    const c = clock();
    await expect(waitForVersion({ url: URL_, sha: 'new', fetchFn, sleep: c.sleep, now: c.now, timeoutMs: 60_000 }))
      .rejects.toThrow('live site still on nothing after 60 s');
  });
});
