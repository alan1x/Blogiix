import { expect, test } from '@playwright/test';

test('ink cutouts have depth and respect reduced motion', async ({ page }, testInfo) => {
  await page.goto('./');
  const scene = page.getByRole('img', { name: 'A figure overlooking a cloud-filled coast, drawn in ink' });
  const layers = scene.locator('img');
  await expect(layers).toHaveCount(4);
  const position = () => layers.evaluateAll(images => images.map(image => image.getBoundingClientRect().x));
  const before = await position();
  const bounds = (await scene.boundingBox())!;
  if (testInfo.project.name === 'desktop') {
    await page.mouse.move(bounds.x + bounds.width * 0.9, bounds.y + bounds.height * 0.4);
    await expect.poll(async () => Math.abs((await position())[3] - before[3])).toBeGreaterThan(1);
    const after = await position();
    expect(Math.abs(after[3] - before[3])).toBeGreaterThan(Math.abs(after[0] - before[0]));
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reduced = await position();
  await page.mouse.move(bounds.x + bounds.width * 0.1, bounds.y + bounds.height * 0.6);
  await expect.poll(position).toEqual(reduced);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('ink layers remain visible without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(baseURL!);
  const scene = page.getByRole('img', { name: 'A figure overlooking a cloud-filled coast, drawn in ink' });
  await expect(scene).toBeVisible();
  await expect(scene.locator('img')).toHaveCount(4);
  await expect.poll(() => scene.locator('img').evaluateAll(images => images.every(image => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0))).toBe(true);
  await context.close();
});
