// Waits until the live site serves the commit that was just deployed, by
// reading its version.json (written by pages.yml). Pages' CDN can serve the
// old build for minutes, so the live check runs only after this resolves.
//   node scripts/waitForDeploy.js <siteUrl> <sha>   → exit 0 on a match, 1 on timeout
// Plan: docs/architecture/ci-health-analytics.md (Task 3.1).
import { pathToFileURL } from 'node:url';

/**
 * @param {object} o
 * @param {string} o.url        site address, ending in '/'
 * @param {string} o.sha        the commit to wait for
 * @param {typeof fetch} [o.fetchFn]
 * @param {(ms: number) => Promise<void>} [o.sleep]
 * @param {() => number} [o.now] clock in ms (tests pass a fake one)
 * @param {number} [o.timeoutMs]
 * @param {number} [o.intervalMs]
 * @returns {Promise<{ sha: string, tries: number }>}
 */
export async function waitForVersion({
  url, sha, fetchFn = fetch,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = Date.now, timeoutMs = 600_000, intervalMs = 15_000,
}) {
  const deadline = now() + timeoutMs;
  /** @type {string | null} */
  let lastSha = null;
  for (let tries = 1; ; tries++) {
    const live = await liveSha(fetchFn, `${url}version.json?t=${now()}`);
    if (live !== null) lastSha = live;
    if (live === sha) return { sha, tries };
    if (now() + intervalMs > deadline) break;
    await sleep(intervalMs);
  }
  throw new Error(`live site still on ${lastSha ?? 'nothing'} after ${timeoutMs / 1000} s`);
}

/** The sha in version.json, or null for "not yet" (404, network error, bad JSON). */
async function liveSha(fetchFn, address) {
  try {
    const res = await fetchFn(address, { cache: 'no-store' });
    if (!res.ok) return null;
    const sha = JSON.parse(await res.text()).sha;
    return typeof sha === 'string' ? sha : null;
  } catch {
    return null;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [siteUrl, sha] = process.argv.slice(2);
  if (!siteUrl || !sha) {
    console.error('usage: node scripts/waitForDeploy.js <siteUrl> <sha>');
    process.exit(1);
  }
  try {
    const r = await waitForVersion({ url: siteUrl.endsWith('/') ? siteUrl : `${siteUrl}/`, sha });
    console.log(`live site is on ${r.sha} (after ${r.tries} ${r.tries === 1 ? 'try' : 'tries'})`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
