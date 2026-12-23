import { addDays, daysBetween, lastMonths } from './dates';
import type { Dataset, Project, Report, Task, Transaction } from './types';

export interface Totals { income: number; expense: number; net: number }

export function totals(list: Transaction[]): Totals {
  let income = 0;
  let expense = 0;
  for (const t of list) {
    if (t.kind === 'income') income += t.amount;
    else expense += t.amount;
  }
  return { income, expense, net: income - expense };
}

export const inRange = (list: Transaction[], from: string, to: string) =>
  list.filter((t) => t.occurred_on >= from && t.occurred_on <= to);

/** Totals for the last `days` days and for the same number of days before that. */
export function comparePeriods(list: Transaction[], days: number, ref: string) {
  const from = addDays(ref, -(days - 1));
  return {
    current: totals(inRange(list, from, ref)),
    previous: totals(inRange(list, addDays(from, -days), addDays(from, -1))),
  };
}

/** Relative change, or null when there is nothing to compare with. */
export const change = (now: number, before: number) => (before === 0 ? null : (now - before) / Math.abs(before));

export function monthly(list: Transaction[], count: number, ref: string) {
  const map = new Map(lastMonths(count, ref).map((m) => [m, { month: m, income: 0, expense: 0 }]));
  for (const t of list) {
    const row = map.get(t.occurred_on.slice(0, 7));
    if (row) row[t.kind] += t.amount;
  }
  return [...map.values()];
}

/** Biggest categories first; everything past `max` is folded into "other". */
export function byCategory(list: Transaction[], kind: Transaction['kind'], max = 6) {
  const map = new Map<string, number>();
  for (const t of list) if (t.kind === kind) map.set(t.category, (map.get(t.category) ?? 0) + t.amount);
  const sorted = [...map].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
  if (sorted.length <= max) return sorted;
  const rest = sorted.slice(max - 1).reduce((s, r) => s + r.amount, 0);
  return [...sorted.slice(0, max - 1), { category: 'rest', amount: rest }];
}

/** Automatic progress is the share of finished tasks. Without tasks the stored value is used. */
export function projectProgress(p: Project, tasks: Task[]): number {
  if (p.status === 'completed') return 100;
  if (!p.auto_progress) return p.progress;
  const own = tasks.filter((t) => t.project_id === p.id);
  if (!own.length) return p.progress;
  return Math.round((own.filter((t) => t.status === 'done').length / own.length) * 100);
}

export const isOverdue = (due: string | null, done: boolean, ref: string) => !done && !!due && due < ref;

export function sectionStats(data: Dataset, sectionId: string, ref: string, days: number) {
  const projects = data.projects.filter((p) => p.section_id === sectionId);
  const ids = new Set(projects.map((p) => p.id));
  const running = projects.filter((p) => p.status !== 'planned');
  const tasks = data.tasks.filter((t) => ids.has(t.project_id));
  const tx = data.transactions.filter((t) => t.project_id && ids.has(t.project_id));
  const open = tasks.filter((t) => t.status !== 'done');
  return {
    projects, tasks, transactions: tx,
    active: projects.filter((p) => p.status === 'active').length,
    openTasks: open.length,
    overdue: open.filter((t) => isOverdue(t.due_date, false, ref)).length,
    progress: running.length
      ? Math.round(running.reduce((s, p) => s + projectProgress(p, data.tasks), 0) / running.length) : 0,
    ...totals(inRange(tx, addDays(ref, -(days - 1)), ref)),
  };
}

export interface Deadline { id: string; kind: 'task' | 'project' | 'document'; title: string; context: string; due: string; days: number; projectId: string | null; assignee: string | null }

export function deadlines(data: Dataset, ref: string, horizon: number, onlyFor?: string): Deadline[] {
  const names = new Map(data.projects.map((p) => [p.id, p.name]));
  const list: Deadline[] = [];
  for (const t of data.tasks) {
    if (t.status === 'done' || !t.due_date || (onlyFor && t.assignee_id !== onlyFor)) continue;
    list.push({ id: t.id, kind: 'task', title: t.title, context: names.get(t.project_id) ?? '', due: t.due_date, days: daysBetween(ref, t.due_date), projectId: t.project_id, assignee: t.assignee_id });
  }
  if (!onlyFor) {
    for (const p of data.projects) {
      if (p.status === 'completed') continue;
      list.push({ id: p.id, kind: 'project', title: p.name, context: '', due: p.due_date, days: daysBetween(ref, p.due_date), projectId: p.id, assignee: p.manager_id });
    }
    for (const d of data.documents) {
      if (!d.expires_on) continue;
      list.push({ id: d.id, kind: 'document', title: d.name, context: '', due: d.expires_on, days: daysBetween(ref, d.expires_on), projectId: null, assignee: null });
    }
  }
  return list.filter((d) => d.days <= horizon).sort((a, b) => a.days - b.days);
}

/** Plain facts for the period of a report, taken from the records. */
export function reportFacts(data: Dataset, r: Pick<Report, 'company_id' | 'period_start' | 'period_end'>) {
  const ids = new Set(data.projects.filter((p) => p.company_id === r.company_id).map((p) => p.id));
  const done = data.tasks.filter((t) => {
    if (!ids.has(t.project_id) || !t.completed_at) return false;
    const d = t.completed_at.slice(0, 10);
    return d >= r.period_start && d <= r.period_end;
  });
  return { done, ...totals(inRange(data.transactions.filter((t) => t.company_id === r.company_id), r.period_start, r.period_end)) };
}
