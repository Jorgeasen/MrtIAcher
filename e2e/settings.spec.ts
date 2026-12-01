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
