'use client';

import { FolderPlus, ListChecks, Pencil, Plus, SearchX } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { CashFlowChart } from '@/components/charts';
import { ProjectForm, SectionForm } from '@/components/forms';
import { Person, SECTION_ICONS, useSectionName } from '@/components/labels';
import { DeadlineList, ProjectRows, TaskTable } from '@/components/lists';
import { StatStrip } from '@/components/stats';
import { AppLink, Button, Empty, PageHeader, Panel, Progress } from '@/components/ui/basics';
import { today } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import { deadlines, monthly, sectionStats } from '@/lib/metrics';
import { isAdmin, seesFinance } from '@/lib/permissions';
import { useData, useMe } from '@/lib/store';

export default function SectionPage() {
  const { t, f, lang } = useI18n();
  const me = useMe();
  const data = useData();
  const name = useSectionName();
  const slug = useSearchParams().get('s');
  const [form, setForm] = useState<'project' | 'section' | null>(null);
  const section = data.sections.find((s) => s.slug === slug);
  if (!section) return <div className="panel"><Empty icon={SearchX} title={t('not_found')} text={t('not_found_text')} action={<AppLink href="/" className="font-medium text-brand hover:underline">{t('nav.dashboard')}</AppLink>} /></div>;

  const ref = today();
  const x = sectionStats(data, section.id, ref, 365);
  const Icon = SECTION_ICONS[section.slug]!;
  const finance = seesFinance(me);
  const due = deadlines({ ...data, projects: x.projects, tasks: x.tasks, documents: [] }, ref, 45).slice(0, 8);
  const order = { active: 0, planned: 1, on_hold: 2, completed: 3 };
  return (
    <>
      <PageHeader title={<span className="flex items-center gap-4"><span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-nav text-white"><Icon size={24} aria-hidden /></span>{name(section)}</span>} lead={lang === 'pl' ? section.description_pl : section.description_en}>
        {isAdmin(me) && <Button icon={Pencil} onClick={() => setForm('section')}>{t('edit_section')}</Button>}
        {finance && <Button icon={Plus} variant="primary" onClick={() => setForm('project')}>{t('new_project')}</Button>}
      </PageHeader>
      <div className="space-y-5">
        <StatStrip items={[
          ...(finance ? [{ label: t('revenue_12'), value: f.compactMoney(x.income) }, { label: t('net_12'), value: f.compactMoney(x.net), alert: x.net < 0 }] : []),
          { label: t('active_projects'), value: String(x.active), note: t('of_total', { count: x.projects.length }) },
          { label: t('open_tasks'), value: String(x.openTasks), note: t('late_tasks', { count: x.overdue }) },
        ]} />
        <div className="panel flex flex-wrap items-center gap-x-10 gap-y-3 px-5 py-4">
          <span className="flex items-center gap-3 text-sm"><span className="text-muted">{t('section_lead')}</span><Person id={section.lead_id} small /></span>
          <span className="flex min-w-60 flex-1 items-center gap-3 text-sm"><span className="text-muted">{t('average_progress')}</span><Progress value={x.progress} label={t('average_progress')} className="flex-1" /></span>
        </div>
        <div className="grid items-start gap-5 xl:grid-cols-[1.6fr_1fr]">
          <div className="min-w-0 space-y-5">
            <Panel flush title={t('nav.projects')}>{x.projects.length ? <ProjectRows projects={[...x.projects].sort((a, b) => order[a.status] - order[b.status])} /> : <Empty icon={FolderPlus} title={t('no_projects')} text={t('no_projects_text')} />}</Panel>
            {finance && x.transactions.length > 0 && <Panel title={t('cash_flow_12')}><CashFlowChart data={monthly(x.transactions, 12, ref)} height={220} /></Panel>}
          </div>
          <Panel flush title={t('upcoming_deadlines')}><DeadlineList items={due} /></Panel>
        </div>
        <Panel flush title={t('open_tasks')}><TaskTable showProject tasks={x.tasks.filter((k) => k.status !== 'done')} empty={<Empty icon={ListChecks} title={t('no_tasks')} text={t('no_open_tasks_text')} />} /></Panel>
      </div>
      {form === 'project' && <ProjectForm sectionId={section.id} onClose={() => setForm(null)} />}
      {form === 'section' && <SectionForm section={section} onClose={() => setForm(null)} />}
    </>
  );
}
