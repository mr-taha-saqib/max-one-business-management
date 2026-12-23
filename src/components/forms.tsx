'use client';

import { FileUp, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { MAX_FILE_SIZE } from '@/lib/config';
import { addDays, today, weekStart } from '@/lib/dates';
import { useI18n, type MessageKey } from '@/lib/i18n';
import { reportFacts } from '@/lib/metrics';
import { isAdmin, managesCompany } from '@/lib/permissions';
import { addDocument, create, update, useData, useMe } from '@/lib/store';
import {
  DOCUMENT_KINDS, EXPENSE_CATEGORIES, INCOME_CATEGORIES, PRIORITIES, PROJECT_STATUSES, TASK_STATUSES,
  type Company, type DocumentKind, type DocumentRow, type EntryKind, type Priority, type Profile, type Project, type ProjectEntry,
  type ProjectStatus, type Report, type ReportType, type Role, type Section, type Task, type TaskStatus, type Transaction, type TxKind,
} from '@/lib/types';
import { Button, cx } from './ui/basics';
import { toast } from './ui/feedback';
import { FormDialog, type Option, type Values } from './ui/form';
import { useSectionName } from './labels';

const str = (v: Values[string] | undefined) => String(v ?? '');
const orNull = (v: Values[string] | undefined) => (v ? String(v) : null);
const people = (list: Profile[]): Option[] => list.map((p) => ({ value: p.id, label: p.full_name }));

function useManagedCompanies(): Option[] {
  const me = useMe();
  return useData().companies.filter((c) => managesCompany(me, c.id)).map((c) => ({ value: c.id, label: c.name }));
}

export function ProjectForm({ project, sectionId, companyId, onClose, onCreated }: { project?: Project; sectionId?: string; companyId?: string; onClose: () => void; onCreated?: (id: string) => void }) {
  const { t } = useI18n();
  const me = useMe();
  const data = useData();
  const name = useSectionName();
  const companies = useManagedCompanies();
  const team = (v: Values, roles: Role[]) => people(data.profiles.filter((p) =>
    (p.active && roles.includes(p.role) && (p.role === 'admin' || p.company_ids.includes(str(v.company_id)))) ||
    p.id === project?.manager_id && roles.includes('manager') || !!project?.member_ids.includes(p.id) && roles.includes('employee')));
  const firstCompany = companyId ?? companies[0]?.value ?? '';
  return (
    <FormDialog
      wide title={t(project ? 'edit_project' : 'new_project')} submit={t(project ? 'save_changes' : 'create_project')} onClose={onClose}
      initial={project ? { ...project } as unknown as Values : {
        name: '', description: '', company_id: firstCompany, section_id: sectionId ?? data.sections[0]?.id ?? '',
        manager_id: me?.role === 'manager' ? me.id : null, member_ids: [], status: 'planned', priority: 'medium',
        start_date: today(), due_date: addDays(today(), 60), budget: 0, auto_progress: true, progress: 0,
      }}
      onChange={(v, key) => {
        if (key !== 'company_id') return v;
        const allowed = new Set([...team(v, ['employee', 'manager']), ...team(v, ['admin'])].map((o) => o.value));
        return { ...v, member_ids: (v.member_ids as string[]).filter((m) => allowed.has(m)), manager_id: allowed.has(str(v.manager_id)) ? v.manager_id! : null };
      }}
      validate={(v) => ({ due_date: str(v.due_date) < str(v.start_date) ? 'error.date_order' : undefined })}
      fields={[
        { name: 'name', label: t('project_name'), type: 'text', required: true },
        { name: 'description', label: t('description'), type: 'textarea' },
        { name: 'company_id', label: t('company'), type: 'select', options: companies, required: true, half: true, disabled: !!project, hint: project ? t('company_fixed') : undefined },
        { name: 'section_id', label: t('section'), type: 'select', options: data.sections.map((s) => ({ value: s.id, label: name(s) })), required: true, half: true },
        { name: 'manager_id', label: t('manager'), type: 'select', options: (v) => team(v, ['manager', 'admin']), empty: t('nobody'), half: true },
        { name: 'budget', label: t('budget'), type: 'number', min: 0, required: true, half: true },
        { name: 'member_ids', label: t('team_members'), type: 'multi', options: (v) => team(v, ['employee']) },
        { name: 'status', label: t('status'), type: 'select', options: PROJECT_STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) })), required: true, half: true },
        { name: 'priority', label: t('priority'), type: 'select', options: PRIORITIES.map((p) => ({ value: p, label: t(`priority.${p}`) })), required: true, half: true },
        { name: 'start_date', label: t('start_date'), type: 'date', required: true, half: true },
        { name: 'due_date', label: t('deadline'), type: 'date', required: true, half: true },
        { name: 'auto_progress', label: t('auto_progress'), type: 'checkbox', hint: t('auto_progress_hint') },
        { name: 'progress', label: t('progress_percent'), type: 'number', min: 0, max: 100, step: 1, required: true, half: true, show: (v) => !v.auto_progress },
      ]}
      onSubmit={async (v) => {
        const fields = {
          name: str(v.name), description: str(v.description), company_id: str(v.company_id), section_id: str(v.section_id),
          manager_id: orNull(v.manager_id), member_ids: v.member_ids as string[], status: v.status as ProjectStatus, priority: v.priority as Priority,
          start_date: str(v.start_date), due_date: str(v.due_date), budget: Number(v.budget), auto_progress: !!v.auto_progress, progress: Math.round(Number(v.progress)),
        };
        if (project) await update('projects', project.id, fields);
        else onCreated?.(await create('projects', fields));
        toast(project ? 'saved' : 'project_created');
      }}
    />
  );
}

export function TaskForm({ task, projectId, onClose }: { task?: Task; projectId?: string; onClose: () => void }) {
  const { t } = useI18n();
  const me = useMe();
  const data = useData();
  const projects = data.projects.filter((p) => managesCompany(me, p.company_id) && (p.status !== 'completed' || p.id === (task?.project_id ?? projectId)));
  const assignees = (v: Values) => {
    const p = data.projects.find((x) => x.id === v.project_id);
    return people(data.profiles.filter((x) => x.active && p && (p.member_ids.includes(x.id) || p.manager_id === x.id)));
  };
  return (
    <FormDialog
      title={t(task ? 'edit_task' : 'new_task')} submit={t(task ? 'save_changes' : 'add_task')} onClose={onClose}
      initial={task ? { ...task } as unknown as Values : { title: '', project_id: projectId ?? projects[0]?.id ?? '', assignee_id: null, status: 'todo', priority: 'medium', due_date: addDays(today(), 7) }}
      onChange={(v, key) => (key === 'project_id' ? { ...v, assignee_id: null } : v)}
      fields={[
        { name: 'title', label: t('task_title'), type: 'text', required: true },
        { name: 'project_id', label: t('project'), type: 'select', options: projects.map((p) => ({ value: p.id, label: p.name })), required: true, disabled: !!task || !!projectId },
        { name: 'assignee_id', label: t('assignee'), type: 'select', options: assignees, empty: t('nobody'), hint: t('assignee_hint') },
        { name: 'status', label: t('status'), type: 'select', options: TASK_STATUSES.map((s) => ({ value: s, label: t(`task.${s}`) })), required: true, half: true },
        { name: 'priority', label: t('priority'), type: 'select', options: PRIORITIES.map((p) => ({ value: p, label: t(`priority.${p}`) })), required: true, half: true },
        { name: 'due_date', label: t('deadline'), type: 'date', half: true },
      ]}
      onSubmit={async (v) => {
        const status = v.status as TaskStatus;
        const fields = {
          title: str(v.title), assignee_id: orNull(v.assignee_id), status, priority: v.priority as Priority, due_date: orNull(v.due_date),
          completed_at: status === 'done' ? task?.completed_at ?? new Date().toISOString() : null,
        };
        if (task) await update('tasks', task.id, fields);
        else await create('tasks', { ...fields, project_id: str(v.project_id) });
        toast(task ? 'saved' : 'task_created');
      }}
    />
  );
}

export function EntryForm({ project, kind, entry, onClose }: { project: Project; kind: EntryKind; entry?: ProjectEntry; onClose: () => void }) {
  const { t } = useI18n();
  const me = useMe();
  return (
    <FormDialog
      title={t(entry ? 'edit_entry' : `new_${kind}`)} submit={t(entry ? 'save_changes' : kind === 'approval' ? 'send_request' : 'add')} onClose={onClose}
      initial={{ title: entry?.title ?? '', body: entry?.body ?? '' }}
      fields={[
        { name: 'title', label: t(kind === 'approval' ? 'approval_title' : 'entry_title'), type: 'text', required: true },
        { name: 'body', label: t('details'), type: 'textarea' },
      ]}
      onSubmit={async (v) => {
        const fields = { title: str(v.title), body: str(v.body) };
        if (entry) await update('project_entries', entry.id, fields);
        else await create('project_entries', { ...fields, project_id: project.id, kind, author_id: me!.id, status: kind === 'approval' ? 'pending' : null, decided_by: null, decided_at: null });
        toast(entry ? 'saved' : kind === 'approval' ? 'request_sent' : 'added');
      }}
    />
  );
}

export function TransactionForm({ transaction, companyId, projectId, onClose, onDelete }: { transaction?: Transaction; companyId?: string; projectId?: string; onClose: () => void; onDelete?: () => void }) {
  const { t } = useI18n();
  const data = useData();
  const companies = useManagedCompanies();
  const categories = (v: Values): Option[] => (v.kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => ({ value: c, label: t(`category.${c}`) }));
  return (
    <FormDialog
      title={t(transaction ? 'edit_transaction' : 'new_transaction')} submit={t(transaction ? 'save_changes' : 'record_transaction')} onClose={onClose}
      extraActions={onDelete && (() => <Button icon={Trash2} onClick={onDelete}>{t('delete')}</Button>)}
      initial={transaction ? { ...transaction } as unknown as Values : {
        kind: 'expense', amount: '', category: 'materials', occurred_on: today(), company_id: companyId ?? companies[0]?.value ?? '', project_id: projectId ?? null, counterparty: '', description: '',
      }}
      onChange={(v, key) => (key === 'company_id' ? { ...v, project_id: null } : key === 'kind' ? { ...v, category: v.kind === 'income' ? 'sales' : 'materials' } : v)}
      fields={[
        { name: 'kind', label: t('type'), type: 'select', options: [{ value: 'expense', label: t('expense') }, { value: 'income', label: t('income') }], required: true, half: true },
        { name: 'amount', label: t('amount'), type: 'number', min: 0.01, max: 999_999_999, step: 0.01, required: true, half: true },
        { name: 'category', label: t('category'), type: 'select', options: categories, required: true, half: true },
        { name: 'occurred_on', label: t('date'), type: 'date', required: true, half: true },
        { name: 'company_id', label: t('company'), type: 'select', options: companies, required: true, half: true, disabled: !!companyId },
        { name: 'project_id', label: t('project'), type: 'select', options: (v) => data.projects.filter((p) => p.company_id === v.company_id).map((p) => ({ value: p.id, label: p.name })), empty: t('no_project'), half: true, disabled: !!projectId },
        { name: 'counterparty', label: t('counterparty'), type: 'text' },
        { name: 'description', label: t('description'), type: 'text' },
      ]}
      onSubmit={async (v) => {
        const fields = {
          kind: v.kind as TxKind, amount: Math.round(Number(v.amount) * 100) / 100, category: str(v.category), occurred_on: str(v.occurred_on),
          company_id: str(v.company_id), project_id: orNull(v.project_id), counterparty: str(v.counterparty), description: str(v.description),
        };
        if (transaction) await update('transactions', transaction.id, fields);
        else await create('transactions', fields);
        toast(transaction ? 'saved' : 'transaction_recorded');
      }}
    />
  );
}

export function CompanyForm({ company, onClose }: { company?: Company; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <FormDialog
      wide title={t(company ? 'edit_company' : 'new_company')} submit={t(company ? 'save_changes' : 'add_company')} onClose={onClose}
      initial={company ? { ...company } as unknown as Values : { name: '', legal_name: '', tax_id: '', industry: '', address: '', city: '', email: '', phone: '' }}
      fields={[
        { name: 'name', label: t('company_name'), type: 'text', required: true, half: true },
        { name: 'legal_name', label: t('legal_name'), type: 'text', half: true },
        { name: 'tax_id', label: t('tax_id'), type: 'text', half: true },
        { name: 'industry', label: t('industry'), type: 'text', half: true },
        { name: 'address', label: t('address'), type: 'text', half: true },
        { name: 'city', label: t('city'), type: 'text', half: true },
        { name: 'email', label: t('email'), type: 'email', half: true },
        { name: 'phone', label: t('phone'), type: 'tel', half: true },
      ]}
      onSubmit={async (v) => {
        const fields = {
          name: str(v.name), legal_name: str(v.legal_name), tax_id: str(v.tax_id), industry: str(v.industry),
          address: str(v.address), city: str(v.city), email: str(v.email), phone: str(v.phone),
        };
        if (company) await update('companies', company.id, fields);
        else await create('companies', fields);
        toast(company ? 'saved' : 'company_added');
      }}
    />
  );
}

export function PersonForm({ person, companyId, onClose }: { person?: Profile; companyId?: string; onClose: () => void }) {
  const { t } = useI18n();
  const me = useMe();
  const data = useData();
  const full = isAdmin(me);
  return (
    <FormDialog
      wide={full} title={t(person ? 'edit_person' : 'new_person')} submit={t(person ? 'save_changes' : 'add_person')} onClose={onClose}
      initial={person ? { ...person } as unknown as Values : { full_name: '', email: '', phone: '', title: '', role: 'employee', company_ids: companyId ? [companyId] : [], active: true }}
      validate={(v) => ({
        email: data.profiles.some((p) => p.id !== person?.id && p.email.toLowerCase() === str(v.email).trim().toLowerCase()) ? 'error.email_taken' : undefined,
      })}
      fields={[
        { name: 'full_name', label: t('full_name'), type: 'text', required: true, half: full },
        { name: 'phone', label: t('phone'), type: 'tel', half: full },
        ...(full ? [
          { name: 'email', label: t('email'), type: 'email', required: true, half: true, hint: person ? undefined : t('email_hint') },
          { name: 'title', label: t('job_title'), type: 'text', half: true },
          { name: 'role', label: t('role'), type: 'select', options: (['employee', 'manager', 'admin'] as const).map((r) => ({ value: r, label: t(`role.${r}`) })), required: true, hint: t('role_hint') },
          { name: 'company_ids', label: t('companies'), type: 'multi', options: data.companies.map((c) => ({ value: c.id, label: c.name })) },
          { name: 'active', label: t('has_access'), type: 'checkbox', hint: t('has_access_hint') },
        ] as const : []),
      ]}
      onSubmit={async (v) => {
        const own = { full_name: str(v.full_name), phone: str(v.phone) };
        const fields = { ...own, email: str(v.email), title: str(v.title), role: v.role as Role, company_ids: v.company_ids as string[], active: !!v.active };
        if (person) await update('profiles', person.id, full ? fields : own);
        else await create('profiles', { ...fields, user_id: null });
        toast(person ? 'saved' : 'person_added');
      }}
    />
  );
}

export function ReportForm({ report, onClose }: { report?: Report; onClose: () => void }) {
  const { t, f } = useI18n();
  const me = useMe();
  const data = useData();
  const [submitNow, setSubmitNow] = useState(true);
  const period = (type: string, start: string) => (type === 'daily' ? { period_start: start, period_end: start } : { period_start: weekStart(start), period_end: addDays(weekStart(start), 6) });
  const canSubmit = report?.status !== 'submitted';
  return (
    <FormDialog
      wide title={t(report ? 'edit_report' : 'new_report')} submit={t(canSubmit ? (submitNow ? 'submit_report' : 'save_draft') : 'save_changes')} onClose={onClose}
      initial={report ? { ...report } as unknown as Values : {
        type: 'daily', company_id: data.companies.find((c) => me?.company_ids.includes(c.id))?.id ?? data.companies[0]?.id ?? '',
        ...period('daily', today()), summary: '', achievements: '', blockers: '', plan: '',
      }}
      onChange={(v, key) => (key === 'type' || key === 'period_start' ? { ...v, ...(v.period_start ? period(str(v.type), str(v.period_start)) : {}) } : v)}
      fields={[
        { name: 'type', label: t('type'), type: 'select', options: (['daily', 'weekly'] as const).map((x) => ({ value: x, label: t(`report.${x}`) })), required: true, half: true },
        { name: 'period_start', label: t('report_day'), type: 'date', required: true, half: true, hint: t('report_day_hint') },
        { name: 'company_id', label: t('company'), type: 'select', options: data.companies.map((c) => ({ value: c.id, label: c.name })), required: true },
        { name: 'summary', label: t('summary'), type: 'textarea', required: true },
        { name: 'achievements', label: t('achievements'), type: 'textarea', half: true },
        { name: 'blockers', label: t('blockers'), type: 'textarea', half: true },
        { name: 'plan', label: t('next_steps'), type: 'textarea' },
      ]}
      extraActions={(v) => {
        const facts = reportFacts(data, { company_id: str(v.company_id), period_start: str(v.period_start), period_end: str(v.period_end) });
        return (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            {canSubmit && <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-(--brand)" checked={submitNow} onChange={(e) => setSubmitNow(e.target.checked)} />{t('submit_now')}</label>}
            <span className="text-muted">{t('report_hint', { period: v.period_start === v.period_end ? f.date(str(v.period_start)) : `${f.shortDate(str(v.period_start))} – ${f.date(str(v.period_end))}`, count: facts.done.length })}</span>
          </div>
        );
      }}
      onSubmit={async (v) => {
        const fields = {
          type: v.type as ReportType, company_id: str(v.company_id), period_start: str(v.period_start), period_end: str(v.period_end),
          summary: str(v.summary), achievements: str(v.achievements), blockers: str(v.blockers), plan: str(v.plan),
          status: !canSubmit || submitNow ? 'submitted' as const : 'draft' as const,
        };
        if (report) await update('reports', report.id, fields);
        else await create('reports', { ...fields, author_id: me!.id, reviewed_by: null });
        toast(fields.status === 'submitted' && canSubmit ? 'report_sent' : 'saved');
      }}
    />
  );
}

export function DocumentForm({ document: doc, companyId, projectId, onClose }: { document?: DocumentRow; companyId?: string; projectId?: string; onClose: () => void }) {
  const { t, f } = useI18n();
  const data = useData();
  const companies = useManagedCompanies();
  const inputId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const [over, setOver] = useState(false);
  const choose = (x: File | undefined) => {
    if (!x) return;
    if (x.size > MAX_FILE_SIZE) { setProblem('error.file_size'); return; }
    if (x.size === 0) { setProblem('error.file_empty'); return; }
    setProblem(null);
    setFile(x);
  };
  return (
    <FormDialog
      title={t(doc ? 'edit_document' : 'upload_document')} submit={t(doc ? 'save_changes' : 'upload')} onClose={onClose}
      initial={doc ? { ...doc } as unknown as Values : { name: '', kind: 'contract', company_id: companyId ?? companies[0]?.value ?? '', project_id: projectId ?? null, expires_on: null }}
      onChange={(v, key) => (key === 'company_id' ? { ...v, project_id: null } : v)}
      fields={[
        { name: 'name', label: t('document_name'), type: 'text', required: !!doc, hint: doc ? undefined : t('document_name_hint') },
        { name: 'kind', label: t('type'), type: 'select', options: DOCUMENT_KINDS.map((k) => ({ value: k, label: t(`document.${k}`) })), required: true, half: true },
        { name: 'expires_on', label: t('expires_on'), type: 'date', half: true },
        { name: 'company_id', label: t('company'), type: 'select', options: companies, required: true, half: true, disabled: !!doc || !!companyId },
        { name: 'project_id', label: t('project'), type: 'select', options: (v) => data.projects.filter((p) => p.company_id === v.company_id).map((p) => ({ value: p.id, label: p.name })), empty: t('no_project'), half: true, disabled: !!projectId },
      ]}
      validate={() => {
        if (!doc && !file) { setProblem('error.file_missing'); return { name: 'error.file_missing' }; }
        return {};
      }}
      onSubmit={async (v) => {
        const fields = { kind: v.kind as DocumentKind, project_id: orNull(v.project_id), expires_on: orNull(v.expires_on) };
        if (doc) await update('documents', doc.id, { ...fields, name: str(v.name) });
        else await addDocument(file!, { ...fields, name: str(v.name) || file!.name, company_id: str(v.company_id) });
        toast(doc ? 'saved' : 'document_uploaded');
      }}
    >
      {!doc && (
        <div>
          <label htmlFor={inputId} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); choose(e.dataTransfer.files[0]); }}
            className={cx('flex cursor-pointer items-center gap-4 rounded-xl border border-dashed px-4 py-4 transition has-focus-visible:outline-2 has-focus-visible:outline-brand', over ? 'border-brand bg-brand-soft' : 'border-line-strong bg-raised hover:border-muted')}>
            <FileUp size={24} className="shrink-0 text-muted" aria-hidden />
            <span className="min-w-0"><span className="block truncate font-medium">{file ? file.name : t('choose_file')}</span><span className="text-sm text-muted">{file ? f.size(file.size) : t('file_limit')}</span></span>
            <input id={inputId} type="file" className="sr-only" onChange={(e) => choose(e.target.files?.[0])} />
          </label>
          {problem && <p role="alert" className="mt-1 text-sm text-bad">{t(problem)}</p>}
        </div>
      )}
    </FormDialog>
  );
}

export function SectionForm({ section, onClose }: { section: Section; onClose: () => void }) {
  const { t } = useI18n();
  const data = useData();
  return (
    <FormDialog
      title={t('edit_section')} submit={t('save_changes')} onClose={onClose} initial={{ ...section } as unknown as Values}
      fields={[
        { name: 'name_en', label: t('name_english'), type: 'text', required: true, half: true },
        { name: 'name_pl', label: t('name_polish'), type: 'text', required: true, half: true },
        { name: 'description_en', label: t('description_english'), type: 'text' },
        { name: 'description_pl', label: t('description_polish'), type: 'text' },
        { name: 'lead_id', label: t('section_lead'), type: 'select', options: people(data.profiles.filter((p) => p.active && p.role !== 'employee')), empty: t('nobody') },
      ]}
      onSubmit={async (v) => {
        await update('sections', section.id, { name_en: str(v.name_en), name_pl: str(v.name_pl), description_en: str(v.description_en), description_pl: str(v.description_pl), lead_id: orNull(v.lead_id) });
        toast('saved');
      }}
    />
  );
}
