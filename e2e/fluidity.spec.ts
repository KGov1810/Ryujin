import { expect, test } from '@playwright/test';

for (const method of [1, 2, 3]) {
  test(`method ${method} plays the demonstration battle`, async ({ page }) => {
    const problems: string[] = [];
    page.on('pageerror', ({ message }) => problems.push(message));
    page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
    await page.goto(`/fluidity.html?method=${method}`);
    await expect(page.locator('#game-rate')).toHaveText(/^\d+ images par seconde$/, { timeout: 60_000 });
    await expect(page.locator('#page-rate')).toHaveText(/^\d+ images par seconde/);
    await expect(page.getByRole('link', { name: `Méthode ${method}` })).toHaveAttribute('aria-current', 'page');
    const early = await page.locator('#scene').screenshot();
    await page.waitForTimeout(700);
    expect((await page.locator('#scene').screenshot()).equals(early)).toBe(false);
    expect(problems).toEqual([]);
  });
}
