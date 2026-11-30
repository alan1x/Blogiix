import { expect, test, type Page } from '@playwright/test';

// Figures appear when their place in the text scrolls into view, inline or in the wide-screen companion.
const reachFigure = (page: Page, index: number) => page.locator('.companion-anchor').nth(index).evaluate(anchor => anchor.scrollIntoView({ block: 'center', behavior: 'instant' }));

test('predicted class probabilities change the loss, including perfect and impossible predictions', async ({ page }) => {
  await page.goto('./articles/loss_function_article/');
  await reachFigure(page, 0);
  const sunny = page.getByRole('slider', { name: 'Predicted cat' });
  await expect(sunny).toBeEnabled();
  await expect(page.getByTestId('kl-gap')).toHaveText('0.277');
  // Pressed rather than clicked: a click retried while the figure hydrates re-scrolls the page, and the companion then swaps figures.
  await page.getByRole('button', { name: 'Predict the true frequencies' }).press('Enter');
  await expect(page.getByTestId('kl-gap')).toHaveText('0.000');
  await expect(page.getByTestId('cross-entropy')).toHaveText('0.898');
  await sunny.fill('0');
  await expect(page.getByTestId('kl-gap')).toHaveText('∞');
  await expect(page.getByText('A class that occurs got probability zero. The loss is infinite.')).toBeVisible();
  await sunny.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('kl-gap')).not.toHaveText('∞');
  await sunny.fill('100');
  await expect(page.getByRole('slider', { name: 'Predicted dog' })).toHaveValue('0');
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByTestId('kl-gap')).toHaveText('0.277');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('each figure arrives with its paragraph on wide screens and returns inline on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./articles/loss_function_article/');
  const companion = page.getByRole('complementary', { name: 'Section illustration' });
  // Nothing competes with the opening paragraphs.
  await expect(companion.locator('[data-companion-section]').filter({ visible: true })).toHaveCount(0);
  await reachFigure(page, 0);
  const sunny = companion.getByRole('slider', { name: 'Predicted cat' });
  await sunny.fill('45');
  const titles: [number, string][] = [[1, 'Same slope, a constant apart'], [2, 'A spring and a pulley'], [3, 'Forward and reverse KL']];
  for (const [index, title] of titles) {
    await reachFigure(page, index);
    await expect(companion.getByText(title, { exact: true })).toBeVisible();
    await expect(companion.locator('[data-companion-section]').filter({ visible: true })).toHaveCount(1);
  }
  await reachFigure(page, 0);
  await expect(sunny).toHaveValue('45');
  await page.setViewportSize({ width: 390, height: 850 });
  await expect(companion).toBeHidden();
  await expect(page.locator('.prose').getByRole('slider', { name: 'Predicted cat' })).toHaveValue('45');
  await expect(page.locator('.prose [data-companion-section]')).toHaveCount(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('KL direction explorable reaches the closed-form optima and shows the valley regimes', async ({ page }) => {
  await page.goto('./articles/loss_function_article/');
  await reachFigure(page, 3);
  const separation = page.getByRole('slider', { name: 'Peak separation' });
  await expect(separation).toBeEnabled();
  const figure = page.locator('.kl-explorer').filter({ visible: true });
  // Oracles: forward KL ends at μ = 0, σ = √(s² + d²); reverse KL on one peak costs ln 2 (scripts/verify-kl-direction.py).
  await expect(page.getByTestId('forward-mean')).toHaveText('0.00');
  await expect(page.getByTestId('forward-sd')).toHaveText('2.55');
  await expect(page.getByTestId('reverse-mean')).toHaveText('2.50');
  await expect(page.getByTestId('reverse-kl')).toHaveText('0.69');
  // One forward minimum; reverse has the centre plus one per peak past d_g.
  await expect(figure.locator('.kl-minimum')).toHaveCount(4);
  const start = page.getByRole('slider', { name: 'Starting mean' });
  await start.fill('0');
  await expect(page.getByTestId('reverse-mean')).toHaveText('0.00');
  await start.fill('-2');
  await expect(page.getByTestId('reverse-mean')).toHaveText('-2.50');
  await separation.fill('1');
  await expect(page.getByTestId('reverse-mean')).toHaveText('0.00');
  await expect(figure.locator('.kl-minimum')).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('conceptual figures: equal gradients a constant apart, and the outlier pulls only squared error', async ({ page }) => {
  await page.goto('./articles/loss_function_article/');
  await reachFigure(page, 1);
  const q = page.getByRole('slider', { name: 'Predicted probability q' });
  await expect(q).toBeEnabled();
  await q.fill('0.4');
  await expect(page.getByRole('img', { name: /At q = 0\.40 both objectives have slope -1\.25; their gap is H\(p\) = 0\.61 nats\./ })).toBeAttached();
  await reachFigure(page, 2);
  const outlier = page.getByRole('slider', { name: 'Outlier height' });
  await expect(outlier).toBeEnabled();
  await outlier.fill('11');
  await expect(page.getByRole('img', { name: /Outlier at y = 11\.0/ })).toBeAttached();
});
