import { expect, test } from '@playwright/test';

test.describe('Home on a phone', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('an empty profile shows the greeting, For today and the five skills without horizontal scroll', async ({
    page,
  }) => {
    await page.goto('./');
    await expect(
      page.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening)$/ }),
    ).toBeVisible();
    const today = page.getByRole('region', { name: 'For today' });
    await expect(today).toBeVisible();
    await expect(today.getByRole('link', { name: 'Start practising' })).toBeVisible();
    await expect(today.getByRole('link', { name: 'Start a mock exam' })).toBeVisible();
    const skills = page.getByRole('list', { name: 'Your skills' });
    await expect(skills.getByRole('listitem')).toHaveCount(5);
    for (const name of ['Reading', 'Listening', 'Writing', 'Speaking', 'Mediation']) {
      await expect(skills.getByRole('link', { name: new RegExp(`^${name}`) })).toBeVisible();
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('the bottom bar does not cover the Mediation tile, the last one', async ({ page }) => {
    await page.goto('./');
    const tile = page
      .getByRole('list', { name: 'Your skills' })
      .getByRole('link', { name: /^Mediation/ });
    await expect(tile).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));

    const bar = await page.getByRole('navigation', { name: 'Main navigation' }).boundingBox();
    const box = await tile.boundingBox();
    expect(bar).not.toBeNull();
    expect(box).not.toBeNull();
    if (!bar || !box) return;
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
    const onTop = await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.closest('a')?.getAttribute('href') ?? null,
      { x: box.x + box.width / 2, y: box.y + box.height / 2 },
    );
    expect(onTop).toBe('#/mediation');
    await tile.click();
    await expect(page.getByRole('heading', { level: 1, name: 'Mediation' })).toBeVisible();
  });

  test('the name from Settings shows in the greeting', async ({ page }) => {
    await page.goto('#/settings');
    const name = page.getByLabel('Your name');
    await name.fill('Jorge');
    // The bottom bar hides while a text field has the focus on a phone.
    await name.blur();
    await page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('link', { name: 'Home' })
      .click();
    await expect(page.getByRole('heading', { level: 1, name: /, Jorge$/ })).toBeVisible();
  });
});
