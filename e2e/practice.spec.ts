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

  // Headless Chromium may not play audio: only the controls are asserted, not the sound.
  await player.getByRole('button', { name: /^(Play|Pause)$/ }).click();
  await expect(player.getByRole('slider', { name: 'Position' })).toBeVisible();
});
