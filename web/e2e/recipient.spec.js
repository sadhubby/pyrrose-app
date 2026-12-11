import { test, expect } from './fixtures.js';
import { GOLDEN } from '../test/fixtures/links.js';

test('opens the golden link and shows a flower meaning', async ({ page }, testInfo) => {
  await page.goto(`b/#${GOLDEN}`);
  await expect(page.locator('#card-title')).toHaveText('A bouquet from Sam');
  await page.locator('#card-open').click();
  await expect(page.locator('main.viewer')).toHaveAttribute('data-state', 'bouquet');
  await expect(page.locator('#note-message')).toContainText('For you, always.');

  // The list is for keyboard and screen-reader users: hidden until focus
  // moves into it, so a test reaches it the same way they do.
  const first = page.locator('#groups-a11y button').first();
  await first.focus();
  await first.press('Enter');
  await expect(page.locator('#strip')).toBeVisible();
  await expect(page.locator('#strip-name')).not.toBeEmpty();
  await expect(page.locator('#strip-meaning')).not.toBeEmpty();

  await testInfo.attach('bouquet', { body: await page.screenshot(), contentType: 'image/png' });
});

const BROKEN = [
  { path: 'b/', reason: 'The link has no bouquet in it.' },
  { path: 'b/#2.abc', reason: 'different version of Pyrrose' },
  { path: 'b/#1.!!!!', reason: 'may have been cut off' },
];

for (const { path, reason } of BROKEN) {
  test(`explains a broken link: ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('main.viewer')).toHaveAttribute('data-state', 'problem');
    await expect(page.locator('#problem')).toBeVisible();
    await expect(page.locator('#problem-reason')).toContainText(reason);
  });
}
