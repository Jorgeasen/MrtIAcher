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
