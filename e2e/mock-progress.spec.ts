import { expect, test, type Page } from '@playwright/test';

// A fixed local morning, so that the streak day and the backup file name are predictable.
const START = new Date('2026-03-02T09:00:00');

async function noHorizontalScroll(page: Page) {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
}

test.use({ viewport: { width: 360, height: 740 } });

test('mock exam with a break, a writing not taken, progress, and a backup round trip', async ({
  page,
}) => {
  await page.clock.install({ time: START });
  await page.goto('#/mock');
  await page.getByRole('button', { name: 'Start', exact: true }).click();

  // Reading: any answer will do.
  await expect(page.getByText('Next activity: Reading')).toBeVisible();
  await page.getByRole('link', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Start section' }).click();
  await expect(page.getByText(/Task 1 of 3/)).toBeVisible();
  await page.getByRole('combobox').first().selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Submit section' }).click();
  await page.getByRole('button', { name: 'Yes, submit' }).click();
  await expect(page.getByText('Next activity: Listening')).toBeVisible();

  // A break between activities: time passes and the app is closed and opened again.
  await page.clock.fastForward('30:00');
  await page.reload();
  await expect(page.getByText('Next activity: Listening')).toBeVisible();

  // Listening: the guided audio runs on the clock; once it is over the section is handed in.
  await page.getByRole('link', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Start section' }).click();
  await expect(page.getByText('Reading time')).toBeVisible();
  await page.clock.fastForward('01:30:00');
  await expect(page.getByText('Next activity: Writing')).toBeVisible();

  // Writing: started, then discarded and counted as not taken.
  await page.getByRole('link', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Start section' }).click();
  await expect(page.getByText(/Task 1 of 2/)).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Discard' }).click();
  await page.getByRole('button', { name: 'Yes, discard' }).click();
  await expect(page.getByText(/Writing was not handed in/)).toBeVisible();
  await page.getByRole('button', { name: 'Count it as not taken' }).click();
  await expect(page.getByText(/The written part is finished/)).toBeVisible();
  await expect(page.getByText('Fail', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Leave it for another day' }).click();

  // Progress: estimated result and streak, without horizontal scroll at 360 px.
  await page.goto('#/progress');
  await expect(page.getByText(/^Today you'd be:/)).toBeVisible();
  await expect(page.getByText('1 day in a row')).toBeVisible();
  await noHorizontalScroll(page);

  // Export, then import the same file: nothing to change.
  await page.goto('#/settings');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export my progress' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('mrtiacher-backup-2026-03-02.json');
  await page.getByLabel('Import').setInputFiles(await download.path());
  await expect(page.getByText('This file has nothing new for this device.')).toBeVisible();
  await noHorizontalScroll(page);
});
