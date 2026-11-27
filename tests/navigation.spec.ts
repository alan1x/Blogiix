import { expect, test } from '@playwright/test';

test('compact navigation, numbered references and return to the index', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./articles/a-wave-hidden-in-a-circle/');
  const navigation = page.getByRole('complementary', { name: 'Article navigation' });
  const contents = navigation.locator('details').filter({ has: page.locator('summary', { hasText: 'Contents' }) });
  const references = navigation.locator('details').filter({ has: page.locator('summary', { hasText: 'References' }) });
  await contents.locator('summary').click();
  await expect(contents).not.toHaveAttribute('open');
  await contents.locator('summary').click();
  await navigation.getByRole('link', { name: 'What we mean by sine', exact: true }).click();
  await expect.poll(() => decodeURIComponent(new URL(page.url()).hash)).toBe('#what-we-mean-by-sine');
  await expect(references).not.toHaveAttribute('open');
  await page.getByRole('link', { name: 'Reference 1', exact: true }).click();
  await expect(references).toHaveAttribute('open', '');
  await expect(page.locator('#ref-1')).toBeVisible();
  await expect(page.locator('#ref-1')).toBeInViewport();
  await expect(page).toHaveURL(/#ref-1$/);
  await navigation.getByRole('link', { name: 'Back to citation 1', exact: true }).click();
  await expect(page).toHaveURL(/#cite-1$/);
  await expect(page.locator('#cite-1')).toBeInViewport();
  await references.locator('summary').click();
  await expect(references).not.toHaveAttribute('open');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.getByRole('heading', { level: 1 }).scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  if (testInfo.project.name === 'desktop') {
    const backBox = (await navigation.getByRole('link', { name: 'Back to articles' }).boundingBox())!;
    const headingBox = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
    expect(Math.abs(backBox.y + backBox.height / 2 - headingBox.y - headingBox.height / 2)).toBeLessThan(2);
  }
  await page.screenshot({ path: testInfo.outputPath('navigation.png'), fullPage: true, animations: 'disabled' });
  const back = navigation.getByRole('link', { name: 'Back to articles', exact: true });
  await expect(back).toHaveText('<');
  await back.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Thoughts and Notes');
});

test('disclosures work with the keyboard and without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`${baseURL}articles/a-wave-hidden-in-a-circle/`);
  const navigation = page.getByRole('complementary', { name: 'Article navigation' });
  const summary = navigation.locator('summary', { hasText: 'References' });
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(navigation.getByRole('link', { name: 'Back to citation 1' })).toBeVisible();
  await navigation.getByRole('link', { name: 'Back to citation 1' }).click();
  await expect(page).toHaveURL(/#cite-1$/);
  await context.close();
});

test('the skip link focuses the main content without a tabindex on main', async ({ page }) => {
  await page.goto('./');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('main-content');
  expect(await page.locator('main').getAttribute('tabindex')).toBeNull();
  await expect(page.locator('.skip-link')).not.toBeInViewport();
});
