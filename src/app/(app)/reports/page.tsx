'use client';

import { CircleCheck, NotebookPen, Pencil, Trash2 } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ReportForm } from '@/components/forms';
import { Person, ReportBadge } from '@/components/labels';
import { Button, cx, Empty, PageHeader } from '@/components/ui/basics';
import { confirm, run } from '@/components/ui/feedback';
import { ExportButtons, Filters, FilterSelect, NoMatches, SearchBox } from '@/components/ui/table';
import { useI18n } from '@/lib/i18n';
import { reportFacts } from '@/lib/metrics';
import { canEditReport, canRemoveReport, canReviewReport, managesCompany } from '@/lib/permissions';
import { remove, update, useData, useMe } from '@/lib/store';
import type { Report } from '@/lib/types';

const EMPTY = { q: '', type: '', company: '', status: '' };

function Detail({ report, onEdit }: { report: Report; onEdit: () => void }) {
  const { t, f } = useI18n();
  const me = useMe();
  const data = useData();
  const facts = reportFacts(data, report);
  const blocks = ([['summary', report.summary], ['achievements', report.achievements], ['blockers', report.blockers], ['next_steps', report.plan]] as const).filter(([, v]) => v);
  return (
    <article className="panel p-5 sm:p-7">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-xl">{data.companies.find((c) => c.id === report.company_id)?.name}</h2><p className="text-muted">{t(`report.${report.type}`)}, {report.period_start === report.period_end ? f.date(report.period_start) : `${f.shortDate(report.period_start)} – ${f.date(report.period_end)}`}</p></div>
        <ReportBadge status={report.status} />
      </header>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm"><Person id={report.author_id} small />{report.reviewed_by && <span className="text-muted">{t('reviewed_by', { name: data.profiles.find((p) => p.id === report.reviewed_by)?.full_name ?? t('someone') })}</span>}</div>
      <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3 rounded-xl bg-raised px-4 py-3">
        <div><dt className="text-sm text-muted">{t('tasks_finished')}</dt><dd className="font-semibold">{facts.done.length}</dd></div>
        {managesCompany(me, report.company_id) && <><div><dt className="text-sm text-muted">{t('income')}</dt><dd className="font-semibold">{f.money(facts.income)}</dd></div><div><dt className="text-sm text-muted">{t('expenses')}</dt><dd className="font-semibold">{f.money(facts.expense)}</dd></div></>}
      </dl>
      <div className="mt-6 max-w-[70ch] space-y-5">{blocks.map(([k, v]) => <section key={k}><h3 className="mb-1 text-base">{t(k)}</h3><p className="whitespace-pre-line">{v}</p></section>)}</div>
      <footer className="mt-7 flex flex-wrap gap-2 empty:hidden">
        {canReviewReport(me, report) && <Button variant="primary" icon={CircleCheck} onClick={() => void run(() => update('reports', report.id, { status: 'reviewed', reviewed_by: me!.id }), 'report_reviewed')}>{t('mark_reviewed')}</Button>}
        {canEditReport(me, report) && <Button icon={Pencil} onClick={onEdit}>{t('edit')}</Button>}
        {canRemoveReport(me, report) && <Button icon={Trash2} onClick={async () => { if (await confirm({ title: t('delete_report'), text: t('delete_report_text'), action: t('delete') })) void run(() => remove('reports', report.id), 'deleted'); }}>{t('delete')}</Button>}
      </footer>
    </article>
  );
}

function Reports({ initialStatus }: { initialStatus: string }) {
  const { t, f } = useI18n();
  const data = useData();
  const router = useRouter();
  const linked = useSearchParams().get('id');
  const [filter, setFilter] = useState({ ...EMPTY, status: initialStatus });
  const [form, setForm] = useState<Report | 'new' | null>(null);
  const by = (k: keyof typeof EMPTY) => (v: string) => setFilter({ ...filter, [k]: v });
  const company = (r: Report) => data.companies.find((c) => c.id === r.company_id)?.name ?? '';
  const author = (r: Report) => data.profiles.find((p) => p.id === r.author_id)?.full_name ?? '';
  const rows = data.reports.filter((r) => (!filter.type || r.type === filter.type) && (!filter.company || r.company_id === filter.company) && (!filter.status || r.status === filter.status) &&
    (!filter.q || `${r.summary} ${r.achievements} ${r.blockers} ${r.plan} ${author(r)}`.toLowerCase().includes(filter.q.toLowerCase()))).sort((a, b) => b.period_end.localeCompare(a.period_end) || b.created_at.localeCompare(a.created_at));
  const shown = rows.find((r) => r.id === linked) ?? rows[0];
  const show = (r: Report) => router.replace(`/reports?${initialStatus ? `status=${initialStatus}&` : ''}id=${r.id}`, { scroll: false });
  return (
    <>
      <PageHeader title={t('nav.reports')} lead={t('reports_lead')}>
        <ExportButtons name="reports" headers={[t('type'), t('company'), t('from'), t('to'), t('author'), t('status'), t('summary'), t('achievements'), t('blockers'), t('next_steps')]}
          rows={() => rows.map((r) => [t(`report.${r.type}`), company(r), r.period_start, r.period_end, author(r), t(`report.${r.status}`), r.summary, r.achievements, r.blockers, r.plan])} />
        <Button icon={NotebookPen} variant="primary" onClick={() => setForm('new')}>{t('new_report')}</Button>
      </PageHeader>
      <Filters>
        <SearchBox value={filter.q} onChange={by('q')} placeholder={t('search_reports')} />
        <FilterSelect label={t('type')} all={t('all_types')} value={filter.type} onChange={by('type')} options={(['daily', 'weekly'] as const).map((x) => ({ value: x, label: t(`report.${x}`) }))} />
        <FilterSelect label={t('company')} all={t('all_companies')} value={filter.company} onChange={by('company')} options={data.companies.map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect label={t('status')} all={t('all_statuses')} value={filter.status} onChange={by('status')} options={(['draft', 'submitted', 'reviewed'] as const).map((x) => ({ value: x, label: t(`report.${x}`) }))} />
      </Filters>
      {shown ? (
        <div className="grid items-start gap-5 lg:grid-cols-[21rem_1fr]">
          <ul className="panel overflow-y-auto max-lg:max-h-72">
            {rows.map((r) => (
              <li key={r.id} className="border-b border-line last:border-0">
                <button type="button" aria-current={r.id === shown.id} onClick={() => show(r)} className={cx('w-full px-4 py-3 text-left transition-colors', r.id === shown.id ? 'bg-brand-soft' : 'hover:bg-raised')}>
                  <span className="flex items-center justify-between gap-2"><span className="truncate font-medium">{company(r)}</span><ReportBadge status={r.status} /></span>
                  <span className="mt-0.5 block text-sm text-muted">{t(`report.${r.type}`)}, {f.date(r.period_end)}</span><span className="block truncate text-sm text-muted">{author(r)}</span>
                </button>
              </li>
            ))}
          </ul>
          <Detail report={shown} onEdit={() => setForm(shown)} />
        </div>
      ) : <div className="panel">{data.reports.length ? <NoMatches onReset={() => setFilter(EMPTY)} /> : <Empty icon={NotebookPen} title={t('no_reports')} text={t('no_reports_text')} action={<Button variant="primary" onClick={() => setForm('new')}>{t('new_report')}</Button>} />}</div>}
      {form && <ReportForm report={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}
    </>
  );
}

export default function ReportsPage() {
  const status = useSearchParams().get('status') === 'submitted' ? 'submitted' : '';
  return <Reports key={status} initialStatus={status} />;
}
