import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, lastMonths, weekStart } from '@/lib/dates';
import { deriveEffects } from '@/lib/effects';
import { toCSV, toXLSX } from '@/lib/export';
import { messages } from '@/lib/messages';
import { byCategory, change, comparePeriods, deadlines, monthly, projectProgress, totals } from '@/lib/metrics';
import { applyOperation, companyIsInUse, diff } from '@/lib/operations';
import { canApply, visibleTo } from '@/lib/permissions';
import { createSeed, DEMO_USERS } from '@/lib/seed';
import type { Operation, Profile, Transaction } from '@/lib/types';

const REF = '2026-12-23';
const seed = createSeed(REF);
const user = (id: string) => seed.profiles.find((p) => p.id === id)!;
const admin = user(DEMO_USERS.admin);
const manager = user(DEMO_USERS.manager);
const employee = user(DEMO_USERS.employee);

describe('dates', () => {
  it('handles month ends, leap years and weeks', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(weekStart('2026-12-27')).toBe('2026-12-21');
    expect(weekStart('2026-12-21')).toBe('2026-12-21');
    expect(lastMonths(3, '2027-01-31')).toEqual(['2026-11', '2026-12', '2027-01']);
  });
});

describe('seed', () => {
  it('has eight sections, unique ids and valid links', () => {
    expect(seed.sections).toHaveLength(8);
    for (const s of seed.sections) expect(seed.projects.some((p) => p.section_id === s.id)).toBe(true);
    const ids = Object.values(seed).flat().map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of seed.transactions) {
      expect(t.amount).toBeGreaterThan(0);
      expect(t.occurred_on <= REF).toBe(true);
      if (t.project_id) expect(seed.projects.find((p) => p.id === t.project_id)!.company_id).toBe(t.company_id);
    }
    for (const a of seed.activity.filter((x) => x.entity === 'tasks')) expect(seed.tasks.find((t) => t.id === a.entity_id)?.title).toBe(a.label);
  });
  it('is the same on every run', () => expect(createSeed(REF)).toEqual(seed));
});

describe('metrics', () => {
  const tx = (kind: Transaction['kind'], amount: number, occurred_on: string, category = 'sales') => ({ kind, amount, occurred_on, category }) as Transaction;
  it('adds up money and compares equal periods', () => {
    const list = [tx('income', 100, '2026-12-23'), tx('expense', 30, '2026-11-24'), tx('income', 50, '2026-11-23'), tx('income', 7, '2026-10-24')];
    const { current, previous } = comparePeriods(list, 30, REF);
    expect(current).toEqual({ income: 100, expense: 30, net: 70 });
    expect(previous).toEqual({ income: 50, expense: 0, net: 50 });
    expect(change(70, 50)).toBeCloseTo(0.4);
    expect(change(5, 0)).toBeNull();
    expect(change(-50, -100)).toBeCloseTo(0.5);
  });
  it('monthly rows match the total for the same months', () => {
    const rows = monthly(seed.transactions, 12, REF);
    const sum = totals(seed.transactions.filter((t) => t.occurred_on >= '2026-01-01'));
    expect(rows.reduce((s, r) => s + r.income, 0)).toBeCloseTo(sum.income);
    expect(rows.reduce((s, r) => s + r.expense, 0)).toBeCloseTo(sum.expense);
  });
  it('folds small categories without losing money', () => {
    const list = ['a', 'b', 'c', 'd'].map((c, i) => tx('expense', 10 - i, REF, c));
    expect(byCategory(list, 'expense', 3)).toEqual([{ category: 'a', amount: 10 }, { category: 'b', amount: 9 }, { category: 'rest', amount: 15 }]);
  });
  it('counts progress from tasks only when asked to', () => {
    const p = { ...seed.projects[0]!, auto_progress: true, status: 'active' as const };
    const own = seed.tasks.filter((t) => t.project_id === p.id);
    expect(projectProgress(p, own)).toBe(Math.round((own.filter((t) => t.status === 'done').length / own.length) * 100));
    expect(projectProgress({ ...p, auto_progress: false, progress: 12 }, own)).toBe(12);
    expect(projectProgress({ ...p, status: 'completed' }, own)).toBe(100);
  });
  it('sorts deadlines and leaves out finished work', () => {
    const list = deadlines(seed, REF, 30);
    expect(list.map((d) => d.days)).toEqual(list.map((d) => d.days).toSorted((a, b) => a - b));
    expect(list.every((d) => d.kind !== 'task' || seed.tasks.find((t) => t.id === d.id)!.status !== 'done')).toBe(true);
  });
});

describe('permissions', () => {
  const asManager = visibleTo(manager, seed);
  const asEmployee = visibleTo(employee, seed);
  it('limits what each role can read', () => {
    expect(visibleTo(admin, seed).transactions).toHaveLength(seed.transactions.length);
    expect(asManager.companies).toHaveLength(2);
    expect(asManager.transactions.every((t) => manager.company_ids.includes(t.company_id))).toBe(true);
    expect(asEmployee.transactions).toHaveLength(0);
    expect(asEmployee.projects.every((p) => p.member_ids.includes(employee.id))).toBe(true);
    expect(asEmployee.documents.some((d) => d.kind === 'contract')).toBe(false);
    expect(visibleTo({ ...admin, active: false }, seed).projects).toHaveLength(0);
  });
  const can = (me: Profile, op: Operation) => canApply(me, seed, op);
  it('limits what each role can change', () => {
    const [p1] = seed.projects;
    const foreign = seed.projects.find((p) => !manager.company_ids.includes(p.company_id))!;
    expect(can(manager, { type: 'update', table: 'projects', id: p1!.id, patch: { name: 'x' } })).toBe(true);
    expect(can(manager, { type: 'update', table: 'projects', id: foreign.id, patch: { name: 'x' } })).toBe(false);
    expect(can(employee, { type: 'update', table: 'projects', id: p1!.id, patch: { name: 'x' } })).toBe(false);
    expect(can(manager, { type: 'insert', table: 'companies', id: 'n', row: {} })).toBe(false);
    expect(can(employee, { type: 'update', table: 'profiles', id: employee.id, patch: { phone: '1' } })).toBe(true);
    expect(can(employee, { type: 'update', table: 'profiles', id: employee.id, patch: { role: 'admin' } })).toBe(false);
    const own = seed.tasks.find((t) => t.assignee_id === employee.id)!;
    expect(can(employee, { type: 'update', table: 'tasks', id: own.id, patch: { status: 'done', completed_at: 'x' } })).toBe(true);
    expect(can(employee, { type: 'update', table: 'tasks', id: own.id, patch: { title: 'x' } })).toBe(false);
    const request = seed.project_entries.find((e) => e.status === 'pending' && e.author_id === employee.id)!;
    expect(can(employee, { type: 'update', table: 'project_entries', id: request.id, patch: { status: 'approved' } })).toBe(false);
    expect(can(manager, { type: 'update', table: 'project_entries', id: request.id, patch: { status: 'approved' } })).toBe(true);
    expect(can(admin, { type: 'delete', table: 'activity', id: seed.activity[0]!.id })).toBe(false);
  });
});

describe('changes', () => {
  it('deletes a project with its tasks but keeps its money and files', () => {
    const id = seed.projects[0]!.id;
    const next = applyOperation(seed, { type: 'delete', table: 'projects', id });
    expect(next.tasks.some((t) => t.project_id === id)).toBe(false);
    expect(next.project_entries.some((t) => t.project_id === id)).toBe(false);
    expect(next.transactions).toHaveLength(seed.transactions.length);
    expect(next.transactions.some((t) => t.project_id === id)).toBe(false);
    expect(companyIsInUse(seed, seed.companies[0]!.id)).toBe(true);
  });
  it('applying the same insert twice does not duplicate it', () => {
    const op: Operation = { type: 'insert', table: 'companies', id: 'c', row: { id: 'c', name: 'New' } };
    expect(applyOperation(applyOperation(seed, op), op).companies).toHaveLength(seed.companies.length + 1);
  });
  it('sends only changed fields', () => {
    const p = seed.projects[0]!;
    expect(diff<'projects'>(p, { ...p, name: 'Other', member_ids: [...p.member_ids] })).toEqual({ name: 'Other' });
  });
  it('notifies the assignee and the approver, never the person acting', () => {
    let n = 0;
    const effects = (op: Operation, me: Profile) => deriveEffects(seed, applyOperation(seed, op), op, me, 'now', () => `id${n++}`);
    const row = { id: 't', project_id: seed.projects[0]!.id, title: 'T', assignee_id: employee.id, status: 'todo' };
    expect(effects({ type: 'insert', table: 'tasks', id: 't', row }, manager).filter((o) => o.table === 'notifications')).toMatchObject([{ row: { recipient_id: employee.id, type: 'task_assigned' } }]);
    const entry = { id: 'e', project_id: seed.projects[0]!.id, kind: 'approval', title: 'E', author_id: employee.id, status: 'pending' };
    expect(effects({ type: 'insert', table: 'project_entries', id: 'e', row: entry }, employee).filter((o) => o.table === 'notifications')).toMatchObject([{ row: { recipient_id: manager.id } }]);
  });
});

describe('export', () => {
  const sheet = { name: 'Test/1', headers: ['Name', 'Amount', 'Date'], rows: [['Łódź, "A" & <B>', -12.5, '2026-12-23'], ['=HYPERLINK("x")', 3, null]] };
  it('writes safe CSV for both languages', () => {
    const csv = toCSV(sheet);
    expect(csv.startsWith('\uFEFFName,Amount,Date\r\n')).toBe(true);
    expect(csv).toContain('"Łódź, ""A"" & <B>",-12.5,2026-12-23');
    expect(csv).toContain(`"'=HYPERLINK(""x"")",3,`);
    expect(toCSV(sheet, ';')).toContain(';-12,5;');
  });
  it('writes a workbook with typed cells', () => {
    const xml = strFromU8(unzipSync(toXLSX(sheet))['xl/worksheets/sheet1.xml']!);
    expect(xml).toContain('<c r="B2" s="2"><v>-12.5</v></c>');
    expect(xml).toContain('<c r="C2" s="3"><v>46379</v></c>');
    expect(xml).toContain('&lt;B&gt;');
    expect(xml).not.toContain('<f>');
  });
});

describe('translations', () => {
  it('has both languages with the same placeholders', () => {
    const slots = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
    for (const [key, [en, pl]] of Object.entries(messages)) {
      expect(en && pl, key).toBeTruthy();
      expect(slots(pl), key).toEqual(slots(en));
    }
  });
});
