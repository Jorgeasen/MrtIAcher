import { expect, test } from '@playwright/test';

test('home loads with its greeting', async ({ page }) => {
  await page.goto('./');
  await expect(
    page.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening)$/ }),
  ).toBeVisible();
  // Without viewport-fit=cover iOS reports every env(safe-area-inset-*) as 0.
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    'content',
    /viewport-fit=cover/,
  );
});

test('deep link opens the page', async ({ page }) => {
  await page.goto('#/progress');
  await expect(page.getByRole('link', { name: 'Progress' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: /^Good / })).toBeHidden();
});

test('a skill route marks Practice', async ({ page }) => {
  await page.goto('#/reading');
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(nav.getByRole('link', { name: 'Practice' })).toHaveAttribute('aria-current', 'page');
  await expect(nav.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('reaches a skill through Practice with the bottom bar', async ({ page }) => {
    await page.goto('./');
    await page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('link', { name: 'Practice' })
      .click();
    await page.getByRole('link', { name: /^Reading/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Reading' })).toBeVisible();
  });

  test('opens the next screen at the top after navigating from the bottom of a long one', async ({
    page,
  }) => {
    await page.goto('#/reading/practice/b1-reading-multiple-choice-0001');
    await expect(page.getByRole('button', { name: 'Check answers' })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('link', { name: 'Progress' })
      .click();
    await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('the bottom bar does not cover the last button of a long task', async ({ page }) => {
    await page.goto('#/reading/practice/b1-reading-multiple-choice-0001');
    const check = page.getByRole('button', { name: 'Check answers' });
    await expect(check).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));

    const bar = await page.getByRole('navigation', { name: 'Main navigation' }).boundingBox();
    const button = await check.boundingBox();
    expect(bar).not.toBeNull();
    expect(button).not.toBeNull();
    if (!bar || !button) return;
    expect(button.y + button.height).toBeLessThanOrEqual(bar.y);
    // Nothing sits on top of the button at its centre.
    const onTop = await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.textContent ?? null,
      { x: button.x + button.width / 2, y: button.y + button.height / 2 },
    );
    expect(onTop).toBe('Check answers');
    await check.click({ trial: true });
  });
});

test.describe('no horizontal scroll at 360px', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  for (const route of [
    './',
    '#/practice',
    '#/settings',
    '#/reading',
    '#/listening',
    '#/writing',
    '#/speaking',
    '#/speaking/section',
    '#/mediation',
    '#/vocabulary',
    '#/vocabulary/review',
    '#/mock',
    '#/progress',
  ]) {
    test(`route ${route}`, async ({ page }) => {
      await page.goto(route);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});

test.describe('Progress in Spanish at 360px', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('a skill not practised yet fits without horizontal scroll', async ({ page }) => {
    // One reading section, so the estimate table shows the other skills as not practised yet.
    await page.goto('#/reading/section');
    await page.getByRole('button', { name: 'Start section' }).click();
    await expect(page.getByText(/Task 1 of 3/)).toBeVisible();
    await page.getByRole('combobox').first().selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Submit section' }).click();
    await page.getByRole('button', { name: 'Yes, submit' }).click();
    await expect(page.getByRole('heading', { name: 'Section result' })).toBeVisible();

    await page.goto('#/settings');
    await page.getByLabel('Language').selectOption({ label: 'Español' });
    await expect(page.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeVisible();
    await page.goto('#/progress');
    const row = page.getByRole('row', { name: /^Comprensión oral/ });
    await expect(row.getByText('Aún sin practicar')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
