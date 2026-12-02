import { expect, test, type Page } from '@playwright/test';

// Figures appear when their place in the text scrolls into view, inline or in the wide-screen companion.
const reachFigure = (page: Page, index: number) => page.locator('[data-reading-section]').nth(index).evaluate(section => {
  const wide = matchMedia('(min-width: 1250px)').matches;
  const target = wide ? section : section.querySelector('[data-companion-section]')!;
  if (wide) window.scrollTo({ top: section.getBoundingClientRect().top + scrollY - innerHeight * 0.4 + 1, behavior: 'instant' });
  else target.scrollIntoView({ block: 'center', behavior: 'instant' });
});

test('each figure arrives with its paragraph on wide screens and returns inline on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./articles/loss_function_article/');
  const companion = page.getByRole('complementary', { name: 'Section illustration' });
  // Maximum likelihood introduces the first illustration.
  await reachFigure(page, 0);
  await expect(companion.getByText('A peak becomes a valley', { exact: true })).toBeVisible();
  await reachFigure(page, 1);
  await expect(companion.getByText('One prediction, the same best fit', { exact: true })).toBeVisible();
  const titles: [number, string][] = [[2, 'Forward and reverse KL'], [3, 'Closing the gap']];
  for (const [index, title] of titles) {
    await reachFigure(page, index);
    await expect(companion.getByText(title, { exact: true })).toBeVisible();
    await expect(companion.locator('[data-companion-section]').filter({ visible: true })).toHaveCount(1);
  }
  await reachFigure(page, 1);
  await expect(companion.getByText('One prediction, the same best fit', { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 850 });
  await expect(companion).toBeHidden();
  await expect(page.locator('.prose .concept-figure')).toBeVisible();
  await expect(page.locator('.prose [data-companion-section]')).toHaveCount(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('KL direction explorable reaches the closed-form optima and shows the valley regimes', async ({ page }) => {
  await page.goto('./articles/loss_function_article/');
  await reachFigure(page, 2);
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

test('the animated equivalence has no slider and respects reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./articles/loss_function_article/');
  await reachFigure(page, 1);
  const figure = page.locator('.concept-figure');
  await expect(figure.getByRole('slider')).toHaveCount(0);
  await expect(figure.getByTestId('cross-entropy')).toHaveText('0.611');
  await expect(figure.getByTestId('kl-gap')).toHaveText('0.000');
});

test('equivalence animation moves in view and can be paused', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./articles/loss_function_article/');
  await reachFigure(page, 1);
  const figure = page.locator('.concept-figure');
  const pause = figure.getByRole('button', { name: 'Pause animation' });
  await expect(pause).toBeEnabled();
  const output = figure.getByTestId('cross-entropy');
  const before = await output.textContent();
  await expect(output).not.toHaveText(before!);
  await pause.press('Enter');
  const frozen = await output.textContent();
  await page.waitForTimeout(300);
  await expect(output).toHaveText(frozen!);
  await expect(figure.getByRole('button', { name: 'Play animation' })).toBeVisible();
});

test('equivalence animation resets when you leave and replays when you return', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./articles/loss_function_article/');
  const output = page.locator('.concept-figure').getByTestId('cross-entropy');
  await reachFigure(page, 1);
  for (let visit = 0; visit < 2; visit++) {
    await expect.poll(async () => Number(await output.textContent())).toBeLessThan(1.1);
    await reachFigure(page, 2);
    await expect(output).toHaveText('1.377');
    await reachFigure(page, 1);
    await expect.poll(async () => Number(await output.textContent())).toBeGreaterThan(1.3);
  }
  await expect.poll(async () => Number(await output.textContent())).toBeLessThan(1.1);
});

test('improving the posterior closes the exact ELBO gap without moving the evidence', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./articles/loss_function_article/');
  const figure = page.locator('.elbo-explorer');
  await expect(figure).toBeAttached();
  await reachFigure(page, 3);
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
  await figure.getByRole('button', { name: 'Improve approximation' }).press('Enter');
  await expect(spread).toHaveValue('0.75');
  await figure.getByRole('button', { name: 'Improve approximation' }).press('Enter');
  await expect(spread).toHaveValue('0.88');
  await expect(figure.getByTestId('posterior-kl')).toHaveText('0.015');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('the first figure appears before the log derivation and preserves the best parameter', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./articles/loss_function_article/');
  await reachFigure(page, 0);
  const figure = page.locator('.likelihood-explorer');
  await expect(figure.getByRole('slider')).toHaveCount(0);
  await expect(figure.getByRole('button', { name: 'Take log', exact: true })).toBeEnabled();
  await figure.getByRole('button', { name: 'Take log', exact: true }).press('Enter');
  await expect(figure.getByTestId('likelihood-stage')).toHaveText('Log likelihood');
  await expect(figure.getByTestId('likelihood-optimum')).toHaveText('maximum at θ = 0.65');
  await figure.getByRole('button', { name: 'Negate', exact: true }).press('Enter');
  await expect(figure.getByTestId('likelihood-stage')).toHaveText('Negative log-likelihood');
  await expect(figure.getByTestId('likelihood-optimum')).toHaveText('minimum at θ = 0.65');
  await expect(page.locator('[data-reading-section="likelihood"]')).toContainText('Products are awkward');
});

test('dragging the posterior changes its position and width without slider controls', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./articles/loss_function_article/');
  await reachFigure(page, 3);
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

test('graphs follow the text without spacer sections and stay until the next illustration', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./articles/loss_function_article/');
  const sections = page.locator('[data-reading-section]');
  await expect(sections).toHaveCount(4);
  const spacing = await sections.evaluateAll(elements => elements.map(element => {
    const style = getComputedStyle(element);
    return [style.minHeight, style.paddingTop, style.paddingBottom];
  }));
  expect(spacing).toEqual(Array(4).fill(['0px', '0px', '0px']));
  const companion = page.getByRole('complementary', { name: 'Section illustration' });
  for (const [index, title] of ['A peak becomes a valley', 'One prediction, the same best fit', 'Forward and reverse KL', 'Closing the gap'].entries()) {
    await reachFigure(page, index);
    await expect(companion.getByText(title, { exact: true })).toBeVisible();
  }
  await page.locator('.prose p').filter({ hasText: 'A latent-variable model explains' }).evaluate(paragraph => {
    window.scrollTo({ top: paragraph.getBoundingClientRect().top + scrollY - innerHeight * 0.4 + 1, behavior: 'instant' });
  });
  await expect(companion.getByText('Forward and reverse KL', { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 850 });
  await expect(page.locator('.prose [data-companion-section]')).toHaveCount(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('likelihood starts at maximum likelihood and cross-entropy switches at the frequency derivation', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./articles/loss_function_article/');
  const likelihood = page.locator('[data-reading-section="likelihood"]');
  await expect(likelihood.locator('p').first()).toContainText('Suppose we observe independent labels');
  const crossEntropy = page.locator('[data-reading-section="kl-divergence"]');
  await expect(crossEntropy.locator('p').first()).toContainText('Now count how often each label appears');
  const companion = page.getByRole('complementary', { name: 'Section illustration' });
  for (const [paragraph, title] of [
    ['Suppose we observe independent labels', 'A peak becomes a valley'],
    ['Now count how often each label appears', 'One prediction, the same best fit'],
  ]) {
    await page.locator('.prose p').filter({ hasText: paragraph }).evaluate(element => {
      window.scrollTo({ top: element.getBoundingClientRect().top + scrollY - innerHeight * 0.4 + 1, behavior: 'instant' });
    });
    await expect(companion.getByText(title, { exact: true })).toBeVisible();
  }
});

test('exact posterior fields accept naturally typed negative and fractional values', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./articles/loss_function_article/');
  await reachFigure(page, 3);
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
  await figure.getByRole('button', { name: 'Match posterior' }).press('Enter');
  await expect(mean).toHaveValue('0');
  await expect(spread).toHaveValue('1');
});
