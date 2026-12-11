// Shared fixtures for every browser test. All of them run automatically:
// - Spotify embeds get an empty page, so tests stay off the network
//   (answering rather than aborting avoids console errors).
// - Analytics count requests (Phase 5) are answered here and recorded in
//   `countRequests`, so our own checks never count as visits.
// - Any page error or console.error fails the test.
import { test as base, expect } from '@playwright/test';

export const test = base.extend({
  spotify: [async ({ page }, use) => {
    await page.route('**/open.spotify.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>stub</title>' }));
    await use();
  }, { auto: true }],

  countRequests: [async ({ page }, use) => {
    /** @type {string[]} */
    const urls = [];
    await page.route('**/count?**', (route) => {
      urls.push(route.request().url());
      return route.fulfill({ status: 204 });
    });
    await use(urls);
  }, { auto: true }],

  pageErrors: [async ({ page }, use) => {
    /** @type {string[]} */
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
    await use(errors);
    expect(errors).toEqual([]);
  }, { auto: true }],
});

export { expect };
