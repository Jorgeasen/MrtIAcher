import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const MONOLOGUE_ID = 'b1-speaking-oral-monologue-0001';
const DIALOGUE_ID = 'b1-speaking-oral-dialogue-0001';
const MEDIATION_ID = 'b1-mediation-oral-mediation-0001';

const mediationKey = (
  JSON.parse(
    readFileSync(new URL(`../content/b1/mediation/${MEDIATION_ID}.json`, import.meta.url), 'utf8'),
  ) as { mediationKey: string }
).mediationKey;

test.use({ permissions: ['microphone', 'clipboard-read', 'clipboard-write'] });

/** Copies the examiner pass (voice) and returns what reached the clipboard. */
async function copyPass(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Copy examiner pass (voice)' }).click();
  await expect(page.getByText('Copied. Paste it into a new chat in claude.ai.')).toBeVisible();
  return page.evaluate(() => navigator.clipboard.readText());
}

/** A canned claude.ai evaluation with one MRTIACHER-MARKS block per task. */
function evaluation(blocks: { taskId: string; marks: Record<string, string> }[]): string {
  return [
    'Well done: you answered every question and kept going for the whole time.',
    '',
    ...blocks.flatMap(({ taskId, marks }) => [
      '```',
      'MRTIACHER-MARKS',
      `task: ${taskId}`,
      ...Object.entries(marks).map(([criterion, band]) => `${criterion}: ${band}`),
      'END-MARKS',
      '```',
      '',
    ]),
  ].join('\n');
}

async function pasteAndSave(page: Page, answer: string) {
  await page.getByRole('textbox', { name: "Claude's answer" }).fill(answer);
  await page.getByRole('button', { name: 'Read marks' }).click();
  await page.getByRole('button', { name: 'Save marks' }).click();
}

/** Opens a solo practice, skips the preparation, speaks (fake microphone) and finishes. */
async function practise(page: Page, taskId: string) {
  await page.goto(`#/speaking/practice/${taskId}`);
  await page.getByRole('button', { name: 'Skip preparation' }).click();
  await page.getByRole('button', { name: 'Start speaking' }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await page.getByRole('button', { name: "I've finished" }).click();
  await expect(page.getByRole('heading', { name: 'Practice finished' })).toBeVisible();
}

const noHorizontalScroll = async (page: Page) => {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
};

test('monologue practice: record, copy the pass, paste the marks, self-assess and see /50 and /100', async ({
  page,
}) => {
  await page.goto(`#/speaking/practice/${MONOLOGUE_ID}`);
  await expect(page.getByRole('heading', { name: 'Good friends' })).toBeVisible();
  await expect(page.getByText(/^Preparation: 8:00$/)).toBeVisible();
  await page.getByRole('button', { name: 'Skip preparation' }).click();
  await expect(page.getByText('Preparation time is over.')).toBeVisible();

  await page.getByRole('button', { name: 'Start speaking' }).click();
  await expect(page.getByRole('status', { name: 'Recording' })).toBeVisible();
  await page.getByRole('button', { name: "I've finished" }).click();

  await expect(page.getByRole('heading', { name: 'Practice finished' })).toBeVisible();
  await expect(page.getByLabel('Your recording')).toBeVisible();
  const pass = await copyPass(page);
  expect(pass).toContain(`=== TASK 1 of 1: ${MONOLOGUE_ID} ===`);
  expect(pass).toContain('Phonological control (phonological-control)');

  await page.getByRole('button', { name: 'Go to marks' }).click();
  await expect(page).toHaveURL(/#\/speaking\/attempt\//);
  await pasteAndSave(
    page,
    evaluation([
      {
        taskId: MONOLOGUE_ID,
        marks: {
          'task-fulfilment': '8',
          organisation: '7',
          'phonological-control': '9',
          range: '6.5',
          accuracy: '6.5',
        },
      },
    ]),
  );

  // Claude's phonological control is only an estimate: the task waits for the learner's band.
  await expect(
    page.getByText('Waiting for your phonological control self-assessment'),
  ).toBeVisible();
  const self = page.getByRole('region', { name: 'Phonological control: Good friends' });
  await expect(self.getByLabel('Your recording')).toBeVisible();
  await expect(self.getByText("Claude's estimate: 9")).toBeVisible();
  await expect(self.getByText(/Clearly intelligible all the time/)).toBeVisible();
  await self.getByLabel('Your band').selectOption('8');
  await self.getByRole('button', { name: 'Save my assessment' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Results' })).toBeVisible();
  await expect(page.getByText('Total: 36/50')).toBeVisible();
  await expect(page.getByText('Counted twice (two examiners): 72/100')).toBeVisible();
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Phonological control: 8 (self-assessed)' }),
  ).toBeVisible();
});

test('section: three cards, 20 minutes to prepare, the guide clock and the marks of the three tasks', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('#/speaking/section');
  await page.getByRole('button', { name: 'Start section' }).click();

  await expect(page.getByText(/^Preparation: 20:00$/)).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Task \d: / })).toHaveCount(3);
  const pass = await copyPass(page);
  expect(pass).toContain('=== TASK 1 of 3: b1-speaking-oral-monologue-');
  expect(pass).toContain('=== TASK 2 of 3: b1-speaking-oral-dialogue-');
  expect(pass).toContain('=== TASK 3 of 3: b1-mediation-oral-mediation-');
  await expect(page.getByRole('button', { name: 'Start the conversation' })).toHaveCount(0);

  await page.clock.fastForward(20 * 60_000 + 1_000);
  await expect(page.getByText('Preparation time is over.')).toBeVisible();
  await page.getByRole('button', { name: 'Start the conversation' }).click();

  await expect(page.getByRole('heading', { name: 'Task 1 of 3: Monologue' })).toBeVisible();
  await expect(page.getByText(/^Guide time: 5:30$/)).toBeVisible();
  await page.clock.fastForward(6 * 60_000);
  await expect(page.getByText('The guide time for this task is over.')).toBeVisible();
  await page.getByRole('button', { name: 'Next task' }).click();
  await expect(page.getByRole('heading', { name: 'Task 2 of 3: Dialogue' })).toBeVisible();
  await expect(page.getByText(/^Guide time: 5:00$/)).toBeVisible();
  await page.getByRole('button', { name: 'Next task' }).click();
  await expect(page.getByRole('heading', { name: 'Task 3 of 3: Oral mediation' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next task' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Finished' }).click();

  await expect(page).toHaveURL(/#\/speaking\/attempt\//);
  const ids = [...pass.matchAll(/=== TASK \d of 3: (\S+) ===/g)].map((m) => m[1] ?? '');
  expect(ids).toHaveLength(3);
  const [monologue, dialogue, mediation] = ids;
  const five = (interaction: boolean) => ({
    'task-fulfilment': '8',
    [interaction ? 'interaction' : 'organisation']: '8',
    'phonological-control': '6.5',
    range: '6.5',
    accuracy: '6.5',
  });
  await pasteAndSave(
    page,
    evaluation([
      { taskId: monologue ?? '', marks: five(false) },
      { taskId: dialogue ?? '', marks: five(true) },
      { taskId: mediation ?? '', marks: { 'mediation-task': '8', 'mediation-strategies': '7' } },
    ]),
  );

  // No recording in the section: assess from memory, starting from Claude's estimate.
  // Each save remounts the regions, so they are re-queried by position rather than snapshotted.
  const regions = page.getByRole('region', { name: /^Phonological control: / });
  const waiting = page.getByText('Waiting for your phonological control self-assessment');
  await expect(regions).toHaveCount(2);
  await expect(waiting).toHaveCount(2);
  for (const i of [0, 1]) {
    const self = regions.nth(i);
    await expect(self.getByText('There is no recording of this task')).toBeVisible();
    await self.getByRole('button', { name: 'Save my assessment' }).click();
    if (i === 0) await expect(waiting).toHaveCount(1);
  }

  await expect(page.getByRole('heading', { level: 1, name: 'Results' })).toBeVisible();
  await expect(page.getByText('Total: 35.5/50')).toHaveCount(2);
  await expect(page.getByText('Speaking: 142/200')).toBeVisible();
  await expect(page.getByText('Speaking mark: 7.1 / 10')).toBeVisible();
  await expect(page.getByText('Oral mediation: 15/20')).toBeVisible();
});

test('mediation page shows the latest oral mediation', async ({ page }) => {
  await practise(page, MEDIATION_ID);
  await page.getByRole('button', { name: 'Go to marks' }).click();
  await pasteAndSave(
    page,
    evaluation([
      { taskId: MEDIATION_ID, marks: { 'mediation-task': '8', 'mediation-strategies': '6.5' } },
    ]),
  );
  await expect(page.getByText('Oral mediation: 14.5/20')).toBeVisible();

  await page.goto('#/mediation');
  await expect(page.getByText('Latest oral mediation: 14.5/20')).toBeVisible();
  await expect(page.getByText('No written mediation has been marked yet.')).toBeVisible();
  await expect(page.getByText('Mediation mark (orientative): Pending')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Oral mediation (Speaking)' })).toBeVisible();
});

test.describe('360px', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('oral mediation card has no horizontal scroll and hides the mediation key', async ({
    page,
  }) => {
    await page.goto(`#/speaking/practice/${MEDIATION_ID}`);
    await expect(
      page.getByRole('heading', { name: 'City bikes for a new neighbour' }),
    ).toBeVisible();
    await expect(
      page.getByText('Source: Riverton City Council, Transport Department'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Skip preparation' })).toBeVisible();
    await expect(page.locator('body')).not.toContainText(mediationKey);
    await expect(page.locator('body')).not.toContainText('Expected selection');
    await noHorizontalScroll(page);
  });

  test('with transcription on, the capture choice is offered and fits', async ({ page }) => {
    await page.goto('#/settings');
    await page.getByRole('checkbox', { name: 'Transcribe my speaking practice' }).check();
    await page.goto(`#/speaking/practice/${MONOLOGUE_ID}`);
    const choice = page.getByRole('radiogroup', { name: 'How to use the microphone' });
    await expect(choice).toBeVisible();
    await expect(
      choice.getByRole('radio', { name: 'Both (if this browser allows it)' }),
    ).toBeChecked();
    await choice.getByRole('radio', { name: 'Record me' }).check();
    await expect(page.getByText(/Transcription is on/)).toBeHidden();
    await noHorizontalScroll(page);
  });

  test('self-assessment of a dialogue without a recording has no horizontal scroll', async ({
    page,
  }) => {
    await page.goto(`#/speaking/practice/${DIALOGUE_ID}`);
    await expect(
      page.getByRole('heading', { name: 'Music for the end-of-year party' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Skip preparation' }).click();
    await page.getByRole('button', { name: 'Start speaking' }).click();
    await expect(page.getByText('Not recording')).toBeVisible();
    await page.getByRole('button', { name: "I've finished" }).click();
    await page.getByRole('button', { name: 'Go to marks' }).click();

    const self = page.getByRole('region', {
      name: 'Phonological control: Music for the end-of-year party',
    });
    await expect(self.getByText('There is no recording of this task')).toBeVisible();
    await expect(self.getByText(/Clearly intelligible all the time/)).toBeVisible();
    await noHorizontalScroll(page);
  });
});
