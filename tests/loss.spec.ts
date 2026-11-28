import { expect, test } from '@playwright/test';

test('weather assumptions change coding cost, including perfect and impossible codes', async ({ page }) => {
  await page.goto('./articles/loss_function_article/');
  const sunny = page.getByRole('slider', { name: 'Assumed sunshine' });
  await sunny.scrollIntoViewIfNeeded();
  await expect(page.getByTestId('excess-bits')).toHaveText('0.400');
  await page.getByRole('button', { name: 'Match reality' }).click();
  await expect(page.getByTestId('excess-bits')).toHaveText('0.000');
  await expect(page.getByTestId('cross-entropy')).toHaveText('1.295');
  await sunny.fill('0');
  await expect(page.getByTestId('excess-bits')).toHaveText('∞');
  await expect(page.getByText('A possible event has no code. Average length is infinite.')).toBeVisible();
  await sunny.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('excess-bits')).not.toHaveText('∞');
  await sunny.fill('100');
  await expect(page.getByRole('slider', { name: 'Assumed rain' })).toHaveValue('0');
  await page.getByRole('button', { name: 'Reset assumptions' }).click();
  await expect(page.getByTestId('excess-bits')).toHaveText('0.400');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('the companion follows sections on wide screens and returns inline on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./articles/loss_function_article/');
  const companion = page.getByRole('complementary', { name: 'Section illustration' });
  await expect(companion).toBeVisible();
  const sunny = companion.getByRole('slider', { name: 'Assumed sunshine' });
  await sunny.fill('45');
  const stages = [
    ['The algebraic collapse', 'The same minimum, a constant apart'],
    ['One principle, many masks', 'Two assumptions, two penalties'],
    ['The catch: direction matters', 'Forward and reverse KL'],
  ];
  for (const [section, title] of stages) {
    await page.getByRole('navigation', { name: 'Article sections' }).getByRole('link', { name: section, exact: true }).click();
    await expect(companion.getByText(title, { exact: true })).toBeVisible();
    expect((await companion.boundingBox())!.y).toBeGreaterThanOrEqual(0);
  }
  await page.getByRole('navigation', { name: 'Article sections' }).getByRole('link', { name: 'A weather report under the ocean', exact: true }).click();
  await expect(sunny).toHaveValue('45');
  await page.setViewportSize({ width: 390, height: 850 });
  await expect(companion).toBeHidden();
  await expect(page.locator('.prose').getByRole('slider', { name: 'Assumed sunshine' })).toHaveValue('45');
  await expect(page.locator('.prose [data-companion-section]')).toHaveCount(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('KL direction descent reaches the closed-form optima and shows the valley regimes', async ({ page }) => {
  await page.goto('./articles/loss_function_article/');
  const sections = page.getByRole('navigation', { name: 'Article sections' });
  if (await sections.isVisible()) await sections.getByRole('link', { name: 'The catch: direction matters', exact: true }).click();
  const separation = page.getByRole('slider', { name: 'Peak separation' });
  await separation.scrollIntoViewIfNeeded();
  await expect(separation).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Skip to end' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Replay descent' })).toBeVisible({ timeout: 6000 });
  // Oracles: forward KL ends at μ = 0, σ = √(s² + d²); reverse KL on one peak costs ln 2 (scripts/verify-kl-direction.py).
  await expect(page.getByTestId('forward-mean')).toHaveText('0.00');
  await expect(page.getByText('σ = 2.55')).toBeVisible();
  await expect(page.getByTestId('reverse-mean')).toHaveText('2.50');
  await expect(page.getByTestId('reverse-kl')).toHaveText('0.69');
  const progress = page.getByRole('slider', { name: 'Descent progress' });
  await progress.fill('0');
  await expect(page.getByTestId('reverse-mean')).toHaveText('1.00');
  const start = page.getByRole('slider', { name: 'Starting mean' });
  await start.fill('0');
  await expect(page.getByRole('button', { name: 'Replay descent' })).toBeVisible({ timeout: 6000 });
  await expect(page.getByTestId('reverse-mean')).toHaveText('0.00');
  await start.fill('-2');
  await expect(page.getByTestId('reverse-mean')).toHaveText('-2.50', { timeout: 6000 });
  await separation.fill('1');
  await expect(page.getByText('one reverse-KL valley, at the centre')).toBeVisible();
  await expect(page.getByTestId('reverse-mean')).toHaveText('0.00', { timeout: 6000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
