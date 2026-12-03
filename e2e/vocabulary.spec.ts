import { expect, test, type Page } from '@playwright/test';

const DAY_MS = 24 * 60 * 60 * 1000;
// A fixed local morning, so that "today" and the daily limit of new cards are predictable.
const START = new Date('2026-03-02T09:00:00');

async function noHorizontalScroll(page: Page) {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
}

test.describe('vocabulary at 360px', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('choose a topic, recognise the new words, then produce them a week later', async ({
    page,
  }) => {
    await page.clock.install({ time: START });
    await page.goto('#/vocabulary');

    // First visit: no topic is active until the learner chooses one.
    await expect(
      page.getByRole('heading', { name: 'Choose the topics you want to learn' }),
    ).toBeVisible();
    const start = page.getByRole('button', { name: 'Start learning' });
    await expect(start).toBeDisabled();
    await page.getByRole('checkbox', { name: /Home and housing/ }).check();
    await start.click();

    // Ten new words a day (the default), in deck order.
    await expect(page.getByText('10 cards for today')).toBeVisible();
    await page.getByRole('link', { name: 'Review today' }).click();
    await expect(page.getByRole('heading', { name: "Today's review" })).toBeVisible();
    await expect(page.getByText('1 / 10')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'landlord', exact: true })).toBeVisible();
    await expect(page.getByText('Recognise', { exact: true })).toBeVisible();

    // Easy on a new card gives a stability of about 8 days: enough to unlock its produce card.
    for (let n = 1; n <= 10; n += 1) {
      await expect(page.getByText(`${n} / 10`)).toBeVisible();
      await page.getByRole('button', { name: 'Show meaning' }).click();
      if (n === 1) await expect(page.getByText('casero/a, arrendador/a')).toBeVisible();
      await page.getByRole('button', { name: 'Easy' }).click();
    }
    await expect(page.getByRole('heading', { name: 'Session complete' })).toBeVisible();
    await expect(page.getByText('You reviewed 10 cards.')).toBeVisible();
    await expect(page.getByText('Easy: 10')).toBeVisible();

    await page.getByRole('link', { name: 'Back to Vocabulary' }).click();
    await expect(page.getByText('0 cards for today')).toBeVisible();
    await expect(page.getByText('10/25 learned')).toBeVisible();

    // +7 days is deliberately before the recognise due date (+8 days after Easy): a word never
    // gets both kinds of card in one session, so at +8 the recognise cards would be due and no
    // produce card would appear. At +7 only the (already unlocked) produce cards are due.
    await page.clock.fastForward(7 * DAY_MS);
    await page.reload();
    await expect(page.getByText('10 cards for today')).toBeVisible();
    await page.getByRole('link', { name: 'Review today' }).click();

    // Produce, right answer: the hint is the definition and the sentence has a gap.
    await expect(page.getByText('Produce', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: /owns a house or flat and lets other people live in it/ }),
    ).toBeVisible();
    await expect(
      page.getByText('We called the ___ because the heating was not working.'),
    ).toBeVisible();
    await noHorizontalScroll(page);
    await page.getByLabel('Type the missing word').fill('Landlord');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.getByText('Correct!')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Again' })).toHaveCount(0);
    // Easy, not Good: a card rated Good while new is still learning and comes back today.
    await page.getByRole('button', { name: 'Easy' }).click();

    // Produce, a typo: the answer is shown and "It was a typo" rates it Hard, not Again.
    await expect(page.getByText('2 / 10')).toBeVisible();
    await page.getByLabel('Type the missing word').fill('depsoit');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.getByText('Not quite. The answer is: deposit')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Good' })).toHaveCount(0);
    await noHorizontalScroll(page);
    await page.getByRole('button', { name: 'It was a typo' }).click();
    // Hard keeps the card in learning: it comes back at the end of the session.
    await expect(page.getByText('3 / 11')).toBeVisible();
  });

  test('with the level set to B2, the first visit offers the B2 topics', async ({ page }) => {
    await page.clock.install({ time: START });
    await page.goto('#/settings');
    await page.getByLabel('Target level').selectOption('B2');
    await expect(page.getByLabel('Target level')).toHaveValue('B2');

    await page.goto('#/vocabulary');
    await expect(
      page.getByRole('heading', { name: 'Choose the topics you want to learn' }),
    ).toBeVisible();
    // The B2 decks are offered, not the B1 ones.
    await expect(page.getByRole('checkbox', { name: /Housing and neighbourhoods/ })).toBeVisible();
    await expect(page.getByRole('checkbox', { name: /Home and housing/ })).toHaveCount(0);
    const start = page.getByRole('button', { name: 'Start learning' });
    await expect(start).toBeDisabled();
    await page.getByRole('checkbox', { name: /Housing and neighbourhoods/ }).check();
    await noHorizontalScroll(page);
    await start.click();

    await expect(page.getByText('10 cards for today')).toBeVisible();
    await page.getByRole('link', { name: 'Review today' }).click();
    await expect(page.getByText('1 / 10')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'accommodation', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Show meaning' }).click();
    await expect(page.getByText('alojamiento, vivienda')).toBeVisible();
    await noHorizontalScroll(page);
    await page.getByRole('button', { name: 'Easy' }).click();
    await expect(page.getByText('2 / 10')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'landlady', exact: true })).toBeVisible();
  });

  test('add a deck word from a reading review and an own word from a listening transcript', async ({
    page,
  }) => {
    // Reading: "complaints" is the deck word "complaint" (Home and housing).
    await page.goto('#/reading/practice/b1-reading-matching-0001');
    await page.getByRole('button', { name: 'Check answers' }).click();
    await expect(page.getByRole('heading', { name: 'Review' })).toBeVisible();
    await page.getByRole('button', { name: 'Add words' }).click();
    await page.getByRole('button', { name: 'complaints', exact: true }).first().click();
    const deckDialog = page.getByRole('dialog', { name: 'complaint' });
    await expect(deckDialog.getByText('queja, reclamación')).toBeVisible();
    await deckDialog.getByRole('button', { name: 'Add to my reviews' }).click();
    await expect(deckDialog.getByText('Added to your reviews.')).toBeVisible();
    await noHorizontalScroll(page);
    await deckDialog.getByRole('button', { name: 'Close' }).click();

    // Listening: "knocked" is in no deck, so it becomes an own word.
    await page.goto('#/listening/practice/b1-listening-sentence-completion-0001');
    await page.getByRole('button', { name: 'Check answers' }).click();
    await expect(page.getByRole('heading', { name: 'Review' })).toBeVisible();
    await page.getByRole('button', { name: 'Add words' }).click();
    await page.getByRole('button', { name: 'knocked', exact: true }).first().click();
    const ownDialog = page.getByRole('dialog', { name: 'knocked' });
    await expect(ownDialog.getByText('This word is not in the decks.')).toBeVisible();
    await expect(
      ownDialog.getByText('I ___ on the doors of the houses', { exact: false }),
    ).toBeVisible();
    await ownDialog.getByLabel('Word (base form)').fill('knock');
    await ownDialog.getByLabel('Spanish translation').fill('llamar (a la puerta)');
    await ownDialog.getByRole('button', { name: 'Save' }).click();
    await expect(ownDialog.getByText('Added to your reviews.')).toBeVisible();
    await ownDialog.getByRole('button', { name: 'Close' }).click();

    // Words added from exercises enter the review even before any topic is chosen.
    await page.goto('#/vocabulary/review');
    await expect(page.getByText('1 / 2')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'complaint', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Show meaning' }).click();
    await page.getByRole('button', { name: 'Easy' }).click();
    await expect(page.getByText('2 / 2')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'knock', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Show meaning' }).click();
    await expect(page.getByText('llamar (a la puerta)')).toBeVisible();
    await page.getByRole('button', { name: 'Easy' }).click();
    await expect(page.getByRole('heading', { name: 'Session complete' })).toBeVisible();
  });
});
