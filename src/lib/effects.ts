import type {
  Activity, ActivityAction, Dataset, Notification, NotificationType, Operation, Profile, Project, ProjectEntry, Report, Task,
} from './types';

/**
 * Activity and notifications that follow from a change. Used in demo mode only:
 * in live mode the same rules run as database triggers (see *_functions.sql).
 */
export function deriveEffects(
  before: Dataset, after: Dataset, op: Operation, me: Profile, now: string, newId: () => string,
): Operation[] {
  const out: Operation[] = [];
  const prev = (before[op.table] as { id: string }[]).find((r) => r.id === op.id) as Record<string, unknown> | undefined;
  const row = ((after[op.table] as { id: string }[]).find((r) => r.id === op.id) ?? prev) as Record<string, unknown> | undefined;
  if (!row || ['sections', 'profiles', 'notifications', 'activity'].includes(op.table)) return out;

  const project = (id: unknown): Project | undefined =>
    after.projects.find((p) => p.id === id) ?? before.projects.find((p) => p.id === id);
  const companyName = (id: unknown) => after.companies.find((c) => c.id === id)?.name ?? '';
  const statusChanged = op.type === 'insert' || (op.type === 'update' && prev?.status !== row.status);

  let action: ActivityAction = op.type === 'insert' ? 'created' : op.type === 'delete' ? 'deleted' : 'updated';
  if (op.table === 'tasks' && op.type === 'update' && statusChanged && row.status === 'done') action = 'completed';
  if (op.table === 'project_entries' && op.type === 'update' && statusChanged) action = row.status as ActivityAction;
  if (op.table === 'reports' && op.type !== 'delete' && statusChanged && row.status !== 'draft') action = row.status as ActivityAction;

  const ownProject = op.table === 'projects' ? String(row.id) : ((row.project_id as string | null | undefined) ?? null);
  const companyId = op.table === 'companies' ? String(row.id) : String(row.company_id ?? project(ownProject)?.company_id ?? '');
  const gone = op.type === 'delete';
  const activity: Activity = {
    id: newId(), created_at: now, actor_id: me.id, entity: op.table, entity_id: op.id, action,
    label: String(row.name || row.title || row.description || row.counterparty || companyName(companyId)),
    company_id: gone && op.table === 'companies' ? null : companyId || null,
    project_id: gone && op.table === 'projects' ? null : ownProject,
  };
  out.push({ type: 'insert', table: 'activity', id: activity.id, row: { ...activity } });

  const notify = (recipient: string | null | undefined, type: NotificationType, label: string, entity: Notification['entity'], entityId: string) => {
    if (!recipient || recipient === me.id) return;
    const n: Notification = { id: newId(), created_at: now, recipient_id: recipient, type, label, entity, entity_id: entityId, read_at: null };
    out.push({ type: 'insert', table: 'notifications', id: n.id, row: { ...n } });
  };
  if (gone) return out;

  if (op.table === 'tasks') {
    const t = row as unknown as Task;
    if (t.assignee_id !== prev?.assignee_id) notify(t.assignee_id, 'task_assigned', t.title, 'projects', t.project_id);
  }
  if (op.table === 'project_entries') {
    const e = row as unknown as ProjectEntry;
    if (e.kind === 'approval' && op.type === 'insert') {
      const manager = project(e.project_id)?.manager_id;
      const targets = manager && manager !== e.author_id
        ? [manager] : after.profiles.filter((p) => p.role === 'admin' && p.active).map((p) => p.id);
      targets.forEach((id) => notify(id, 'approval_requested', e.title, 'projects', e.project_id));
    } else if (e.kind === 'approval' && statusChanged) {
      notify(e.author_id, e.status === 'approved' ? 'approval_approved' : 'approval_rejected', e.title, 'projects', e.project_id);
    }
  }
  if (op.table === 'reports' && statusChanged) {
    const r = row as unknown as Report;
    if (r.status === 'submitted') {
      after.profiles
        .filter((p) => p.active && (p.role === 'admin' || (p.role === 'manager' && p.company_ids.includes(r.company_id))))
        .forEach((p) => notify(p.id, 'report_submitted', companyName(r.company_id), 'reports', r.id));
    } else if (r.status === 'reviewed') {
      notify(r.author_id, 'report_reviewed', companyName(r.company_id), 'reports', r.id);
    }
  }
  return out;
}
