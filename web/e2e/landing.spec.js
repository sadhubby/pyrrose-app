import { test, expect } from './fixtures.js';

test('links to the creator', async ({ page }) => {
  await page.goto('');
  await expect(page.locator('h1')).toHaveText('pyrrose');
  await page.locator('#make').click();
  await expect(page).toHaveURL(/\/create\/$/);
});
