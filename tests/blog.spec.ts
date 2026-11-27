import { expect, test } from '@playwright/test';

const title = 'Loss functions: different problems, the same equation';

test('only articles use the article Open Graph type', async ({ page }) => {
  for (const [path, type] of [['./', 'website'], ['./articles/loss_function_article/', 'article'], ['./404.html', 'website']]) {
    await page.goto(path);
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', type);
  }
});

test('the article opens from the index and renders mathematics', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  await page.goto('./');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('home.png'), fullPage: true });
  await page.getByRole('link', { name: title }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
  await expect(page.locator('.katex').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('text and equations work without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${baseURL}articles/loss_function_article/`);
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  await expect(page.locator('.katex').first()).toBeVisible();
  await context.close();
});
