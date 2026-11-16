import { expect, test } from '@playwright/test';
import sharp from 'sharp';

test('the sketch has real transparency instead of a sky or ground background', async () => {
  const image = sharp('images/meadow-sketch.png');
  expect((await image.metadata()).hasAlpha).toBe(true);
  const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect([info.width, info.height]).toEqual([1199, 672]);
  for (const [x, y] of [[100, 100], [50, 340], [430, 350], [900, 500], [200, 294]]) {
    expect(data[(y * info.width + x) * 4 + 3], `removed background at ${x},${y}`).toBe(0);
  }
  for (const [x, y] of [[870, 145], [855, 210], [1030, 48], [953, 143]]) {
    expect(data[(y * info.width + x) * 4 + 3], `retained subject at ${x},${y}`).toBeGreaterThan(200);
  }
});

test('the bottom sketch is static and the text column sits on the left', async ({ page }) => {
  await page.goto('./');
  const profile = page.getByRole('banner').getByRole('link', { name: 'GitHub profile of alan1x' });
  await expect(profile).toHaveAttribute('href', 'https://github.com/alan1x');
  expect((await profile.boundingBox())!.y).toBeLessThan(60);
  const sketch = page.getByRole('img', { name: 'Ink sketch of grass, a kid and birds' });
  await expect(sketch).toBeVisible();
  await expect.poll(() => sketch.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1199);
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /landscape animation/ })).toHaveCount(0);
  expect(await sketch.evaluate(element => ({ mask: getComputedStyle(element).maskImage, filter: getComputedStyle(element).filter, animation: getComputedStyle(element).animationName }))).toEqual({ mask: 'none', filter: 'none', animation: 'none' });
  expect((await page.getByRole('main').boundingBox())!.x).toBeLessThanOrEqual(64);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath('home-sketch.png'), fullPage: true });
});

test('the same sketch works without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(baseURL!);
  await expect(page.getByRole('img', { name: 'Ink sketch of grass, a kid and birds' })).toBeVisible();
  await context.close();
});
