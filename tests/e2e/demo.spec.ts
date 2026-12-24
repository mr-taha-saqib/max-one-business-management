import { readFile } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';
import { enter, expect, test, toast } from './helpers';

const PATHS = ['/', '/section?s=energy', '/projects', '/tasks', '/companies', '/finance', '/team', '/reports', '/documents', '/activity', '/settings'];

test('project: create, assign, task, progress, edit, delete, and it survives a reload', async ({ page }) => {
  await enter(page, 'Admin / President', '/projects');
  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog', { name: 'New project' });
  await dialog.getByRole('button', { name: 'Create project' }).click();
  await expect(dialog.getByText('Fill in this field.')).toBeVisible();
  await dialog.getByLabel('Project name').fill('Test bridge');
  await dialog.getByLabel('Deadline').fill('2020-01-01');
  await dialog.getByRole('button', { name: 'Create project' }).click();
  await expect(dialog.getByText('The deadline must be on or after the start date.')).toBeVisible();
  await dialog.getByLabel('Deadline').fill('2030-01-01');
  await dialog.getByLabel('Manager').selectOption({ label: 'Katarzyna Wójcik' });
  await dialog.getByText('Zofia Dąbrowska').click();
  await dialog.getByLabel('Status').selectOption('active');
  await dialog.getByRole('button', { name: 'Create project' }).click();
  await toast(page, 'Project created');
  await expect(page.getByRole('heading', { name: 'Test bridge' })).toBeVisible();

  for (const title of ['Draw plans', 'Order steel']) {
    await page.getByRole('button', { name: 'Add task' }).click();
    const task = page.getByRole('dialog', { name: 'New task' });
    await task.getByLabel('Task').fill(title);
    await task.getByLabel('Assignee').selectOption({ label: 'Zofia Dąbrowska' });
    await task.getByRole('button', { name: 'Add task' }).click();
    await expect(task).toBeHidden();
  }
  await page.getByRole('checkbox', { name: 'Done: Draw plans' }).click();
  await expect(page.getByRole('progressbar', { name: 'Progress' })).toHaveAttribute('aria-valuenow', '50');
  await page.reload();
  await expect(page.getByRole('progressbar', { name: 'Progress' })).toHaveAttribute('aria-valuenow', '50');

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Project name').fill('Test bridge north');
  await page.getByRole('dialog').getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { name: 'Test bridge north' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('dialog', { name: 'Delete project' }).getByRole('button', { name: 'Delete' }).click();
  await expect(page).toHaveURL(/\/projects\/?$/);
  await expect(page.getByText('Test bridge north')).toBeHidden();
});

test('approval: employee asks, manager approves, employee is notified', async ({ page }) => {
  await enter(page, 'Employee', '/projects');
  await expect(page.getByRole('button', { name: 'New project' })).toBeHidden();
  await page.getByRole('link', { name: 'Harbour Offices, phase 2' }).click();
  await expect(page.getByRole('button', { name: 'Finance' })).toBeHidden();
  await page.getByRole('button', { name: /Notes and decisions/ }).click();
  await expect(page.getByRole('button', { name: 'Record decision' })).toBeHidden();
  await page.getByRole('button', { name: 'Request approval' }).click();
  await page.getByRole('dialog').getByLabel('What needs approval?').fill('Second crane');
  await page.getByRole('dialog').getByRole('button', { name: 'Send request' }).click();
  await toast(page, 'Request sent');
  const entry = page.getByRole('listitem').filter({ hasText: 'Second crane' });
  await expect(entry.getByRole('button', { name: 'Approve' })).toBeHidden();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await enter(page, 'Manager');
  await expect(page.getByRole('button', { name: /Notifications, unread: 3/ })).toBeVisible();
  await page.getByRole('listitem').filter({ hasText: 'Second crane' }).getByRole('button', { name: 'Approve' }).click();
  await toast(page, 'Request approved');

  await page.getByRole('button', { name: 'Sign out' }).click();
  await enter(page, 'Employee');
  await page.getByRole('button', { name: /Notifications/ }).click();
  await expect(page.getByRole('dialog', { name: 'Notifications' }).getByText('Second crane')).toBeVisible();
  await page.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();
});

test('finance: record, filter, export to Excel and CSV, delete', async ({ page }) => {
  await enter(page, 'Admin / President', '/finance');
  await page.getByRole('button', { name: 'Record transaction' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Amount').fill('1234.56');
  await dialog.getByLabel('Type').selectOption('income');
  await dialog.getByLabel('Client or supplier').fill('Żółta Łódź');
  await dialog.getByRole('button', { name: 'Record transaction' }).click();
  await toast(page, 'Transaction recorded');
  await page.getByRole('searchbox', { name: 'Search transactions' }).fill('żółta');
  await expect(page.getByRole('table', { name: 'Transactions' }).getByRole('row')).toHaveCount(2);
  await expect(page.getByText('+PLN 1,234.56').or(page.getByText('+PLN 1,234.56'))).toBeVisible();

  const [xlsx] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Excel' }).click()]);
  expect(xlsx.suggestedFilename()).toMatch(/^holdwise-finance-.*\.xlsx$/);
  const sheet = strFromU8(unzipSync(await readFile(await xlsx.path()))['xl/worksheets/sheet1.xml']!);
  expect(sheet).toContain('Żółta Łódź');
  expect(sheet).toContain('<v>1234.56</v>');
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV' }).click()]);
  expect((await readFile(await csv.path(), 'utf8')).trim().split('\r\n')).toHaveLength(2);

  await page.getByRole('button', { name: 'Delete: Żółta Łódź' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('No matches')).toBeVisible();
});

test('documents: upload, download the same bytes, delete', async ({ page }) => {
  await enter(page, 'Manager', '/documents');
  await page.getByRole('button', { name: 'Upload document' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Upload' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Choose a file first.');
  await dialog.locator('input[type=file]').setInputFiles({ name: 'umowa.txt', mimeType: 'text/plain', buffer: Buffer.from('zażółć') });
  await dialog.getByRole('button', { name: 'Upload' }).click();
  await toast(page, 'Document added');
  await page.reload();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download: umowa.txt' }).click()]);
  expect(await readFile(await file.path(), 'utf8')).toBe('zażółć');
  const [sample] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download: Liability insurance.pdf' }).click()]);
  expect((await readFile(await sample.path())).subarray(0, 5).toString()).toBe('%PDF-');
  await page.getByRole('button', { name: 'Delete: umowa.txt' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('umowa.txt')).toBeHidden();
});

test('reports: employee submits, manager reviews', async ({ page }) => {
  await enter(page, 'Employee', '/reports');
  await page.getByRole('button', { name: 'Write report' }).click();
  await page.getByRole('dialog').getByLabel('Summary').fill('All quiet on level five');
  await page.getByRole('dialog').getByRole('button', { name: 'Submit report' }).click();
  await toast(page, 'Report submitted');
  await expect(page.getByRole('button', { name: 'Mark as reviewed' })).toBeHidden();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await enter(page, 'Manager', '/reports');
  await page.getByRole('searchbox', { name: 'Search reports' }).fill('level five');
  await page.getByRole('button', { name: 'Mark as reviewed' }).click();
  await toast(page, 'Report reviewed');
});

test('companies and people: add, assign, protect records and the last admin', async ({ page }) => {
  await enter(page, 'Admin / President', '/companies');
  await page.getByRole('button', { name: 'New company' }).click();
  await page.getByRole('dialog').getByLabel('Company name').fill('Fresh Co');
  await page.getByRole('dialog').getByRole('button', { name: 'Add company' }).click();
  await page.getByRole('link', { name: /Fresh Co/ }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page).toHaveURL(/\/companies\/?$/);
  await page.getByRole('link', { name: /Norda Build/ }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await toast(page, 'This company still has projects');

  await page.getByRole('link', { name: 'Team', exact: true }).first().click();
  await page.getByRole('button', { name: 'Add person' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Full name').fill('Ewa Test');
  await dialog.getByLabel('Email').fill('zofia.dabrowska@holdwise.example');
  await dialog.getByRole('button', { name: 'Add person' }).click();
  await expect(dialog.getByText('Someone already uses this address.')).toBeVisible();
  await dialog.getByLabel('Email').fill('ewa@holdwise.example');
  await dialog.getByRole('button', { name: 'Add person' }).click();
  await toast(page, 'Person added');
  await page.getByRole('button', { name: 'Edit: Maksymilian Nowak' }).click();
  await page.getByRole('dialog').getByLabel('Role').selectOption('employee');
  await page.getByRole('dialog').getByRole('button', { name: 'Save changes' }).click();
  await toast(page, 'At least one active admin is required.');
});

test('board: moving a card changes the project status', async ({ page }) => {
  await enter(page, 'Admin / President', '/projects');
  await page.getByRole('button', { name: 'Board' }).click();
  await page.getByRole('listitem').filter({ hasText: 'Conference season' }).dragTo(page.getByRole('region', { name: 'On hold' }), { targetPosition: { x: 60, y: 20 } });
  await expect(page.getByRole('region', { name: 'On hold' }).getByText('Conference season')).toBeVisible();
});

test('dashboard numbers open the list behind them', async ({ page }) => {
  await enter(page, 'Admin / President');
  const strip = page.getByRole('region', { name: 'Needs your attention' });
  for (const [label, heading, table] of [['Overdue tasks', 'Tasks', 'Tasks'], ['Documents to renew', 'Documents', 'Documents']] as const) {
    await page.goto('/');
    const link = strip.getByRole('link', { name: new RegExp(label) });
    const count = Number(/\d+/.exec(await link.innerText())![0]);
    expect(count).toBeGreaterThan(0);
    await link.click();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await expect(page.getByRole('table', { name: table }).getByRole('row')).toHaveCount(count + 1);
  }
  await page.goto('/');
  await strip.getByRole('link', { name: /Reports to review/ }).click();
  await expect(page.getByRole('combobox', { name: 'Status' })).toHaveValue('submitted');
  await page.goto('/');
  await strip.getByRole('link', { name: /Approvals waiting/ }).click();
  await expect(page.getByRole('heading', { name: 'Waiting for a decision' })).toBeInViewport();
});

test('create from any page, and undo a finished task', async ({ page }) => {
  await enter(page, 'Admin / President', '/tasks');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await page.getByRole('banner').getByRole('button', { name: 'New task' }).click();
  const dialog = page.getByRole('dialog', { name: 'New task' });
  await dialog.getByLabel('Task').fill('Call the notary');
  await dialog.getByRole('button', { name: 'Add task' }).click();
  await toast(page, 'Task added');
  await page.getByRole('checkbox', { name: 'Done: Call the notary' }).click();
  await expect(page.getByRole('checkbox', { name: 'Done: Call the notary' })).toBeHidden();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('checkbox', { name: 'Done: Call the notary' })).not.toBeChecked();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await enter(page, 'Employee', '/companies');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.getByRole('banner').getByRole('button', { name: 'Write report' })).toBeVisible();
  await expect(page.getByRole('banner').getByRole('button', { name: 'New project' })).toBeHidden();
});

test('search, language and theme', async ({ page }) => {
  await enter(page, 'Admin / President');
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Search' }).fill('wrzesnia');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Solar farm Września' })).toBeVisible();
  await page.getByRole('button', { name: 'Switch to Polish' }).click();
  await expect(page.getByRole('link', { name: 'Pulpit' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'pl');
  await page.getByRole('button', { name: 'Ciemny motyw' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('link', { name: 'Pulpit' })).toBeVisible();
});

test('backup: download, change, restore', async ({ page }) => {
  await enter(page, 'Admin / President', '/settings');
  const [backup] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download', exact: true }).click()]);
  const path = await backup.path();
  await page.getByRole('link', { name: 'Tasks', exact: true }).click();
  await page.getByRole('button', { name: 'Delete: Fence the northern plot' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Fence the northern plot')).toBeHidden();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await toast(page, 'This is not a Holdwise backup file.');
  await page.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: await readFile(path) });
  await page.getByRole('dialog').getByRole('button', { name: 'Restore' }).click();
  await toast(page, 'Backup restored');
  await page.getByRole('link', { name: 'Tasks', exact: true }).click();
  await expect(page.getByText('Fence the northern plot')).toBeVisible();
});

test('offline: every page opens, and changes are kept', async ({ page, context }) => {
  await enter(page, 'Admin / President');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(async () => (await (await caches.open('holdwise-pages-v2')).keys()).length)).toBe(13);
  await page.reload();
  await context.setOffline(true);
  for (const path of [...PATHS, '/project?id=00000000-0000-4000-8000-000000400013', '/company?id=00000000-0000-4000-8000-000000200003']) {
    await page.goto(path);
    await expect(page.getByRole('main').getByRole('heading', { level: 1 }), path).toBeVisible();
  }
  await page.getByRole('link', { name: 'Tasks', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible();
  await expect(page.getByText('Offline')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Done: Fence the northern plot' }).click();
  await toast(page, 'Task completed');
  await context.setOffline(false);
  await page.reload();
  await expect(page.getByText('Fence the northern plot')).toBeHidden();
});

test('every link in the navigation leads to a page', async ({ page, request }) => {
  await enter(page, 'Admin / President');
  const hrefs = new Set<string>();
  for (const path of PATHS) {
    await page.goto(path);
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
    for (const h of await page.locator('a[href^="/"]').evaluateAll((all) => all.map((a) => a.getAttribute('href')!))) hrefs.add(h.split('?')[0]!);
  }
  for (const h of hrefs) expect((await request.get(h)).status(), h).toBe(200);
  expect(await page.locator('a[href="#"], a:not([href])').count()).toBe(0);
});

test('records outside your rights are not reachable by address', async ({ page }) => {
  await enter(page, 'Employee', '/finance');
  await expect(page.getByText('Only managers can see finances')).toBeVisible();
  await page.goto('/project?id=00000000-0000-4000-8000-000000400005');
  await expect(page.getByText('Nothing here')).toBeVisible();
});
