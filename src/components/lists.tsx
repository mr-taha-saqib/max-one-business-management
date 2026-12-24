'use client';

import { CalendarCheck, Check, FileClock, Flag, History, ListChecks, Pencil, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { today } from '@/lib/dates';
import { useI18n, type MessageKey } from '@/lib/i18n';
import { projectProgress, type Deadline } from '@/lib/metrics';
import { canDecide, canUpdateTaskStatus, managesProject } from '@/lib/permissions';
import { remove, update, useData, useMe } from '@/lib/store';
import { TASK_STATUSES, type Activity, type Project, type ProjectEntry, type Task, type TaskStatus } from '@/lib/types';
import { DueDate, PriorityLabel, priorityRank, StatusBadge, TaskBadge } from './labels';
import { TaskForm } from './forms';
import { AppLink, Avatar, Button, cx, Empty, IconButton, Progress } from './ui/basics';
import { confirm, run, toast } from './ui/feedback';
import { DataTable, type Column } from './ui/table';

export const setTaskStatus = (task: Task, status: TaskStatus) =>
  run(async () => {
    await update('tasks', task.id, { status, completed_at: status === 'done' ? new Date().toISOString() : null });
    if (status === 'done') toast('task_completed', 'good', () => void run(() => update('tasks', task.id, { status: task.status, completed_at: null })));
  });

export function TaskTable({ tasks, showProject, empty }: { tasks: Task[]; showProject?: boolean; empty: React.ReactNode }) {
  const { t } = useI18n();
  const me = useMe();
  const data = useData();
  const [editing, setEditing] = useState<Task | null>(null);
  const project = (x: Task) => data.projects.find((p) => p.id === x.project_id);
  const person = (id: string | null) => data.profiles.find((p) => p.id === id)?.full_name;
  const order: Record<TaskStatus, number> = { in_progress: 0, todo: 1, done: 2 };

  const columns: Column<Task>[] = [
    {
      key: 'title', label: t('task_title'), sort: (x) => x.title,
      cell: (x) => {
        const allowed = canUpdateTaskStatus(me, x, project(x));
        const done = x.status === 'done';
        return (
          <div className="flex items-start gap-3">
            <button type="button" role="checkbox" aria-checked={done} aria-label={t('mark_done', { title: x.title })} disabled={!allowed} onClick={() => void setTaskStatus(x, done ? 'todo' : 'done')}
              className={cx('mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border transition disabled:opacity-40', done ? 'border-brand bg-brand text-brand-ink' : 'border-line-strong hover:border-brand')}>
              {done && <Check size={14} strokeWidth={3} aria-hidden />}
            </button>
            <div className="min-w-32">
              <span className={cx(done && 'text-muted line-through')}>{x.title}</span>
              {showProject && <AppLink href={`/project?id=${x.project_id}`} className="block text-sm text-muted hover:text-brand hover:underline">{project(x)?.name}</AppLink>}
              <span className="mt-0.5 block text-sm md:hidden"><DueDate date={x.due_date} done={done} /></span>
            </div>
          </div>
        );
      },
    },
    {
      key: 'status', label: t('status'), sort: (x) => order[x.status], from: 'sm',
      cell: (x) => canUpdateTaskStatus(me, x, project(x))
        ? <select aria-label={t('status_of', { title: x.title })} value={x.status} onChange={(e) => void setTaskStatus(x, e.target.value as TaskStatus)} className="control h-8 w-34 px-2 text-sm">{TASK_STATUSES.map((s) => <option key={s} value={s}>{t(`task.${s}`)}</option>)}</select>
        : <TaskBadge status={x.status} />,
    },
    { key: 'priority', label: t('priority'), sort: (x) => priorityRank(x.priority), cell: (x) => <PriorityLabel priority={x.priority} />, from: 'lg' },
    { key: 'assignee', label: t('assignee'), sort: (x) => person(x.assignee_id) ?? '', from: 'lg', cell: (x) => (person(x.assignee_id) ? <span className="inline-flex items-center gap-2 whitespace-nowrap"><Avatar name={person(x.assignee_id)!} size={26} />{showProject ? person(x.assignee_id) : <span className="sr-only">{person(x.assignee_id)}</span>}</span> : <span className="text-muted">{t('nobody')}</span>) },
    { key: 'due', label: t('deadline'), sort: (x) => `${x.status === 'done' ? 1 : 0}${x.due_date ?? '9999'}`, cell: (x) => <DueDate date={x.due_date} done={x.status === 'done'} />, from: 'md' },
    {
      key: 'actions', label: '', right: true,
      cell: (x) => managesProject(me, project(x)) && (
        <span className="inline-flex">
          <IconButton icon={Pencil} label={t('edit_named', { name: x.title })} onClick={() => setEditing(x)} />
          <IconButton icon={Trash2} label={t('delete_named', { name: x.title })} onClick={async () => { if (await confirm({ title: t('delete_task'), text: t('delete_text', { name: x.title }), action: t('delete') })) void run(() => remove('tasks', x.id), 'deleted'); }} />
        </span>
      ),
    },
  ];
  return <><DataTable label={t('nav.tasks')} rows={tasks} columns={columns} initialSort={{ key: 'due' }} empty={empty} />{editing && <TaskForm task={editing} onClose={() => setEditing(null)} />}</>;
}

export function ProjectRows({ projects }: { projects: Project[] }) {
  const { t } = useI18n();
  const tasks = useData().tasks;
  return (
    <ul className="@container">
      {projects.map((p) => (
        <li key={p.id} className="border-b border-line last:border-0">
          <AppLink href={`/project?id=${p.id}`} className="grid gap-x-6 gap-y-2 px-5 py-3.5 transition-colors hover:bg-raised @lg:grid-cols-[1fr_auto_11rem] @lg:items-center">
            <span className="min-w-0"><span className="block truncate font-medium">{p.name}</span><span className="text-sm text-muted">{t('deadline')} <DueDate date={p.due_date} done={p.status === 'completed'} /></span></span>
            <span><StatusBadge status={p.status} /></span>
            <Progress value={projectProgress(p, tasks)} label={t('progress')} />
          </AppLink>
        </li>
      ))}
    </ul>
  );
}

export function DeadlineList({ items }: { items: Deadline[] }) {
  const { t, f } = useI18n();
  const icons = { task: ListChecks, project: Flag, document: FileClock } as const;
  if (!items.length) return <Empty icon={CalendarCheck} title={t('no_deadlines')} text={t('no_deadlines_text')} />;
  return (
    <ul>
      {items.map((d) => {
        const Icon = icons[d.kind];
        return (
          <li key={`${d.kind}${d.id}`} className="border-b border-line last:border-0">
            <AppLink href={d.kind === 'document' ? `/documents?q=${encodeURIComponent(d.title)}` : `/project?id=${d.projectId}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-raised">
              <Icon size={18} className="shrink-0 text-muted" aria-hidden />
              <span className="min-w-0 flex-1"><span className="block truncate">{d.title}</span><span className="block truncate text-sm text-muted">{d.kind === 'task' ? d.context : t(d.kind === 'project' ? 'project_deadline' : 'document_expires')}</span></span>
              <span className={cx('shrink-0 text-right text-sm', d.days < 0 ? 'font-medium text-bad' : d.days <= 3 ? 'font-medium text-warn' : 'text-muted')}>{f.inDays(d.days)}</span>
            </AppLink>
          </li>
        );
      })}
    </ul>
  );
}

export function ActivityList({ items }: { items: Activity[] }) {
  const { t, f } = useI18n();
  const data = useData();
  if (!items.length) return <Empty icon={History} title={t('no_activity')} text={t('no_activity_text')} />;
  return (
    <ul>
      {items.map((a) => {
        const who = data.profiles.find((p) => p.id === a.actor_id)?.full_name ?? t('someone');
        const href = a.project_id ? `/project?id=${a.project_id}` : a.entity === 'reports' && a.action !== 'deleted' ? `/reports?id=${a.entity_id}` : a.company_id ? `/company?id=${a.company_id}` : null;
        const label = href ? <AppLink href={href} className="hover:text-brand hover:underline">{a.label}</AppLink> : a.label;
        return (
          <li key={a.id} className="flex gap-3 border-b border-line px-5 py-3 last:border-0">
            <Avatar name={who} size={30} />
            <div className="min-w-0"><p className="text-sm text-muted">{who}, {f.dateTime(a.created_at)}</p><p className="wrap-break-word"><span className="font-medium">{t(`activity.${a.entity}.${a.action}` as MessageKey)}</span>: {label}</p></div>
          </li>
        );
      })}
    </ul>
  );
}

export function DecisionButtons({ entry }: { entry: ProjectEntry }) {
  const { t } = useI18n();
  const me = useMe();
  const project = useData().projects.find((p) => p.id === entry.project_id);
  if (!canDecide(me, entry, project)) return null;
  const decide = (status: 'approved' | 'rejected') => run(() => update('project_entries', entry.id, { status, decided_by: me!.id, decided_at: new Date().toISOString() }), status === 'approved' ? 'request_approved' : 'request_rejected');
  return (
    <span className="flex shrink-0 gap-2">
      <Button small icon={X} onClick={() => void decide('rejected')}>{t('reject')}</Button>
      <Button small icon={Check} variant="primary" onClick={() => void decide('approved')}>{t('approve')}</Button>
    </span>
  );
}

export const pendingApprovals = (entries: ProjectEntry[]) =>
  entries.filter((e) => e.kind === 'approval' && e.status === 'pending').sort((a, b) => a.created_at.localeCompare(b.created_at));

export const overdueTasks = (tasks: Task[]) => tasks.filter((x) => x.status !== 'done' && !!x.due_date && x.due_date < today());
