import { expect, test } from '@playwright/test';

test('the reading progress bar follows scrolling through the article', async ({ page }) => {
  await page.goto('./articles/loss_function_article/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  const progress = page.getByRole('progressbar', { name: 'Reading progress' });
  await expect(progress).toHaveAttribute('aria-valuenow', '0');
  await expect(progress).toBeInViewport();
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight / 2, behavior: 'instant' }));
  await expect.poll(async () => Number(await progress.getAttribute('aria-valuenow'))).toBeGreaterThan(0);
  await expect.poll(async () => Number(await progress.getAttribute('aria-valuenow'))).toBeLessThan(100);
  await expect(progress).toBeInViewport();
  await page.getByRole('article').getByRole('link', { name: 'Back to articles', exact: true }).scrollIntoViewIfNeeded();
  await expect(progress).toHaveAttribute('aria-valuenow', '100');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
