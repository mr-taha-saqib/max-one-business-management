import { expect, test as base, type Page } from '@playwright/test';

/** Every test fails when the browser console shows an error. */
export const test = base.extend<{ quietConsole: void }>({
  quietConsole: [async ({ page }, use) => {
    const problems: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|Failed to fetch|net::ERR|status of 4\d\d/.test(m.text())) problems.push(m.text()); });
    page.on('pageerror', (e) => problems.push(e.message));
    const goto = page.goto.bind(page);
    page.goto = (url, options) => goto(BASE_PATH + url, options);
    await use();
    expect(problems).toEqual([]);
  }, { auto: true }],
});
export { expect };

const BASE_PATH = process.env.BASE_PATH ?? '';

export async function enter(page: Page, role: 'Admin / President' | 'Manager' | 'Employee', path = '/') {
  await page.goto(path);
  await page.getByRole('button', { name: new RegExp(`^${role}`) }).click();
  await expect(page.locator('#content')).toBeVisible();
}
export const toast = (page: Page, text: string) => expect(page.getByRole('status').filter({ hasText: text })).toBeVisible();
