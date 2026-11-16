import { expect, test } from '@playwright/test';

test('the article renders mathematics and supports keyboard exploration', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  await page.goto('./');
  const illustration = page.getByRole('img', { name: 'A figure overlooking a cloud-filled coast, drawn in ink' });
  await expect(illustration).toBeVisible();
  const layers = illustration.locator('img');
  await expect(layers).toHaveCount(4);
  await expect.poll(() => layers.evaluateAll(images => images.every(image => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('home.png'), fullPage: true });
  await page.getByRole('link', { name: /One line, two ideas/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('One line, two ideas');
  await expect(page.locator('.katex').first()).toBeVisible();
  const slope = page.getByRole('slider', { name: 'Slope m' });
  await slope.scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: 'Reset' })).toBeEnabled();
  await slope.focus();
  await page.keyboard.press('Home');
  await expect(slope).toHaveValue('-2');
  await expect(page.getByTestId('equation')).toHaveText('y = −2x + 0');
  const intercept = page.getByRole('slider', { name: 'Intercept b' });
  await intercept.focus();
  await page.keyboard.press('End');
  await expect(page.getByTestId('equation')).toHaveText('y = −2x + 2');
  const point = page.getByRole('slider', { name: 'Point x position' });
  await point.focus();
  await page.keyboard.press('End');
  await expect(page.getByTestId('coordinates')).toHaveText('(3, −4)');
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(slope).toHaveValue('1');
  await expect(intercept).toHaveValue('0');
  await expect(point).toHaveAttribute('aria-valuenow', '1');
  await expect(page.getByTestId('coordinates')).toHaveText('(1, 1)');
  expect(errors).toEqual([]);
});

test('the point can be dragged without horizontal overflow', async ({ page }, testInfo) => {
  await page.goto('./articles/one-line-two-ideas/');
  const point = page.getByRole('slider', { name: 'Point x position' });
  await point.scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: 'Reset' })).toBeEnabled();
  const pointBox = await point.boundingBox();
  const graphBox = await page.getByRole('group', { name: 'Graph of the linear function' }).boundingBox();
  expect(pointBox).not.toBeNull();
  expect(graphBox).not.toBeNull();
  await page.mouse.move(pointBox!.x + pointBox!.width / 2, pointBox!.y + pointBox!.height / 2);
  await page.mouse.down();
  await page.mouse.move(graphBox!.x + graphBox!.width * 0.75, graphBox!.y + graphBox!.height / 2, { steps: 5 });
  await page.mouse.up();
  expect(Number(await point.getAttribute('aria-valuenow'))).toBeGreaterThan(1.5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('article.png'), fullPage: true });
});

test('text, equations and the initial figure work without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${baseURL}articles/one-line-two-ideas/`);
  await expect(page.getByRole('heading', { name: 'One line, two ideas', exact: true })).toBeVisible();
  await expect(page.locator('.katex').first()).toBeVisible();
  await expect(page.getByRole('group', { name: 'Graph of the linear function' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reset' })).toBeDisabled();
  await expect(page.locator('noscript')).toBeVisible();
  expect(await page.locator('noscript').textContent()).toBe('Enable JavaScript to explore the figure.');
  await context.close();
});
