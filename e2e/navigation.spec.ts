import { expect, test } from '@playwright/test';

test('home loads with title', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('deep link opens the page', async ({ page }) => {
  await page.goto('#/progress');
  await expect(page.getByRole('link', { name: 'Progress' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'MrtIAcher' })).toBeHidden();
});

test.describe('no horizontal scroll at 360px', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  for (const route of [
    './',
    '#/settings',
    '#/reading',
    '#/listening',
    '#/writing',
    '#/speaking',
    '#/speaking/section',
    '#/mediation',
    '#/vocabulary',
    '#/vocabulary/review',
    '#/mock',
    '#/progress',
  ]) {
    test(`route ${route}`, async ({ page }) => {
      await page.goto(route);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});
