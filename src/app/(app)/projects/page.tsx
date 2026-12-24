'use client';

import { FolderPlus, LayoutGrid, Plus, Rows3 } from 'lucide-react';
import { useState } from 'react';
import { ProjectForm } from '@/components/forms';
import { DueDate, People, PriorityLabel, priorityRank, StatusBadge, useSectionName } from '@/components/labels';
import { AppLink, Button, cx, Empty, PageHeader, Progress, Segmented, useGo } from '@/components/ui/basics';
import { run } from '@/components/ui/feedback';
import { DataTable, ExportButtons, Filters, FilterSelect, NoMatches, SearchBox, type Column } from '@/components/ui/table';
import { useI18n } from '@/lib/i18n';
import { projectProgress } from '@/lib/metrics';
import { managesProject, seesFinance } from '@/lib/permissions';
import { update, useData, useMe } from '@/lib/store';
import { PRIORITIES, PROJECT_STATUSES, type Project, type ProjectStatus } from '@/lib/types';

function Board({ projects }: { projects: Project[] }) {
  const { t } = useI18n();
  const me = useMe();
  const data = useData();
  const [over, setOver] = useState<ProjectStatus | null>(null);
  const move = (id: string, status: ProjectStatus) => run(() => update('projects', id, { status }), 'saved');
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {PROJECT_STATUSES.map((status) => {
        const list = projects.filter((p) => p.status === status);
        return (
          <section key={status} aria-label={t(`status.${status}`)}
            onDragOver={(e) => { e.preventDefault(); setOver(status); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }}
            onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/plain'); const p = projects.find((x) => x.id === id); if (p && p.status !== status) void move(id, status); }}
            className={cx('rounded-2xl border p-3 transition-colors', over === status ? 'border-brand bg-brand-soft' : 'border-line')}>
            <header className="mb-3 flex items-center justify-between px-1"><StatusBadge status={status} /><span className="text-sm text-muted">{list.length}</span></header>
            <ul className="space-y-3">
              {list.map((p) => {
                const can = managesProject(me, p);
                return (
                  <li key={p.id} draggable={can} onDragStart={(e) => e.dataTransfer.setData('text/plain', p.id)} className={cx('rounded-xl border border-line bg-surface p-3.5', can && 'cursor-grab active:cursor-grabbing')}>
                    <AppLink href={`/project?id=${p.id}`} draggable={false} className="font-medium hover:text-brand hover:underline">{p.name}</AppLink>
                    <p className="mb-3 text-sm text-muted">{data.companies.find((c) => c.id === p.company_id)?.name}</p>
                    <Progress value={projectProgress(p, data.tasks)} label={t('progress')} />
                    <div className="mt-3 flex items-center justify-between gap-2 text-sm"><DueDate date={p.due_date} done={p.status === 'completed'} /><PriorityLabel priority={p.priority} /></div>
                    {can && <select aria-label={t('status_of', { title: p.name })} value={p.status} onChange={(e) => void move(p.id, e.target.value as ProjectStatus)} className="control mt-3 h-8 px-2 text-sm">{PROJECT_STATUSES.map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}</select>}
                  </li>
                );
              })}
              {!list.length && <li className="rounded-xl border border-dashed border-line-strong px-3 py-6 text-center text-sm text-muted">{t('no_projects_here')}</li>}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

const EMPTY = { q: '', status: '', priority: '', company: '', section: '' };

export default function ProjectsPage() {
  const { t } = useI18n();
  const me = useMe();
  const data = useData();
  const go = useGo();
  const name = useSectionName();
  const [view, setView] = useState<'table' | 'board'>('table');
  const [filter, setFilter] = useState(EMPTY);
  const [creating, setCreating] = useState(false);
  const by = (key: keyof typeof EMPTY) => (v: string) => setFilter({ ...filter, [key]: v });

  const company = (p: Project) => data.companies.find((c) => c.id === p.company_id)?.name ?? '';
  const section = (p: Project) => name(data.sections.find((s) => s.id === p.section_id));
  const person = (id: string | null) => data.profiles.find((x) => x.id === id)?.full_name ?? '';
  const rows = data.projects.filter((p) =>
    (!filter.q || `${p.name} ${p.description}`.toLowerCase().includes(filter.q.toLowerCase())) && (!filter.status || p.status === filter.status) &&
    (!filter.priority || p.priority === filter.priority) && (!filter.company || p.company_id === filter.company) && (!filter.section || p.section_id === filter.section));

  const columns: Column<Project>[] = [
    { key: 'name', label: t('project'), sort: (p) => p.name, cell: (p) => <><AppLink href={`/project?id=${p.id}`} className="font-medium hover:text-brand hover:underline">{p.name}</AppLink><span className="block text-sm text-muted">{company(p)}, {section(p)}</span><span className="mt-1.5 block sm:hidden"><StatusBadge status={p.status} /></span></> },
    { key: 'status', label: t('status'), sort: (p) => PROJECT_STATUSES.indexOf(p.status), cell: (p) => <StatusBadge status={p.status} />, from: 'sm' },
    { key: 'priority', label: t('priority'), sort: (p) => priorityRank(p.priority), cell: (p) => <PriorityLabel priority={p.priority} />, from: 'lg' },
    { key: 'progress', label: t('progress'), sort: (p) => projectProgress(p, data.tasks), cell: (p) => <Progress value={projectProgress(p, data.tasks)} label={t('progress')} className="w-36" />, from: 'md' },
    { key: 'team', label: t('team'), cell: (p) => <People list={data.profiles.filter((x) => x.id === p.manager_id || p.member_ids.includes(x.id))} />, from: 'xl' },
    { key: 'due', label: t('deadline'), sort: (p) => `${p.status === 'completed' ? 1 : 0}${p.due_date}`, cell: (p) => <DueDate date={p.due_date} done={p.status === 'completed'} />, from: 'sm' },
  ];
  return (
    <>
      <PageHeader title={t('nav.projects')} lead={t('projects_lead')}>
        <Segmented label={t('view')} value={view} onChange={setView} options={[{ value: 'table', label: t('list'), icon: Rows3 }, { value: 'board', label: t('board'), icon: LayoutGrid }]} />
        {seesFinance(me) && <Button icon={Plus} variant="primary" onClick={() => setCreating(true)}>{t('new_project')}</Button>}
      </PageHeader>
      <Filters>
        <SearchBox value={filter.q} onChange={by('q')} placeholder={t('search_projects')} />
        <FilterSelect label={t('status')} all={t('all_statuses')} value={filter.status} onChange={by('status')} options={PROJECT_STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))} />
        <FilterSelect label={t('priority')} all={t('all_priorities')} value={filter.priority} onChange={by('priority')} options={PRIORITIES.map((s) => ({ value: s, label: t(`priority.${s}`) }))} />
        <FilterSelect label={t('company')} all={t('all_companies')} value={filter.company} onChange={by('company')} options={data.companies.map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect label={t('section')} all={t('all_sections')} value={filter.section} onChange={by('section')} options={data.sections.map((s) => ({ value: s.id, label: name(s) }))} />
        <div className="ml-auto"><ExportButtons name="projects" headers={[t('project'), t('company'), t('section'), t('status'), t('priority'), t('progress_percent'), t('manager'), t('start_date'), t('deadline'), t('budget')]}
          rows={() => rows.map((p) => [p.name, company(p), section(p), t(`status.${p.status}`), t(`priority.${p.priority}`), projectProgress(p, data.tasks), person(p.manager_id), p.start_date, p.due_date, p.budget])} /></div>
      </Filters>
      {view === 'board' ? <Board projects={rows} /> : (
        <div className="panel">
          <DataTable label={t('nav.projects')} rows={rows} columns={columns} initialSort={{ key: 'due' }} onRow={(p) => go(`/project?id=${p.id}`)}
            empty={data.projects.length ? <NoMatches onReset={() => setFilter(EMPTY)} /> : <Empty icon={FolderPlus} title={t('no_projects')} text={t('no_projects_text')} />} />
        </div>
      )}
      {creating && <ProjectForm onClose={() => setCreating(false)} onCreated={(id) => go(`/project?id=${id}`)} />}
    </>
  );
}
