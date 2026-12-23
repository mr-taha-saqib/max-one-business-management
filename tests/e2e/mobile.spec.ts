import { enter, expect, test, toast } from './helpers';

test('no page scrolls sideways, in both languages', async ({ page }) => {
  await enter(page, 'Admin / President');
  for (const lang of ['en', 'pl']) {
    await page.evaluate((l) => localStorage.setItem('holdwise-lang', l), lang);
    for (const path of ['/', '/section?s=construction', '/projects', '/project?id=00000000-0000-4000-8000-000000400001', '/tasks', '/companies', '/company?id=00000000-0000-4000-8000-000000200001', '/finance', '/team', '/reports', '/documents', '/activity', '/settings']) {
      await page.goto(path);
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${lang} ${path}`).toBeLessThanOrEqual(0);
    }
  }
});

test('menu, and deleting a transaction from its form', async ({ page }) => {
  await enter(page, 'Admin / President');
  await page.getByRole('navigation', { name: 'Quick navigation' }).getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name: 'Finance' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Finance' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Menu' })).toBeHidden();
  await page.getByRole('table', { name: 'Transactions' }).getByRole('row').nth(1).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog', { name: 'Delete transaction' }).getByRole('button', { name: 'Delete' }).click();
  await toast(page, 'Deleted');
});
