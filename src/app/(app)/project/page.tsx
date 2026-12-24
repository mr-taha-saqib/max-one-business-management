'use client';

import { ChevronLeft, FileText, Gavel, ListChecks, MessageSquareText, Pencil, Plus, SearchX, Stamp, Trash2, Upload, Wallet } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState, type CSSProperties } from 'react';
import { DocumentTable } from '@/components/documents-table';
import { DocumentForm, EntryForm, ProjectForm, TaskForm, TransactionForm } from '@/components/forms';
import { ApprovalBadge, DueDate, Person, PriorityLabel, StatusBadge, useSectionName } from '@/components/labels';
import { DecisionButtons, TaskTable } from '@/components/lists';
import { TransactionTable } from '@/components/transactions-table';
import { AppLink, Button, Empty, IconButton, PageHeader, Panel, Progress, Segmented, useGo } from '@/components/ui/basics';
import { confirm, run, toast } from '@/components/ui/feedback';
import { daysBetween, today } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import { projectProgress, totals } from '@/lib/metrics';
import { canRemoveEntry, managesProject } from '@/lib/permissions';
import { remove, update, useData, useMe } from '@/lib/store';
import type { EntryKind, Project, ProjectEntry } from '@/lib/types';

type Tab = 'tasks' | 'notes' | 'finance' | 'documents';
type Open = { form: 'project' | 'task' | 'transaction' | 'document' } | { form: 'entry'; kind: EntryKind; entry?: ProjectEntry } | null;

function ProgressControl({ project, value, editable }: { project: Project; value: number; editable: boolean }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<number | null>(null);
  const shown = draft ?? value;
  if (!editable || project.auto_progress || project.status === 'completed') {
    return <><Progress value={value} label={t('progress')} /><p className="mt-1 text-sm text-muted">{t(project.status === 'completed' ? 'progress_completed' : project.auto_progress ? 'progress_auto' : 'progress_manual')}</p></>;
  }
  const save = async () => { if (draft !== null && draft !== project.progress) await run(() => update('projects', project.id, { progress: draft }), 'progress_saved'); setDraft(null); };
  return (
    <div className="flex items-center gap-3">
      <input type="range" min={0} max={100} step={5} value={shown} aria-label={t('progress')} className="range" style={{ '--at': `${shown}%` } as CSSProperties} onChange={(e) => setDraft(Number(e.target.value))} onPointerUp={() => void save()} onKeyUp={() => void save()} onBlur={() => void save()} />
      <span className="w-10 text-right">{shown}%</span>
    </div>
  );
}

function Entries({ project, entries, onOpen }: { project: Project; entries: ProjectEntry[]; onOpen: (o: Open) => void }) {
  const { t, f } = useI18n();
  const me = useMe();
  const data = useData();
  const [kind, setKind] = useState<EntryKind | 'all'>('all');
  const list = entries.filter((e) => kind === 'all' || e.kind === kind).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const icons = { note: MessageSquareText, decision: Gavel, approval: Stamp };
  const name = (id: string | null) => data.profiles.find((p) => p.id === id)?.full_name ?? t('someone');
  return (
    <div className="panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
        <Segmented label={t('type')} value={kind} onChange={setKind} options={(['all', 'note', 'decision', 'approval'] as const).map((k) => ({ value: k, label: t(`entries.${k}`) }))} />
        <div className="flex flex-wrap gap-2">
          <Button small icon={MessageSquareText} onClick={() => onOpen({ form: 'entry', kind: 'note' })}>{t('new_note')}</Button>
          {managesProject(me, project) && <Button small icon={Gavel} onClick={() => onOpen({ form: 'entry', kind: 'decision' })}>{t('new_decision')}</Button>}
          <Button small icon={Stamp} variant="primary" onClick={() => onOpen({ form: 'entry', kind: 'approval' })}>{t('new_approval')}</Button>
        </div>
      </div>
      {list.length ? (
        <ul>
          {list.map((e) => {
            const Icon = icons[e.kind];
            return (
              <li key={e.id} className="flex gap-4 border-b border-line px-5 py-4 last:border-0">
                <Icon size={19} className="mt-0.5 shrink-0 text-muted" aria-label={t(`entry.${e.kind}`)} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h3 className="text-base">{e.title}</h3>{e.status && <ApprovalBadge status={e.status} />}</div>
                  {e.body && <p className="mt-1 whitespace-pre-line">{e.body}</p>}
                  <p className="mt-1.5 text-sm text-muted">{t(`entry.${e.kind}`)}, {name(e.author_id)}, {f.dateTime(e.created_at)}</p>
                  {e.decided_at && e.status && <p className="text-sm text-muted">{t(e.status === 'approved' ? 'approved_by' : 'rejected_by', { name: name(e.decided_by), date: f.dateTime(e.decided_at) })}</p>}
                  <div className="mt-3 empty:hidden"><DecisionButtons entry={e} /></div>
                </div>
                <div className="flex shrink-0 max-sm:flex-col">
                  {e.author_id === me?.id && (e.status === null || e.status === 'pending') && <IconButton icon={Pencil} label={t('edit_named', { name: e.title })} onClick={() => onOpen({ form: 'entry', kind: e.kind, entry: e })} />}
                  {canRemoveEntry(me, e, project) && <IconButton icon={Trash2} label={t('delete_named', { name: e.title })} onClick={async () => { if (await confirm({ title: t('delete_entry'), text: t('delete_text', { name: e.title }), action: t('delete') })) void run(() => remove('project_entries', e.id), 'deleted'); }} />}
                </div>
              </li>
            );
          })}
        </ul>
      ) : <Empty icon={MessageSquareText} title={t('no_entries')} text={t('no_entries_text')} />}
    </div>
  );
}

export default function ProjectPage() {
  const { t, f } = useI18n();
  const me = useMe();
  const data = useData();
  const go = useGo();
  const sectionName = useSectionName();
  const id = useSearchParams().get('id');
  const [tab, setTab] = useState<Tab>('tasks');
  const [open, setOpen] = useState<Open>(null);
  const project = data.projects.find((p) => p.id === id);
  if (!project) return <div className="panel"><Empty icon={SearchX} title={t('not_found')} text={t('not_found_text')} action={<AppLink href="/projects" className="font-medium text-brand hover:underline">{t('nav.projects')}</AppLink>} /></div>;

  const manages = managesProject(me, project);
  const tasks = data.tasks.filter((x) => x.project_id === project.id);
  const entries = data.project_entries.filter((x) => x.project_id === project.id);
  const transactions = data.transactions.filter((x) => x.project_id === project.id);
  const documents = data.documents.filter((x) => x.project_id === project.id);
  const section = data.sections.find((s) => s.id === project.section_id);
  const company = data.companies.find((c) => c.id === project.company_id);
  const sum = totals(transactions);
  const used = project.budget ? Math.round((sum.expense / project.budget) * 100) : 0;
  const daysLeft = daysBetween(today(), project.due_date);
  const close = () => setOpen(null);

  async function removeProject() {
    if (!(await confirm({ title: t('delete_project'), text: t('delete_project_text', { name: project!.name }), action: t('delete') }))) return;
    try { await remove('projects', project!.id); go('/projects'); toast('deleted'); } catch { toast('error.unknown', 'bad'); }
  }

  const tabs = [
    { value: 'tasks' as const, label: `${t('nav.tasks')} (${tasks.length})`, icon: ListChecks },
    { value: 'notes' as const, label: `${t('notes_decisions')} (${entries.length})`, icon: Gavel },
    ...(manages ? [{ value: 'finance' as const, label: t('nav.finance'), icon: Wallet }] : []),
    { value: 'documents' as const, label: `${t('nav.documents')} (${documents.length})`, icon: FileText },
  ];
  const row = 'flex items-center justify-between gap-4 py-2.5';
  return (
    <>
      <AppLink href="/projects" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ChevronLeft size={16} aria-hidden />{t('nav.projects')}</AppLink>
      <PageHeader title={<span className="flex flex-wrap items-center gap-x-4 gap-y-2">{project.name}<span className="text-[15px] tracking-normal"><StatusBadge status={project.status} /></span></span>} lead={project.description}>
        {manages && <><Button icon={Trash2} onClick={() => void removeProject()}>{t('delete')}</Button><Button icon={Pencil} variant="primary" onClick={() => setOpen({ form: 'project' })}>{t('edit')}</Button></>}
      </PageHeader>
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_20rem]">
        <aside className="grid gap-5 md:grid-cols-2 order-2 xl:grid-cols-1">
          <Panel title={t('overview')}>
            <ProgressControl project={project} value={projectProgress(project, data.tasks)} editable={manages} />
            <dl className="mt-3 divide-y divide-line">
              <div className={row}><dt className="text-muted">{t('priority')}</dt><dd><PriorityLabel priority={project.priority} /></dd></div>
              <div className={row}><dt className="text-muted">{t('start_date')}</dt><dd>{f.date(project.start_date)}</dd></div>
              <div className={row}><dt className="text-muted">{t('deadline')}</dt><dd><DueDate date={project.due_date} done={project.status === 'completed'} /></dd></div>
              {daysLeft >= 0 && project.status !== 'completed' && <div className={row}><dt className="text-muted">{t('days_left')}</dt><dd>{daysLeft}</dd></div>}
              <div className={row}><dt className="text-muted">{t('company')}</dt><dd className="text-right">{company ? <AppLink href={`/company?id=${company.id}`} className="hover:text-brand hover:underline">{company.name}</AppLink> : '–'}</dd></div>
              <div className={row}><dt className="text-muted">{t('section')}</dt><dd className="text-right"><AppLink href={`/section?s=${section?.slug}`} className="hover:text-brand hover:underline">{sectionName(section)}</AppLink></dd></div>
              <div className={row}><dt className="text-muted">{t('budget')}</dt><dd>{f.money(project.budget)}</dd></div>
            </dl>
            {manages && project.budget > 0 && (
              <div className="mt-2 rounded-xl bg-raised p-3.5">
                <p className="flex justify-between gap-3 text-sm"><span className="text-muted">{t('budget_used')}</span><b className={used > 100 ? 'font-semibold text-bad' : 'font-semibold'}>{used}%</b></p>
                <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-track"><div className={used > 100 ? 'h-full rounded-full bg-bad' : 'h-full rounded-full bg-brand'} style={{ width: `${Math.min(used, 100)}%` }} /></div>
                <p className="mt-2 text-sm text-muted">{t('spent')} {f.money(sum.expense)}</p>
              </div>
            )}
          </Panel>
          <Panel title={t('team')}>
            <p className="mb-2 text-sm text-muted">{t('manager')}</p><Person id={project.manager_id} />
            <p className="mt-4 mb-2 text-sm text-muted">{t('team_members')}</p>
            <ul className="space-y-2">{project.member_ids.map((m) => <li key={m}><Person id={m} /></li>)}{!project.member_ids.length && <li className="text-muted">{t('nobody')}</li>}</ul>
          </Panel>
        </aside>
        <div className="min-w-0">
          <div className="mb-4"><Segmented label={t('project_areas')} value={tab} onChange={setTab} options={tabs} /></div>
          {tab === 'tasks' && <Panel flush title={t('nav.tasks')} action={manages && <Button small variant="primary" icon={Plus} onClick={() => setOpen({ form: 'task' })}>{t('add_task')}</Button>}><TaskTable tasks={tasks} empty={<Empty icon={ListChecks} title={t('no_tasks')} text={t('no_tasks_text')} />} /></Panel>}
          {tab === 'notes' && <Entries project={project} entries={entries} onOpen={setOpen} />}
          {tab === 'finance' && manages && (
            <Panel flush title={<span className="flex flex-wrap gap-x-6 gap-y-1 text-sm font-normal text-muted">{([['income', sum.income], ['expenses', sum.expense], ['net_result', sum.net]] as const).map(([k, v]) => <span key={k}>{t(k)} <b className="font-semibold text-ink">{f.money(v)}</b></span>)}</span>}
              action={<Button small variant="primary" icon={Plus} onClick={() => setOpen({ form: 'transaction' })}>{t('new_transaction')}</Button>}>
              <TransactionTable rows={transactions} compact empty={<Empty icon={Wallet} title={t('no_transactions')} text={t('no_transactions_text')} />} />
            </Panel>
          )}
          {tab === 'documents' && <Panel flush title={t('nav.documents')} action={manages && <Button small variant="primary" icon={Upload} onClick={() => setOpen({ form: 'document' })}>{t('upload')}</Button>}><DocumentTable rows={documents} compact empty={<Empty icon={FileText} title={t('no_documents')} text={t('no_documents_text')} />} /></Panel>}
        </div>
      </div>
      {open?.form === 'project' && <ProjectForm project={project} onClose={close} />}
      {open?.form === 'task' && <TaskForm projectId={project.id} onClose={close} />}
      {open?.form === 'transaction' && <TransactionForm companyId={project.company_id} projectId={project.id} onClose={close} />}
      {open?.form === 'document' && <DocumentForm companyId={project.company_id} projectId={project.id} onClose={close} />}
      {open?.form === 'entry' && <EntryForm project={project} kind={open.kind} entry={open.entry} onClose={close} />}
    </>
  );
}
