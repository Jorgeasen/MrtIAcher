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

test('B2 listening multiple-choice practice: options and the play counter', async ({ page }) => {
  await page.goto('#/listening/practice/b2-listening-multiple-choice-0001');
  await expect(
    page.getByRole('heading', { name: 'A garden on top of a car park' }).first(),
  ).toBeVisible();
  await expect(page.getByRole('radiogroup')).toHaveCount(10);

  const player = page.getByRole('region', { name: 'Recording' });
  await expect(player).toBeVisible();
  await expect(player.getByText(/Played 0 times/)).toBeVisible();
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

test('B2 reading-2: the same person can answer two items, with no penalty', async ({ page }) => {
  await page.goto('#/settings');
  const level = page.getByLabel('Target level');
  await level.selectOption('B2');
  await expect(level).toHaveValue('B2');

  await page.goto('#/reading/practice/b2-reading-matching-0009');
  await expect(
    page.getByRole('heading', { name: 'Starting again: five career changes' }).first(),
  ).toBeVisible();

  // Items 1 and 8 are both answered by Tom (B): choosing B twice is allowed in reading-2.
  await page.getByLabel('Item 1', { exact: true }).selectOption('B');
  await page.getByLabel('Item 8', { exact: true }).selectOption('B');
  await expect(page.getByText(/used more than once/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Check answers' }).click();

  await expect(page.getByRole('heading', { name: 'Review' })).toBeVisible();
  await expect(page.getByText('2 of 10 correct')).toBeVisible();
  await expect(page.getByText('Extra answers: 0')).toBeVisible();
  const item1 = page
    .getByRole('listitem')
    .filter({ hasText: 'Which person underestimated how much the lower salary' });
  await expect(item1.getByText('Correct', { exact: true })).toBeVisible();
  await expect(item1.getByText('Correct answer: B — Tom')).toBeVisible();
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
