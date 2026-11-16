import { expect, test } from '@playwright/test';
import sharp from 'sharp';

test('the motion mask is aligned, binary and protects the still subjects', async () => {
  const mask = sharp('images/ink-meadow-mask.png');
  const metadata = await mask.metadata();
  expect([metadata.width, metadata.height, metadata.hasAlpha]).toEqual([1199, 672, false]);
  const pixels = await mask.greyscale().raw().toBuffer();
  expect([...new Set(pixels)].sort((a, b) => a - b)).toEqual([0, 255]);
  for (const [x, y] of [[870, 145], [855, 210], [855, 270], [880, 460], [950, 600], [200, 294], [320, 280], [100, 100], [50, 340]]) {
    expect(pixels[y * 1199 + x], `still subject at ${x},${y}`).toBe(0);
  }
  for (const [x, y] of [[1030, 48], [953, 143], [996, 122], [100, 550], [430, 350], [1100, 350], [400, 600]]) {
    expect(pixels[y * 1199 + x], `moving subject at ${x},${y}`).toBe(255);
  }
});

test('the bottom landscape animates and can be paused', async ({ page }) => {
  await page.goto('./');
  const meadow = page.getByRole('img', { name: 'Ink landscape with wind-blown grass and birds' });
  await meadow.scrollIntoViewIfNeeded();
  const canvas = meadow.locator('canvas');
  await expect(canvas).toHaveAttribute('data-ready', '');
  expect((await meadow.boundingBox())!.width).toBeCloseTo(await page.evaluate(() => innerWidth), 0);
  const changes = await canvas.evaluate(async (element: HTMLCanvasElement) => {
    const gl = element.getContext('webgl')!;
    function read() {
      const pixels = new Uint8Array(element.width * element.height * 4);
      gl.readPixels(0, 0, element.width, element.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return pixels;
    }
    const first = read();
    await new Promise(resolve => setTimeout(resolve, 600));
    const second = read();
    function changed(left: number, top: number, width: number, height: number) {
      let count = 0;
      for (let y = Math.ceil(top / 672 * element.height); y < (top + height) / 672 * element.height; y++) {
        for (let x = Math.ceil(left / 1199 * element.width); x < (left + width) / 1199 * element.width; x++) {
          const offset = ((element.height - 1 - y) * element.width + x) * 4;
          if (first[offset] !== second[offset]) count++;
        }
      }
      return count;
    }
    return { grass: changed(50, 420, 600, 240), sky: changed(10, 20, 550, 200), person: changed(854, 125, 28, 100), path: changed(835, 420, 80, 130) };
  });
  expect(changes.grass).toBeGreaterThan(100);
  expect([changes.sky, changes.person, changes.path]).toEqual([0, 0, 0]);
  const pause = page.getByRole('button', { name: 'Pause landscape animation' });
  await pause.click();
  const frame = await canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());
  await page.waitForTimeout(150);
  expect(await canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL())).toBe(frame);
  await page.getByRole('button', { name: 'Play landscape animation' }).click();
  await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL())).not.toBe(frame);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath('ink-meadow.png'), fullPage: true });
});

test('the landscape starts still with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const meadow = page.getByRole('img', { name: 'Ink landscape with wind-blown grass and birds' });
  await meadow.scrollIntoViewIfNeeded();
  await expect(meadow.locator('canvas')).toHaveAttribute('data-ready', '');
  await expect(page.getByRole('button', { name: 'Play landscape animation' })).toBeVisible();
});

test('the original ink artwork remains visible without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(baseURL!);
  const artwork = page.getByRole('img', { name: 'Ink landscape with wind-blown grass and birds' }).locator('img');
  await expect(artwork).toBeVisible();
  await expect.poll(() => artwork.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1199);
  await context.close();
});
