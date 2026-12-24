'use client';

import { CircleCheck, FileClock, ListChecks, NotebookPen, Stamp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Attention, type AttentionItem } from '@/components/attention';
import { CashFlowChart, CategoryBars } from '@/components/charts';
import { ActivityList, DeadlineList, DecisionButtons, overdueTasks, pendingApprovals, ProjectRows } from '@/components/lists';
import { GroupResult, MyWork } from '@/components/section-board';
import { AppLink, Empty, PageHeader, Panel, Segmented } from '@/components/ui/basics';
import { FilterSelect } from '@/components/ui/table';
import { addDays, today } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import { byCategory, comparePeriods, deadlines, inRange, monthly } from '@/lib/metrics';
import { canReviewReport, seesFinance } from '@/lib/permissions';
import { useData, useMe } from '@/lib/store';
import type { Dataset } from '@/lib/types';

type Days = '30' | '90' | '365';

function forCompany(data: Dataset, id: string): Dataset {
  if (!id) return data;
  const projects = data.projects.filter((p) => p.company_id === id);
  const ids = new Set(projects.map((p) => p.id));
  return {
    ...data, projects,
    tasks: data.tasks.filter((t) => ids.has(t.project_id)),
    project_entries: data.project_entries.filter((e) => ids.has(e.project_id)),
    transactions: data.transactions.filter((t) => t.company_id === id),
    documents: data.documents.filter((d) => d.company_id === id),
    reports: data.reports.filter((r) => r.company_id === id),
    activity: data.activity.filter((a) => a.company_id === id),
  };
}

export default function Dashboard() {
  const { t, f } = useI18n();
  const me = useMe();
  const all = useData();
  const [company, setCompany] = useState('');
  const [days, setDays] = useState<Days>('90');
  const ref = today();
  const finance = seesFinance(me);
  const data = useMemo(() => forCompany(all, company), [all, company]);
  const n = Number(days);

  const { current, previous } = comparePeriods(data.transactions, n, ref);
  const mine = data.tasks.filter((x) => x.assignee_id === me?.id);
  const active = data.projects.filter((p) => p.status === 'active');
  const late = overdueTasks(finance ? data.tasks : mine).length;
  const due = deadlines(data, ref, 30, finance ? undefined : me?.id).slice(0, 6);
  const approvals = pendingApprovals(data.project_entries);
  const waiting = approvals.slice(0, 4);
  const soon = addDays(ref, 30);
  const attention: AttentionItem[] = [
    { label: t('approvals_waiting'), count: approvals.length, href: '/#decisions', icon: Stamp },
    { label: t('overdue_tasks'), count: late, href: '/tasks?view=late', icon: ListChecks, urgent: true },
    { label: t('documents_expiring'), count: data.documents.filter((d) => d.expires_on && d.expires_on <= soon).length, href: '/documents?expiry=attention', icon: FileClock },
    { label: t('reports_waiting'), count: data.reports.filter((r) => canReviewReport(me, r)).length, href: '/reports?status=submitted', icon: NotebookPen },
  ];
  const activity = [...data.activity].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5);
  const months = days === '365' ? 12 : 6;
  const more = 'text-sm font-medium text-brand hover:underline';

  return (
    <>
      <PageHeader title={t('nav.dashboard')} lead={t(finance ? 'dashboard_lead' : 'dashboard_lead_employee', { date: f.fullDate(ref) })}>
        {all.companies.length > 1 && <FilterSelect label={t('company')} value={company} onChange={setCompany} all={t('all_companies')} options={all.companies.map((c) => ({ value: c.id, label: c.name }))} />}
        {finance && <Segmented label={t('period')} value={days} onChange={setDays} options={[{ value: '30', label: t('days_30') }, { value: '90', label: t('days_90') }, { value: '365', label: t('days_365') }]} />}
      </PageHeader>

      <div className="space-y-6">
        {finance
          ? <GroupResult data={data} days={n} period={t(`days_${days}`)} current={current} previous={previous} />
          : <MyWork data={data} open={mine.filter((x) => x.status !== 'done').length} late={late} done={mine.filter((x) => x.status === 'done').length} />}
        {finance && <Attention items={attention} />}

        {finance && (
          <div className="grid gap-6 xl:grid-cols-[1.7fr_1fr]">
            <Panel title={t('cash_flow')} action={<AppLink href="/finance" className={more}>{t('open_finance')}</AppLink>}><CashFlowChart data={monthly(data.transactions, months, ref)} /></Panel>
            <Panel title={t('biggest_costs')}>
              {current.expense ? <CategoryBars data={byCategory(inRange(data.transactions, addDays(ref, -(n - 1)), ref), 'expense')} /> : <p className="text-muted">{t('no_expenses')}</p>}
            </Panel>
          </div>
        )}

        <div className="grid items-start gap-6 xl:grid-cols-3">
          <Panel flush title={t(finance ? 'upcoming_deadlines' : 'my_deadlines')} action={<AppLink href="/tasks" className={more}>{t('all_tasks')}</AppLink>}><DeadlineList items={due} /></Panel>
          <div id="decisions" className="min-w-0 scroll-mt-20"><Panel flush title={t(finance ? 'waiting_for_decision' : 'my_projects')}>
            {finance ? waiting.length ? (
              <ul>
                {waiting.map((e) => (
                  <li key={e.id} className="border-b border-line px-5 py-3 last:border-0">
                    <AppLink href={`/project?id=${e.project_id}`} className="font-medium hover:text-brand hover:underline">{e.title}</AppLink>
                    <p className="text-sm text-muted">{data.projects.find((p) => p.id === e.project_id)?.name}, {data.profiles.find((p) => p.id === e.author_id)?.full_name}</p>
                    <div className="mt-2.5 empty:hidden"><DecisionButtons entry={e} /></div>
                  </li>
                ))}
              </ul>
            ) : <Empty icon={CircleCheck} title={t('nothing_waiting')} text={t('nothing_waiting_text')} /> : <ProjectRows projects={active} />}
          </Panel></div>
          <Panel flush title={t('recent_activity')} action={<AppLink href="/activity" className={more}>{t('see_all')}</AppLink>}><ActivityList items={activity} /></Panel>
        </div>
      </div>
    </>
  );
}
