import { expect, test } from '@playwright/test';

test('the left contents rail follows reading progress', async ({ page }, testInfo) => {
  await page.goto('./articles/loss_function_article/');
  const navigation = page.getByRole('complementary', { name: 'Article navigation' });
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  if (testInfo.project.name === 'desktop') {
    expect((await navigation.boundingBox())!.x).toBeLessThan(40);
  }
  const progress = navigation.getByRole('progressbar', { name: 'Reading progress' });
  await expect(progress).toHaveAttribute('aria-valuenow', '0');
  const section = page.getByRole('heading', { name: 'The algebraic collapse', exact: true });
  await section.scrollIntoViewIfNeeded();
  await navigation.getByRole('link', { name: 'The algebraic collapse', exact: true }).click();
  await expect(navigation.getByRole('link', { name: 'The algebraic collapse', exact: true })).toHaveAttribute('aria-current', 'location');
  await expect.poll(async () => Number(await progress.getAttribute('aria-valuenow'))).toBeGreaterThan(0);
  await page.getByRole('article').getByRole('link', { name: 'Back to articles', exact: true }).scrollIntoViewIfNeeded();
  await expect(progress).toHaveAttribute('aria-valuenow', '100');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
