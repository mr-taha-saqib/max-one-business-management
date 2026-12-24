'use client';

import { ListChecks, Plus } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { TaskForm } from '@/components/forms';
import { overdueTasks, TaskTable } from '@/components/lists';
import { Button, Empty, PageHeader, Segmented } from '@/components/ui/basics';
import { ExportButtons, Filters, FilterSelect, NoMatches, SearchBox } from '@/components/ui/table';
import { useI18n } from '@/lib/i18n';
import { seesFinance } from '@/lib/permissions';
import { useData, useMe } from '@/lib/store';
import { PRIORITIES, TASK_STATUSES } from '@/lib/types';

const EMPTY = { q: '', status: 'open', priority: '', project: '', assignee: '' };

function Tasks({ late }: { late: boolean }) {
  const { t } = useI18n();
  const me = useMe();
  const data = useData();
  const manager = seesFinance(me);
  const [scope, setScope] = useState<'mine' | 'all' | 'late'>(late ? 'late' : manager ? 'all' : 'mine');
  const [filter, setFilter] = useState(EMPTY);
  const [creating, setCreating] = useState(false);
  const by = (k: keyof typeof EMPTY) => (v: string) => setFilter({ ...filter, [k]: v });
  const base = scope === 'mine' ? data.tasks.filter((x) => x.assignee_id === me?.id) : scope === 'late' ? overdueTasks(data.tasks) : data.tasks;
  const rows = base.filter((x) =>
    (!filter.q || x.title.toLowerCase().includes(filter.q.toLowerCase())) &&
    (!filter.status || (filter.status === 'open' ? x.status !== 'done' : x.status === filter.status)) &&
    (!filter.priority || x.priority === filter.priority) && (!filter.project || x.project_id === filter.project) && (!filter.assignee || x.assignee_id === filter.assignee));
  const project = (id: string) => data.projects.find((p) => p.id === id)?.name ?? '';
  const person = (id: string | null) => data.profiles.find((p) => p.id === id)?.full_name ?? '';
  return (
    <>
      <PageHeader title={t('nav.tasks')} lead={t('tasks_lead')}>
        <Segmented label={t('view')} value={scope} onChange={setScope} options={[{ value: 'all', label: t('all') }, { value: 'mine', label: t('mine') }, { value: 'late', label: t('overdue') }]} />
        {manager && <Button icon={Plus} variant="primary" onClick={() => setCreating(true)}>{t('new_task')}</Button>}
      </PageHeader>
      <Filters>
        <SearchBox value={filter.q} onChange={by('q')} placeholder={t('search_tasks')} />
        <FilterSelect label={t('status')} all={t('all_statuses')} value={filter.status} onChange={by('status')} options={[{ value: 'open', label: t('not_done') }, ...TASK_STATUSES.map((s) => ({ value: s, label: t(`task.${s}`) }))]} />
        <FilterSelect label={t('priority')} all={t('all_priorities')} value={filter.priority} onChange={by('priority')} options={PRIORITIES.map((s) => ({ value: s, label: t(`priority.${s}`) }))} />
        <FilterSelect label={t('project')} all={t('all_projects')} value={filter.project} onChange={by('project')} options={data.projects.map((p) => ({ value: p.id, label: p.name }))} />
        {scope !== 'mine' && <FilterSelect label={t('assignee')} all={t('everyone')} value={filter.assignee} onChange={by('assignee')} options={data.profiles.map((p) => ({ value: p.id, label: p.full_name }))} />}
        <div className="ml-auto"><ExportButtons name="tasks" headers={[t('task_title'), t('project'), t('status'), t('priority'), t('assignee'), t('deadline')]} rows={() => rows.map((x) => [x.title, project(x.project_id), t(`task.${x.status}`), t(`priority.${x.priority}`), person(x.assignee_id), x.due_date])} /></div>
      </Filters>
      <div className="panel"><TaskTable showProject tasks={rows} empty={base.length ? <NoMatches onReset={() => setFilter({ ...EMPTY, status: '' })} /> : <Empty icon={ListChecks} title={t('no_tasks')} text={t(scope === 'all' ? 'no_tasks_text' : 'no_open_tasks_text')} />} /></div>
      {creating && <TaskForm onClose={() => setCreating(false)} />}
    </>
  );
}

export default function TasksPage() {
  const late = useSearchParams().get('view') === 'late';
  return <Tasks key={String(late)} late={late} />;
}
