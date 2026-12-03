import { expect, test, type Page } from '@playwright/test';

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

/** The exam date stored in IndexedDB (undefined when there is none). */
function storedExamDate(page: Page): Promise<string | undefined> {
  return page.evaluate(
    () =>
      new Promise<string | undefined>((resolve, reject) => {
        const open = indexedDB.open('mrtiacher');
        open.onerror = () => reject(new Error('could not open the database'));
        open.onsuccess = () => {
          const db = open.result;
          const all = db.transaction('settings').objectStore('settings').getAll();
          all.onerror = () => reject(new Error('could not read the settings'));
          all.onsuccess = () => {
            db.close();
            const rows = all.result as { examDate?: string }[];
            resolve(rows[0]?.examDate);
          };
        };
      }),
  );
}

test('typing a new year into the exam date keeps the saved date until the new one is complete', async ({
  page,
}) => {
  await page.goto('#/settings');
  const date = page.getByLabel('Exam date');
  await date.fill('2026-12-15');
  await expect.poll(() => storedExamDate(page)).toBe('2026-12-15');

  // en-US Chromium shows mm/dd/yyyy: the year is the third segment.
  async function typeYear(year: string) {
    await date.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await date.pressSequentially(year);
  }

  // Half a year: Chrome reports 0020-12-15, which is not saved, so the saved date stays.
  await typeYear('20');
  await expect(date).toHaveValue('0020-12-15');
  await date.blur();
  expect(await storedExamDate(page)).toBe('2026-12-15');
  await page.reload();
  await expect(date).toHaveValue('2026-12-15');

  // The whole year, typed from the keyboard: each partial value is skipped, the last one saved.
  await typeYear('2027');
  await expect(date).toHaveValue('2027-12-15');
  await expect.poll(() => storedExamDate(page)).toBe('2027-12-15');
});
