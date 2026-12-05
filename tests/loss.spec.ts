import { expect, test, type Page } from '@playwright/test';

const reachFigure = (page: Page, section: string) => page.locator(`#${section} figure.explorer`).scrollIntoViewIfNeeded();

test('figures stay inline at their derivations on desktop and mobile', async ({ page }) => {
  await page.goto('./articles/loss_function_article/');
  const figures = [
    ['likelihood', 'A peak becomes a valley'],
    ['kl-direction', 'Forward and reverse KL'],
    ['elbo', 'Closing the gap'],
  ];
  for (const [width, height] of [[1600, 1000], [875, 950], [390, 850]]) {
    await page.setViewportSize({ width, height });
    for (const [section, title] of figures) {
      const figure = page.locator('#' + section).locator('figure.explorer');
      await figure.scrollIntoViewIfNeeded();
      await expect(figure.getByText(title, { exact: true })).toBeVisible();
      await expect(figure.locator('.explorer-plot svg')).toBeVisible();
      const plot = (await figure.locator('.explorer-plot').boundingBox())!;
      const article = (await page.locator('article').boundingBox())!;
      expect(plot.width).toBeCloseTo(article.width, 0);
      for (const part of await figure.locator('.explorer-side, figcaption').all()) {
        const box = (await part.boundingBox())!;
        if (width >= 875) expect(box.x).toBeGreaterThanOrEqual(plot.x + plot.width);
        else expect(box.y).toBeGreaterThanOrEqual(plot.y + plot.height);
      }
    }
    await expect(page.locator('.prose figure.explorer')).toHaveCount(figures.length);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('KL direction explorable reaches the closed-form optima and shows the valley regimes', async ({ page }) => {
  await page.goto('./articles/loss_function_article/');
  await reachFigure(page, 'kl-direction');
  const separation = page.getByRole('slider', { name: 'Peak separation' });
  await expect(separation).toBeEnabled();
  const figure = page.locator('.kl-explorer').filter({ visible: true });
  // Oracles: forward KL ends at μ = 0, σ = √(s² + d²); reverse KL on one peak costs ln 2 (scripts/verify-kl-direction.py).
  await expect(page.getByTestId('forward-mean')).toHaveText('0.00');
  await expect(page.getByTestId('forward-sd')).toHaveText('2.55');
  await expect(page.getByTestId('reverse-mean')).toHaveText('2.50');
  await expect(page.getByTestId('reverse-kl')).toHaveText('0.69');
  await expect(figure.locator('.kl-minimum')).toHaveCount(4);
  const start = page.getByRole('slider', { name: 'Starting mean' });
  await start.fill('0');
  await expect(page.getByTestId('reverse-mean')).toHaveText('0.00');
  await start.fill('-2');
  await expect(page.getByTestId('reverse-mean')).toHaveText('-2.50');
  await separation.fill('1');
  await expect(separation).toHaveValue('1');
  await expect(page.getByTestId('reverse-mean')).toHaveText('0.00');
  await expect(figure.locator('.kl-minimum')).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('improving the posterior closes the exact ELBO gap without moving the evidence', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./articles/loss_function_article/');
  const figure = page.locator('.elbo-explorer');
  await expect(figure).toBeAttached();
  await reachFigure(page, 'elbo');
  await figure.getByText('Set exact values', { exact: true }).click();
  const mean = figure.getByRole('spinbutton', { name: 'Approximate mean' });
  const spread = figure.getByRole('spinbutton', { name: 'Approximate spread' });
  await expect(mean).toBeEnabled();
  await mean.fill('2');
  await mean.press('Enter');
  await spread.fill('1');
  await spread.press('Enter');
  // KL(N(2, 1) || N(0, 1)) = 2; log evidence is fixed at -1.
  await expect(figure.getByTestId('posterior-kl')).toHaveText('2.000');
  await expect(figure.getByTestId('elbo-value')).toHaveText('-3.000');
  await figure.getByRole('button', { name: 'Improve approximation' }).press('Enter');
  await expect(mean).toHaveValue('1');
  await expect(figure.getByTestId('posterior-kl')).toHaveText('0.500');
  await expect(figure.getByTestId('elbo-value')).toHaveText('-1.500');
  await figure.getByRole('button', { name: 'Match posterior' }).press('Enter');
  await expect(figure.getByTestId('posterior-kl')).toHaveText('0.000');
  await expect(figure.getByTestId('elbo-value')).toHaveText('-1.000');
  await expect(figure.getByTestId('log-evidence')).toHaveText('-1.000');
  await spread.fill('0.5');
  await spread.press('Enter');
  await expect(figure.getByTestId('posterior-kl')).toHaveText('0.318');
  await spread.fill('0.88');
  await spread.press('Enter');
  await expect(figure.getByTestId('posterior-kl')).toHaveText('0.015');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('the first figure appears before the log derivation and preserves the best parameter', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./articles/loss_function_article/');
  await reachFigure(page, 'likelihood');
  const figure = page.locator('.likelihood-explorer');
  await expect(figure.getByRole('slider')).toHaveCount(0);
  await expect(figure.getByRole('button', { name: 'Take log', exact: true })).toBeEnabled();
  await figure.getByRole('button', { name: 'Take log', exact: true }).press('Enter');
  await expect(figure.getByTestId('likelihood-stage')).toHaveText('Log likelihood');
  await expect(figure.getByTestId('likelihood-optimum')).toHaveText('maximum at θ = 0.65');
  await figure.getByRole('button', { name: 'Negate', exact: true }).press('Enter');
  await expect(figure.getByTestId('likelihood-stage')).toHaveText('Negative log-likelihood');
  await expect(figure.getByTestId('likelihood-optimum')).toHaveText('minimum at θ = 0.65');
  await expect(page.locator('#likelihood')).toContainText('Products are awkward');
});

test('dragging the posterior changes its position and width without slider controls', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./articles/loss_function_article/');
  await reachFigure(page, 'elbo');
  const figure = page.locator('.elbo-explorer');
  const handle = figure.getByRole('button', { name: 'Reshape posterior', exact: true });
  await expect(handle).toBeVisible();
  await expect(figure.locator('input[type="range"]')).toHaveCount(0);
  await handle.scrollIntoViewIfNeeded();
  const box = (await figure.locator('svg').boundingBox())!;
  const start = (await handle.boundingBox())!;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 240 / 480 * box.width, box.y + (220 - 170 / Math.sqrt(2 * Math.PI)) / 414 * box.height, { steps: 8 });
  await page.mouse.up();
  await expect(figure.getByTestId('posterior-kl')).toHaveText('0.000');
  await expect(figure.getByTestId('elbo-value')).toHaveText('-1.000');
  await handle.focus();
  await page.keyboard.press('ArrowRight');
  await expect(figure.getByTestId('posterior-kl')).not.toHaveText('0.000');
});

test('exact posterior fields accept naturally typed negative and fractional values', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./articles/loss_function_article/');
  await reachFigure(page, 'elbo');
  const figure = page.locator('.elbo-explorer');
  await figure.getByText('Set exact values', { exact: true }).click();
  const mean = figure.getByRole('spinbutton', { name: 'Approximate mean' });
  const spread = figure.getByRole('spinbutton', { name: 'Approximate spread' });
  await mean.focus();
  await mean.press('ControlOrMeta+A');
  await mean.pressSequentially('-0.75');
  await mean.press('Enter');
  await expect(mean).toHaveValue('-0.75');
  await spread.focus();
  await spread.press('ControlOrMeta+A');
  await spread.pressSequentially('0.75');
  await spread.press('Enter');
  await expect(spread).toHaveValue('0.75');
  await expect(figure.getByTestId('posterior-kl')).toHaveText('0.350');
  await spread.fill('');
  await spread.press('Tab');
  await expect(spread).toHaveValue('0.75');
  await mean.fill('100');
  await mean.press('Enter');
  await expect(mean).toHaveValue('2');
  await figure.getByRole('button', { name: 'Reshape posterior' }).press('Enter');
  await expect(mean).toHaveValue('0');
  await expect(spread).toHaveValue('1');
});
