import { test, expect } from './fixtures.js';

// A new browser context has an empty localStorage, so the creator opens on
// Shape with the starter bouquet (3 red roses).

/** Goes from Shape to Flowers and adds a tulip from the picker. */
async function addTulip(page) {
  await page.goto('create/');
  await expect(page.locator('#step-title')).toHaveText('Shape');
  await page.locator('#next').click();
  await expect(page.locator('#step-title')).toHaveText('Flowers');
  await page.getByRole('button', { name: '+ add a flower' }).click();
  await page.locator('button.pick', { hasText: 'Tulip' }).click();
  await expect(page.locator('.entry .name', { hasText: /tulip/i })).toBeVisible();
}

test('makes a bouquet whose link opens it', async ({ page }) => {
  await addTulip(page);

  for (const title of ['Greenery and vines', 'Finishing', 'Note and song']) {
    await page.locator('#next').click();
    await expect(page.locator('#step-title')).toHaveText(title);
  }
  await page.getByPlaceholder('Their name').fill('Alex');
  await page.getByPlaceholder('Your name').fill('Sam');
  await page.getByPlaceholder('A few words to go with it').fill('Made in CI');
  await page.locator('#next').click();
  await expect(page.locator('#step-title')).toHaveText('Send');

  const link = page.locator('input.link');
  await expect(link).toHaveValue(/\/pyrrose-app\/b\/#1\.[A-Za-z0-9_-]+$/);
  await page.goto(await link.inputValue());

  await expect(page.locator('#card-title')).toHaveText('A bouquet from Sam');
  await page.locator('#card-open').click();
  await expect(page.locator('main.viewer')).toHaveAttribute('data-state', 'bouquet');
  await expect(page.locator('#note-message')).toContainText('Made in CI');
  await expect(page.locator('#groups-a11y')).toContainText(/tulip/i);
});

test('keeps the draft after a reload', async ({ page }) => {
  await addTulip(page);
  await page.reload();
  await expect(page.locator('#step-title')).toHaveText('Flowers');
  await expect(page.locator('.entry .name', { hasText: /tulip/i })).toBeVisible();
});
