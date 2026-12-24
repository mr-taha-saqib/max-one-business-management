'use client';

import { ChevronLeft, FileText, FolderPlus, Pencil, Plus, SearchX, Trash2, Upload, Wallet } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { CashFlowChart } from '@/components/charts';
import { DocumentTable } from '@/components/documents-table';
import { CompanyForm, DocumentForm, ProjectForm, TransactionForm } from '@/components/forms';
import { ProjectRows } from '@/components/lists';
import { StatStrip } from '@/components/stats';
import { TransactionTable } from '@/components/transactions-table';
import { AppLink, Avatar, Button, Empty, Monogram, PageHeader, Panel, useGo } from '@/components/ui/basics';
import { confirm, toast, toastError } from '@/components/ui/feedback';
import { today } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import { comparePeriods, monthly } from '@/lib/metrics';
import { isAdmin, managesCompany } from '@/lib/permissions';
import { remove, useData, useMe } from '@/lib/store';

export default function CompanyPage() {
  const { t, f } = useI18n();
  const me = useMe();
  const data = useData();
  const go = useGo();
  const id = useSearchParams().get('id');
  const [form, setForm] = useState<'company' | 'project' | 'transaction' | 'document' | null>(null);
  const company = data.companies.find((c) => c.id === id);
  if (!company) return <div className="panel"><Empty icon={SearchX} title={t('not_found')} text={t('not_found_text')} action={<AppLink href="/companies" className="font-medium text-brand hover:underline">{t('nav.companies')}</AppLink>} /></div>;

  const manages = managesCompany(me, company.id);
  const transactions = data.transactions.filter((x) => x.company_id === company.id);
  const projects = data.projects.filter((p) => p.company_id === company.id);
  const documents = data.documents.filter((d) => d.company_id === company.id);
  const people = data.profiles.filter((p) => p.active && p.company_ids.includes(company.id)).sort((a, b) => a.role.localeCompare(b.role));
  const { current, previous } = comparePeriods(transactions, 90, today());
  const close = () => setForm(null);
  const details = [[t('legal_name'), company.legal_name], [t('tax_id'), company.tax_id], [t('industry'), company.industry], [t('address'), [company.address, company.city].filter(Boolean).join(', ')], [t('email'), company.email], [t('phone'), company.phone]].filter(([, v]) => v);

  async function removeCompany() {
    if (!(await confirm({ title: t('delete_company'), text: t('delete_text', { name: company!.name }), action: t('delete') }))) return;
    try { await remove('companies', company!.id); go('/companies'); toast('deleted'); } catch (e) { toastError(e); }
  }
  return (
    <>
      <AppLink href="/companies" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ChevronLeft size={16} aria-hidden />{t('nav.companies')}</AppLink>
      <PageHeader title={<span className="flex items-center gap-4"><Monogram name={company.name} size={48} />{company.name}</span>} lead={[company.industry, company.city].filter(Boolean).join(', ')}>
        {isAdmin(me) && <><Button icon={Trash2} onClick={() => void removeCompany()}>{t('delete')}</Button><Button icon={Pencil} onClick={() => setForm('company')}>{t('edit')}</Button></>}
        {manages && <Button icon={Plus} variant="primary" onClick={() => setForm('transaction')}>{t('new_transaction')}</Button>}
      </PageHeader>
      <div className="space-y-5">
        {manages && <StatStrip items={[
          { label: t('revenue_90'), value: f.compactMoney(current.income), now: current.income, before: previous.income },
          { label: t('expenses_90'), value: f.compactMoney(current.expense), now: current.expense, before: previous.expense, goodWhenUp: false },
          { label: t('net_90'), value: f.compactMoney(current.net), now: current.net, before: previous.net },
          { label: t('active_projects'), value: String(projects.filter((p) => p.status === 'active').length), note: t('of_total', { count: projects.length }) },
        ]} />}
        <div className="grid items-start gap-5 xl:grid-cols-[1.7fr_1fr]">
          <div className="min-w-0 space-y-5">
            {manages && <Panel title={t('cash_flow_12')}><CashFlowChart data={monthly(transactions, 12, today())} height={230} /></Panel>}
            <Panel flush title={t('nav.projects')} action={manages && <Button small icon={Plus} onClick={() => setForm('project')}>{t('new_project')}</Button>}>{projects.length ? <ProjectRows projects={projects} /> : <Empty icon={FolderPlus} title={t('no_projects')} text={t('no_projects_text')} />}</Panel>
          </div>
          <div className="space-y-5">
            <Panel title={t('company_details')}><dl className="space-y-3">{details.map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="wrap-break-word">{v}</dd></div>)}{!details.length && <p className="text-muted">{t('no_details')}</p>}</dl></Panel>
            <Panel title={t('people')} action={<AppLink href="/team" className="text-sm font-medium text-brand hover:underline">{t('nav.team')}</AppLink>}><ul className="space-y-3">{people.map((p) => <li key={p.id} className="flex items-center gap-3"><Avatar name={p.full_name} /><span className="min-w-0"><span className="block truncate">{p.full_name}</span><span className="block truncate text-sm text-muted">{p.title || t(`role.${p.role}`)}</span></span></li>)}{!people.length && <li className="text-muted">{t('nobody')}</li>}</ul></Panel>
          </div>
        </div>
        {manages && <Panel flush title={t('transactions')}><TransactionTable rows={transactions} compact empty={<Empty icon={Wallet} title={t('no_transactions')} text={t('no_transactions_text')} />} /></Panel>}
        <Panel flush title={t('nav.documents')} action={manages && <Button small icon={Upload} onClick={() => setForm('document')}>{t('upload')}</Button>}><DocumentTable compact rows={documents} empty={<Empty icon={FileText} title={t('no_documents')} text={t('no_documents_text')} />} /></Panel>
      </div>
      {form === 'company' && <CompanyForm company={company} onClose={close} />}
      {form === 'project' && <ProjectForm companyId={company.id} onClose={close} />}
      {form === 'transaction' && <TransactionForm companyId={company.id} onClose={close} />}
      {form === 'document' && <DocumentForm companyId={company.id} onClose={close} />}
    </>
  );
}
