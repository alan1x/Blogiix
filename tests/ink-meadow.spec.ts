import { expect, test } from '@playwright/test';

test('the bottom sketch is static and the text column sits on the left', async ({ page }) => {
  await page.goto('./');
  await expect(page).toHaveTitle('Blogiix');
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(page.locator('body')).toHaveCSS('color', 'rgb(0, 0, 0)');
  await expect(page.getByRole('link', { name: 'Loss functions: different problems, the same equation' })).toHaveCSS('color', 'rgb(0, 0, 0)');
  const profile = page.getByRole('banner').getByRole('link', { name: 'GitHub profile of alan1x' });
  await expect(profile).toHaveAttribute('href', 'https://github.com/alan1x');
  expect((await profile.boundingBox())!.y).toBeLessThan(60);
  const profileBox = (await profile.boundingBox())!;
  const titleBox = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
  expect(Math.abs(profileBox.y + profileBox.height / 2 - titleBox.y - titleBox.height / 2)).toBeLessThan(4);
  const sketch = page.getByRole('img', { name: 'Ink sketch of grass, a kid and birds' });
  expect(await page.locator('meta[name="viewport"]').getAttribute('content')).toContain('viewport-fit=cover');
  await expect(sketch).toBeVisible();
  await expect.poll(() => sketch.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(3840);
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /landscape animation/ })).toHaveCount(0);
  expect(await sketch.evaluate(element => ({ mask: getComputedStyle(element).maskImage, filter: getComputedStyle(element).filter, animation: getComputedStyle(element).animationName }))).toEqual({ mask: 'none', filter: 'none', animation: 'none' });
  expect((await page.getByRole('main').boundingBox())!.x).toBeLessThanOrEqual(64);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);
  await page.mouse.wheel(0, 1000);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  const sketchBox = (await sketch.boundingBox())!;
  expect(sketchBox.width).toBeCloseTo(await page.evaluate(() => innerWidth), 0);
  expect(sketchBox.height).toBeCloseTo(sketchBox.width * 2160 / 3840, 0);
  const expectedBottom = await page.evaluate(() => innerHeight * (matchMedia('(min-width: 1051px)').matches ? 1.36 : 1));
  expect(sketchBox.y + sketchBox.height).toBeCloseTo(expectedBottom, 0);
  await page.screenshot({ path: test.info().outputPath('home-sketch.png'), fullPage: true });
});

test('the same sketch works without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(baseURL!);
  await expect(page.getByRole('img', { name: 'Ink sketch of grass, a kid and birds' })).toBeVisible();
  await context.close();
});

test('all articles remain reachable in small portrait and landscape windows', async ({ page }) => {
  for (const viewport of [{ width: 320, height: 568 }, { width: 640, height: 360 }]) {
    await page.setViewportSize(viewport);
    await page.goto('./');
    const lastArticle = page.locator('.article-list a').last();
    const title = await lastArticle.innerText();
    await lastArticle.scrollIntoViewIfNeeded();
    await expect(lastArticle).toBeInViewport({ ratio: 1 });
    await lastArticle.click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
  }
});

test('the homepage can grow without clipping the article list', async ({ page }) => {
  await page.goto('./');
  await page.locator('.article-list').evaluate(list => {
    const article = list.lastElementChild!;
    for (let index = 0; index < 12; index++) list.append(article.cloneNode(true));
  });
  const lastArticle = page.locator('.article-list a').last();
  await lastArticle.scrollIntoViewIfNeeded();
  await expect(lastArticle).toBeInViewport({ ratio: 1 });
});
