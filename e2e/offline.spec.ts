import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const TASK_ID = 'b1-reading-gapped-text-0002';
const TASK = JSON.parse(
  readFileSync(new URL(`../content/b1/reading/${TASK_ID}.json`, import.meta.url), 'utf8'),
) as { title: string };

test('offline: open a task never opened before', async ({ page, context }) => {
  await page.goto('#/');
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  // The service worker installs once everything (content chunks included) is precached.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // A page opened before the worker was active is not controlled by it: reload under the worker.
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);

  await context.setOffline(true);
  // Offline for real: anything not precached fails.
  const probe = await page.evaluate(() =>
    fetch(`./not-precached-${Date.now()}.json`).then(
      () => 'online',
      () => 'offline',
    ),
  );
  expect(probe).toBe('offline');

  await page.evaluate((id) => {
    window.location.hash = `#/reading/practice/${id}`;
  }, TASK_ID);
  await expect(page.getByRole('heading', { name: TASK.title }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check answers' })).toBeVisible();
  await context.setOffline(false);
});
