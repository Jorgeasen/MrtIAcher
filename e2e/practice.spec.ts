import { expect, test } from '@playwright/test';

test('reading practice: answer, check and read the explanation', async ({ page }) => {
  await page.goto('#/reading/practice/b1-reading-multiple-choice-0001');
  await expect(
    page.getByRole('heading', { name: 'Thirty days without a smartphone' }).first(),
  ).toBeVisible();

  const item1 = page.getByRole('radiogroup').first();
  await item1.getByRole('radio').first().check();
  await page.getByRole('button', { name: 'Check answers' }).click();

  await expect(page.getByRole('heading', { name: 'Review' })).toBeVisible();
  await expect(page.getByText(/\d+ of 10 correct/)).toBeVisible();
  await expect(page.getByText('Correct answer: C').first()).toBeVisible();
  await expect(
    page.getByText('The editor only "suggested" the idea', { exact: false }),
  ).toBeVisible();
});

test('listening practice: free listens show the play counter', async ({ page }) => {
  await page.goto('#/listening/practice/b1-listening-matching-0001');
  const player = page.getByRole('region', { name: 'Recording' });
  await expect(player).toBeVisible();
  await expect(player.getByText(/Played 0 times/)).toBeVisible();
  await expect(player.getByRole('button', { name: 'Play' })).toBeVisible();

  // Headless Chromium may not play audio: assert that the player reacts (Pause button, or the
  // "could not be played" alert), not the sound itself.
  await player.getByRole('button', { name: 'Play' }).click();
  await expect(
    player.getByRole('button', { name: 'Pause' }).or(player.getByRole('alert')),
  ).toBeVisible();
});

test('practice review marks a wrongly answered item as Incorrect', async ({ page }) => {
  await page.goto('#/reading/practice/b1-reading-multiple-choice-0001');
  // Item 1's answer is C: choosing A is wrong.
  await page.getByRole('radiogroup').first().getByRole('radio').first().check();
  await page.getByRole('button', { name: 'Check answers' }).click();

  const item1 = page
    .getByRole('listitem')
    .filter({ hasText: 'Why did the writer decide to try the experiment?' });
  await expect(item1.getByText('Incorrect', { exact: true })).toBeVisible();
});

test.describe('360px', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  for (const path of [
    '#/reading/practice/b1-reading-gapped-text-0001',
    '#/reading/practice/b1-reading-multiple-choice-0001',
    '#/listening/practice/b1-listening-sentence-completion-0001',
  ]) {
    test(`${path} has no horizontal scroll`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole('heading').first()).toBeVisible();
      await expect(page.getByRole('button', { name: 'Check answers' })).toBeVisible();
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(width).toBeLessThanOrEqual(360);
    });
  }
});

test.describe('adding words from the review at 360px', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('tap a word of the reading text and save it as an own word', async ({ page }) => {
    await page.goto('#/reading/practice/b1-reading-multiple-choice-0001');
    await page.getByRole('radiogroup').first().getByRole('radio').first().check();
    await page.getByRole('button', { name: 'Check answers' }).click();
    await expect(page.getByRole('heading', { name: 'Review' })).toBeVisible();

    await page.getByRole('button', { name: 'Add words' }).click();
    await page.getByRole('button', { name: 'drawer', exact: true }).first().click();
    const dialog = page.getByRole('dialog', { name: 'drawer' });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByText('I put it in a ___ and went back', { exact: false }),
    ).toBeVisible();
    await dialog.getByLabel('Spanish translation').fill('cajón');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog.getByText('Added to your reviews.')).toBeVisible();

    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(360);
  });
});
