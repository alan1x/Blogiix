import { expect, test } from '@playwright/test';

test('the sine animation can play, pause and explore the angle', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('./');
  await page.getByRole('link', { name: /A wave hidden in a circle/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('A wave hidden in a circle');
  const angle = page.getByRole('slider', { name: 'Rotation angle' });
  await angle.scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(async () => Number(await angle.inputValue())).toBeGreaterThan(2);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  const paused = await angle.inputValue();
  await page.waitForTimeout(150);
  await expect(angle).toHaveValue(paused);
  await angle.fill('90');
  await expect(page.getByTestId('sine-value')).toHaveText('1.00');
  await angle.fill('270');
  await expect(page.getByTestId('sine-value')).toHaveText('−1.00');
  await page.getByRole('button', { name: 'Restart' }).click();
  await expect(angle).toHaveValue('0');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await angle.fill('90');
  await page.screenshot({ path: testInfo.outputPath('sine.png'), fullPage: true });
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByRole('article').getByRole('link', { name: 'Back to articles', exact: true }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
  expect(errors).toEqual([]);
});

test('the animation starts paused with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./articles/a-wave-hidden-in-a-circle/');
  const angle = page.getByRole('slider', { name: 'Rotation angle' });
  await angle.scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
  await angle.fill('90');
  await expect(page.getByTestId('sine-value')).toHaveText('1.00');
});
