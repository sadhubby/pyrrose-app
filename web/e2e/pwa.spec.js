import { test, expect } from './fixtures.js';
import { GOLDEN } from '../test/fixtures/links.js';

// The one file that lets the service worker run: offline use is what it
// tests. Chromium is enough; the install path doesn't differ per device.
test.use({ serviceWorkers: 'allow' });
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'service worker checks run on desktop only');
});

test('has a manifest that starts on the creator', async ({ page }) => {
  await page.goto('');
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  expect(href).toBeTruthy();
  const res = await page.request.get(new URL(href, page.url()).href);
  expect(res.status()).toBe(200);
  expect((await res.json()).start_url).toBe('./create/');
});

test('opens a bouquet link offline', async ({ page, context }) => {
  await page.goto('');
  const ready = await page.evaluate(() => Promise.race([
    navigator.serviceWorker.ready.then(() => true),
    new Promise((resolve) => setTimeout(() => resolve(false), 15_000)),
  ]));
  expect(ready).toBe(true);
  await context.setOffline(true);
  await page.goto(`b/#${GOLDEN}`);
  await expect(page.locator('#card-title')).toHaveText('A bouquet from Sam');
});
