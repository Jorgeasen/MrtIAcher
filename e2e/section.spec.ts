import { expect, test } from '@playwright/test';

async function startReadingSection(page: import('@playwright/test').Page) {
  await page.goto('#/reading/section');
  await page.getByRole('button', { name: 'Start section' }).click();
  await expect(page.getByRole('timer')).toBeVisible();
}

test('reading section: answer, submit and see N/26 with the mark', async ({ page }) => {
  await startReadingSection(page);
  await expect(page.getByText(/Task 1 of 3/)).toBeVisible();
  // Task 1 is a matching task (selects); any answer will do.
  await page.getByRole('combobox').first().selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Submit section' }).click();
  await page.getByRole('button', { name: 'Yes, submit' }).click();

  await expect(page.getByRole('heading', { name: 'Section result' })).toBeVisible();
  await expect(page.getByText(/^\d+\/26$/)).toBeVisible();
  await expect(page.getByText(/^Mark: \d+(\.\d+)? \/ 10$/)).toBeVisible();
});

test('listening section: the guided flow leaves the reading phase for the first play', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('#/listening/section');
  await page.getByRole('button', { name: 'Start section' }).click();
  await expect(page.getByText('Reading time')).toBeVisible();

  await page.clock.fastForward(121_000);
  await expect(page.getByText('Listening 1 of 2')).toBeVisible();
});

test.describe('360px', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('reading section in progress has no horizontal scroll', async ({ page }) => {
    await startReadingSection(page);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(360);
  });
});
