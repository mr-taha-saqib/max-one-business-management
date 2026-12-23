import type { Dataset, DocumentRow, Operation, Profile, Project, ProjectEntry, Report, Row, TableName, Task } from './types';

/**
 * Mirrors the Row Level Security policies in supabase/migrations/*_policies.sql.
 * In live mode the database has the final say; these checks keep the interface honest
 * and enforce the same rules in demo mode.
 */

type Me = Profile | null;

export const isAdmin = (me: Me) => !!me?.active && me.role === 'admin';
export const isManager = (me: Me) => !!me?.active && me.role === 'manager';
export const seesFinance = (me: Me) => isAdmin(me) || isManager(me);

export const inCompany = (me: Me, companyId: string) =>
  isAdmin(me) || (!!me?.active && me.company_ids.includes(companyId));

export const managesCompany = (me: Me, companyId: string) =>
  isAdmin(me) || (isManager(me) && !!me?.company_ids.includes(companyId));

export const seesProject = (me: Me, p: Project | undefined) =>
  !!me && !!p && (managesCompany(me, p.company_id) || (me.active && (p.manager_id === me.id || p.member_ids.includes(me.id))));

export const managesProject = (me: Me, p: Project | undefined) => !!p && managesCompany(me, p.company_id);

export const canUpdateTaskStatus = (me: Me, t: Task, p: Project | undefined) =>
  managesProject(me, p) || (!!me && t.assignee_id === me.id && seesProject(me, p));

export const canDecide = (me: Me, e: ProjectEntry, p: Project | undefined) =>
  e.kind === 'approval' && e.status === 'pending' && managesProject(me, p) && (isAdmin(me) || e.author_id !== me?.id);

export const canRemoveEntry = (me: Me, e: ProjectEntry, p: Project | undefined) =>
  isAdmin(me) || ((e.status === null || e.status === 'pending') && (managesProject(me, p) || (e.author_id === me?.id && seesProject(me, p))));

export const canEditReport = (me: Me, r: Report) => !!me?.active && r.author_id === me.id && r.status !== 'reviewed';
export const canReviewReport = (me: Me, r: Report) =>
  r.status === 'submitted' && managesCompany(me, r.company_id) && (isAdmin(me) || r.author_id !== me?.id);
export const canRemoveReport = (me: Me, r: Report) => isAdmin(me) || canEditReport(me, r);

const seesDocument = (me: Me, d: DocumentRow, p: Project | undefined) =>
  managesCompany(me, d.company_id) || (!!p && d.kind !== 'contract' && seesProject(me, p));

/** The part of the data a person may read. */
export function visibleTo(me: Me, data: Dataset): Dataset {
  if (!me?.active) {
    return Object.fromEntries(Object.keys(data).map((k) => [k, []])) as unknown as Dataset;
  }
  const projects = data.projects.filter((p) => seesProject(me, p));
  const byId = new Map(projects.map((p) => [p.id, p]));
  return {
    sections: data.sections,
    companies: data.companies.filter((c) => inCompany(me, c.id)),
    profiles: data.profiles.filter(
      (p) => p.id === me.id || isAdmin(me) || p.role === 'admin' || p.company_ids.some((c) => me.company_ids.includes(c)),
    ),
    projects,
    tasks: data.tasks.filter((t) => byId.has(t.project_id)),
    project_entries: data.project_entries.filter((e) => byId.has(e.project_id)),
    transactions: data.transactions.filter((t) => managesCompany(me, t.company_id)),
    reports: data.reports.filter((r) => r.author_id === me.id || (r.status !== 'draft' && managesCompany(me, r.company_id))),
    documents: data.documents.filter((d) => seesDocument(me, d, d.project_id ? byId.get(d.project_id) : undefined)),
    notifications: data.notifications.filter((n) => n.recipient_id === me.id),
    activity: data.activity.filter(
      (a) =>
        isAdmin(me) ||
        (a.company_id !== null && managesCompany(me, a.company_id) && a.entity !== 'companies') ||
        (a.project_id !== null && byId.has(a.project_id) && ['projects', 'tasks', 'project_entries'].includes(a.entity)),
    ),
  };
}

const onlyKeys = (patch: object, allowed: string[]) => Object.keys(patch).every((k) => allowed.includes(k));

/** Is this change allowed for this person? */
export function canApply(me: Me, data: Dataset, op: Operation): boolean {
  if (!me?.active) return false;
  const find = <T extends TableName>(table: T, id: unknown) =>
    (data[table] as Row<T>[]).find((r) => r.id === id);
  const project = (id: unknown) => find('projects', id);
  const after = (op.type === 'insert' ? op.row : op.type === 'update' ? op.patch : {}) as Record<string, unknown>;

  switch (op.table) {
    case 'sections':
      return op.type === 'update' && isAdmin(me);
    case 'companies':
      return isAdmin(me);
    case 'profiles':
      if (op.type === 'delete') return false;
      if (isAdmin(me)) return true;
      return op.type === 'update' && op.id === me.id && onlyKeys(op.patch, ['full_name', 'phone', 'updated_at']);
    case 'projects':
      return op.type === 'insert' ? managesCompany(me, String(after.company_id)) : managesProject(me, project(op.id));
    case 'tasks': {
      if (op.type === 'insert') return managesProject(me, project(after.project_id));
      const task = find('tasks', op.id);
      if (!task) return false;
      if (managesProject(me, project(task.project_id))) return true;
      return op.type === 'update' && canUpdateTaskStatus(me, task, project(task.project_id)) &&
        onlyKeys(op.patch, ['status', 'completed_at', 'updated_at']);
    }
    case 'project_entries': {
      if (op.type === 'insert') {
        const p = project(after.project_id);
        return after.author_id === me.id && seesProject(me, p) && (after.kind !== 'decision' || managesProject(me, p));
      }
      const entry = find('project_entries', op.id);
      if (!entry) return false;
      const p = project(entry.project_id);
      if (op.type === 'delete') return canRemoveEntry(me, entry, p);
      if ('status' in op.patch) return canDecide(me, entry, p);
      return entry.author_id === me.id && seesProject(me, p) && entry.status !== 'approved' && entry.status !== 'rejected';
    }
    case 'transactions':
    case 'documents': {
      const row = op.type === 'insert' ? null : find(op.table, op.id);
      const target = String(after.company_id ?? row?.company_id);
      return managesCompany(me, target) && (!row || managesCompany(me, row.company_id));
    }
    case 'reports': {
      if (op.type === 'insert') return after.author_id === me.id && inCompany(me, String(after.company_id)) && after.status !== 'reviewed';
      const report = find('reports', op.id);
      if (!report) return false;
      if (op.type === 'delete') return canRemoveReport(me, report);
      if (op.patch.status === 'reviewed') return canReviewReport(me, report);
      return canEditReport(me, report);
    }
    case 'notifications':
      return op.type !== 'insert' && find('notifications', op.id)?.recipient_id === me.id;
    case 'activity':
      return false;
  }
}
