import { expect, test } from '@playwright/test';

test('a thousand games end exactly like the reference', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Tester ce téléphone' }).click();
  await expect(page.locator('#check-report')).toContainText('Compatible', { timeout: 220_000 });
});
