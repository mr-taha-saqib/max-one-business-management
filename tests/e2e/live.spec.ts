import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import pg from 'pg';
import { expect, test, toast } from './helpers';

const db = new pg.Pool({ host: process.env.PGHOST, user: 'postgres', database: 'postgres' });
const one = async (sql: string, args: unknown[] = []) => (await db.query(sql, args)).rows[0] as Record<string, unknown> | undefined;
test.afterAll(() => db.end());

async function signIn(page: Page, email: string, password = 'correct-horse') {
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}
const admin = 'maksymilian.nowak@holdwise.example';
const manager = 'katarzyna.wojcik@holdwise.example';
const employee = 'zofia.dabrowska@holdwise.example';
const ready = (page: Page) => expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();

test('wrong password and unknown people are kept out', async ({ page }) => {
  await signIn(page, admin, 'wrong');
  await expect(page.getByText('Wrong email or password.')).toBeVisible();
  await signIn(page, 'stranger@other.example');
  await expect(page.getByText('Your account has no access yet')).toBeVisible();
});

test('changes reach the database, and the server logs and notifies', async ({ page }) => {
  await signIn(page, manager);
  await ready(page);
  await expect(page.getByText('Demo mode')).toBeHidden();
  await page.goto('/project?id=00000000-0000-4000-8000-000000400001');
  await page.getByRole('button', { name: 'Add task' }).click();
  await page.getByRole('dialog').getByLabel('Task').fill('Live task');
  await page.getByRole('dialog').getByLabel('Assignee').selectOption({ label: 'Zofia Dąbrowska' });
  await page.getByRole('dialog').getByRole('button', { name: 'Add task' }).click();
  await expect.poll(() => one("select status from public.tasks where title = 'Live task'")).toEqual({ status: 'todo' });
  expect(await one("select type from public.notifications where label = 'Live task'")).toEqual({ type: 'task_assigned' });
  expect(await one("select action from public.activity where label = 'Live task'")).toEqual({ action: 'created' });
});

test('offline work is queued, survives a restart and is sent on reconnect', async ({ page, context }) => {
  await signIn(page, employee);
  await ready(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.goto('/tasks');
  await page.getByRole('checkbox', { name: 'Done: Live task' }).click();
  await expect(page.getByText('Offline, waiting to send: 1')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Offline, waiting to send: 1')).toBeVisible();
  expect(await one("select status from public.tasks where title = 'Live task'")).toEqual({ status: 'todo' });
  await context.setOffline(false);
  await expect.poll(() => one("select status, completed_at is not null as finished from public.tasks where title = 'Live task'")).toEqual({ status: 'done', finished: true });
  await expect(page.getByText(/waiting to send/)).toBeHidden();
});

test('a change the server refuses is shown, not lost silently', async ({ page, context }) => {
  await signIn(page, manager);
  await ready(page);
  await page.goto('/projects');
  await page.getByRole('link', { name: 'Harbour Offices, phase 2' }).click();
  await expect(page.getByRole('heading', { name: 'Harbour Offices, phase 2' })).toBeVisible();
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Project name').fill('Renamed while away');
  await page.getByRole('dialog').getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { name: 'Renamed while away' })).toBeVisible();
  await db.query("update public.profiles set company_ids = array['00000000-0000-4000-8000-000000200005']::uuid[] where email = $1", [manager]);
  await context.setOffline(false);
  await page.getByText('Refused changes: 1').click();
  await expect(page.getByText('The server refused these changes')).toBeVisible();
  await page.getByRole('button', { name: 'Discard' }).click();
  await expect(page.getByText('The server refused these changes')).toBeHidden();
  expect(await one("select count(*)::int as n from public.projects where name = 'Renamed while away'")).toEqual({ n: 0 });
  await db.query("update public.profiles set company_ids = array['00000000-0000-4000-8000-000000200001','00000000-0000-4000-8000-000000200005']::uuid[] where email = $1", [manager]);
});

test('files go to private storage and come back unchanged', async ({ page }) => {
  await signIn(page, admin);
  await ready(page);
  await page.goto('/documents');
  await page.getByRole('button', { name: 'Upload document' }).click();
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles({ name: 'live.txt', mimeType: 'text/plain', buffer: Buffer.from('zażółć live') });
  await page.getByRole('dialog').getByRole('button', { name: 'Upload' }).click();
  await toast(page, 'Document added');
  await expect.poll(() => one("select size from public.documents where name = 'live.txt'")).toBeTruthy();
  await expect(page.getByText('Syncing')).toBeHidden();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download: live.txt' }).click()]);
  expect(await readFile(await file.path(), 'utf8')).toBe('zażółć live');
});

test('signing out removes the local copy', async ({ page }) => {
  await signIn(page, admin);
  await ready(page);
  await expect(page.getByText('Syncing')).toBeHidden();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => new Promise<number>((done) => {
    const open = indexedDB.open('holdwise');
    open.onsuccess = () => { const r = open.result.transaction('workspaces').objectStore('workspaces').count(); r.onsuccess = () => { open.result.close(); done(r.result); }; };
  }))).toBe(0);
});
