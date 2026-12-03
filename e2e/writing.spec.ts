import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const PRODUCTION_ID = 'b1-writing-written-production-0001';
const COPRODUCTION_ID = 'b1-writing-written-coproduction-mediation-0001';

const coproductionKey = (
  JSON.parse(
    readFileSync(new URL(`../content/b1/writing/${COPRODUCTION_ID}.json`, import.meta.url), 'utf8'),
  ) as { mediationKey: string }
).mediationKey;

const SAMPLE =
  'My grandmother Rosa is the most important person in my family. She is kind, patient and very funny.';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

const answerBox = (page: Page) => page.getByRole('textbox', { name: 'Your answer' });

async function handIn(page: Page) {
  await page.getByRole('button', { name: 'Hand in' }).click();
  await page.getByRole('button', { name: 'Yes, hand in' }).click();
  await expect(page).toHaveURL(/#\/writing\/attempt\//);
}

/** Text of the writing attempt in progress as stored in IndexedDB (undefined until saved). */
function storedText(page: Page): Promise<string | undefined> {
  return page.evaluate(
    () =>
      new Promise<string | undefined>((resolve, reject) => {
        const open = indexedDB.open('mrtiacher');
        open.onerror = () => reject(new Error('could not open the database'));
        open.onsuccess = () => {
          const db = open.result;
          const all = db.transaction('attempts').objectStore('attempts').getAll();
          all.onerror = () => reject(new Error('could not read the attempts'));
          all.onsuccess = () => {
            db.close();
            const rows = all.result as {
              activity: string;
              status: string;
              tasks: { text?: string }[];
            }[];
            const row = rows.find((r) => r.activity === 'writing' && r.status === 'in-progress');
            resolve(row?.tasks[0]?.text);
          };
        };
      }),
  );
}

/** Copies the correction package and returns what reached the clipboard. */
async function copyPackage(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Copy package' }).click();
  await expect(page.getByText('Copied. Paste it into a new chat in claude.ai.')).toBeVisible();
  return page.evaluate(() => navigator.clipboard.readText());
}

test('production practice: write, hand in, copy the package, paste the marks and see /40', async ({
  page,
}) => {
  await page.goto(`#/writing/practice/${PRODUCTION_ID}`);
  await expect(
    page.getByRole('heading', { name: 'An important person in my family' }),
  ).toBeVisible();
  await expect(page.getByText(/^0 words · target 125–150$/)).toBeVisible();

  await answerBox(page).fill(SAMPLE);
  await expect(page.getByText(/^18 words · target 125–150$/)).toBeVisible();
  await expect(page.getByText('Below the minimum')).toBeVisible();

  await handIn(page);
  const pkg = await copyPackage(page);
  expect(pkg).toContain(`=== TASK 1 of 1: ${PRODUCTION_ID} ===`);
  expect(pkg).toContain(SAMPLE);

  const answer = [
    'Good effort: the text is clear but far too short.',
    '',
    '```',
    'MRTIACHER-MARKS',
    `task: ${PRODUCTION_ID}`,
    'task-fulfilment: 5',
    'organisation: 6.5',
    'range: 7',
    'accuracy: 8',
    'END-MARKS',
    '```',
  ].join('\n');
  await page.getByRole('textbox', { name: "Claude's answer" }).fill(answer);
  await page.getByRole('button', { name: 'Read marks' }).click();
  await expect(page.getByText('Task fulfilment: 5')).toBeVisible();
  await page.getByRole('button', { name: 'Save marks' }).click();

  await expect(page.getByRole('heading', { name: 'Results' })).toBeVisible();
  await expect(page.getByText('Total: 26.5/40')).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Organisation: 6.5' })).toBeVisible();
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Range and variety: 7' }),
  ).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Accuracy: 8' })).toBeVisible();
});

test('section: time runs out, the text is handed in as it was and the grade is pending', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('#/writing/section');
  await page.getByRole('button', { name: 'Start section' }).click();
  await expect(page.getByText(/Task 1 of 2/)).toBeVisible();
  await expect(page.getByRole('timer')).toBeVisible();

  await answerBox(page).fill(SAMPLE);
  await page.clock.fastForward(60 * 60_000 + 1_000);

  // At time-up the section hands itself in and opens the correction page.
  await expect(page).toHaveURL(/#\/writing\/attempt\//);
  await expect(page.getByRole('button', { name: 'Copy package' })).toBeVisible();
  const pkg = await copyPackage(page);
  expect(pkg).toContain(SAMPLE);
  expect(pkg).toContain('=== TASK 2 of 2:');

  await page.goto('#/writing');
  await expect(page.getByText('Section · pending grading')).toBeVisible();
});

test('paper mode: no answer box, and the package asks for the photo', async ({ page }) => {
  await page.goto(`#/writing/practice/${PRODUCTION_ID}?medium=paper`);
  await expect(page.getByText(/Write your answer by hand on paper/)).toBeVisible();
  await expect(page.getByText('Target: 125–150 words')).toBeVisible();
  await expect(answerBox(page)).toHaveCount(0);

  await handIn(page);
  await expect(page.getByText(/Attach a photo of your handwritten text/)).toBeVisible();
  const pkg = await copyPackage(page);
  expect(pkg).toContain('attached photo');
});

test('reloading in the middle of a practice keeps the text', async ({ page }) => {
  await page.clock.install();
  await page.goto(`#/writing/practice/${COPRODUCTION_ID}`);
  await answerBox(page).fill(SAMPLE);
  // Autosave runs 1000 ms after the last keystroke: move the clock past it and wait for the row.
  await page.clock.fastForward(1_100);
  await expect.poll(() => storedText(page)).toBe(SAMPLE);
  await page.reload();
  await expect(answerBox(page)).toHaveValue(SAMPLE);
  await expect(page.getByText(/^18 words · target 100–125$/)).toBeVisible();
});

test.describe('360px', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('coproduction practice has no horizontal scroll', async ({ page }) => {
    await page.goto(`#/writing/practice/${COPRODUCTION_ID}`);
    await expect(
      page.getByRole('heading', { name: 'Getting fit at the sports centre' }),
    ).toBeVisible();
    await expect(page.getByText('Source: Parkside Town Council, Sports Office')).toBeVisible();
    await expect(answerBox(page)).toBeVisible();
    // The mediation key is for the marker only.
    await expect(page.locator('body')).not.toContainText(coproductionKey);
    await expect(page.locator('body')).not.toContainText('Expected selection');
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(360);
  });
});
