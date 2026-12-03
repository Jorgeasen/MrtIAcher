import { expect, test } from '@playwright/test';

test('language choice persists across reload', async ({ page }) => {
  await page.goto('#/settings');
  await page.getByLabel('Language').selectOption({ label: 'Español' });
  await expect(page.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeVisible();
  await expect(page.getByLabel('Idioma')).toHaveValue('es');

  await page.reload();

  await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeVisible();
});

test('Settings opens from the header icon link on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('#/practice');
  await page.getByRole('main').getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  // Settings is not one of the five destinations: none is marked.
  await expect(
    page.getByRole('navigation', { name: 'Main navigation' }).locator('[aria-current="page"]'),
  ).toHaveCount(0);
});

test('Settings is in the sidebar on a wide screen', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('./');
  await page.locator('[data-part="sidebar"]').getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
});
