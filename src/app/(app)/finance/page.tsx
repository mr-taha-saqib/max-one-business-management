'use client';

import { Plus, ShieldAlert, Wallet } from 'lucide-react';
import { useState } from 'react';
import { CashFlowChart, CategoryBars } from '@/components/charts';
import { TransactionForm } from '@/components/forms';
import { StatStrip } from '@/components/stats';
import { TransactionTable } from '@/components/transactions-table';
import { Button, Empty, PageHeader, Panel } from '@/components/ui/basics';
import { ExportButtons, Filters, FilterSelect, NoMatches, SearchBox } from '@/components/ui/table';
import { addDays, daysBetween, today } from '@/lib/dates';
import { useI18n, type MessageKey } from '@/lib/i18n';
import { byCategory, inRange, monthly, totals } from '@/lib/metrics';
import { seesFinance } from '@/lib/permissions';
import { useData, useMe } from '@/lib/store';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '@/lib/types';

export default function FinancePage() {
  const { t, f } = useI18n();
  const me = useMe();
  const data = useData();
  const ref = today();
  const start = { q: '', kind: '', category: '', company: '', from: addDays(ref, -89), to: ref };
  const [filter, setFilter] = useState(start);
  const [creating, setCreating] = useState(false);
  const by = (k: keyof typeof start) => (v: string) => setFilter({ ...filter, [k]: v });
  if (!seesFinance(me)) return <div className="panel"><Empty icon={ShieldAlert} title={t('managers_only')} text={t('managers_only_text')} /></div>;

  const company = (id: string) => data.companies.find((c) => c.id === id)?.name ?? '';
  const project = (id: string | null) => data.projects.find((p) => p.id === id)?.name ?? '';
  const category = (c: string) => t(`category.${c}` as MessageKey);
  const scoped = data.transactions.filter((x) =>
    (!filter.company || x.company_id === filter.company) && (!filter.kind || x.kind === filter.kind) && (!filter.category || x.category === filter.category) &&
    (!filter.q || `${x.counterparty} ${x.description} ${project(x.project_id)}`.toLowerCase().includes(filter.q.toLowerCase())));
  const from = filter.from || '0000-01-01';
  const to = filter.to || '9999-12-31';
  const rows = inRange(scoped, from, to);
  const now = totals(rows);
  const length = filter.from && filter.to ? daysBetween(filter.from, filter.to) + 1 : 0;
  const before = length > 0 ? totals(inRange(scoped, addDays(filter.from, -length), addDays(filter.from, -1))) : null;
  const perCompany = data.companies.map((c) => ({ c, ...totals(rows.filter((x) => x.company_id === c.id)) })).filter((x) => x.income || x.expense).sort((a, b) => b.net - a.net);
  return (
    <>
      <PageHeader title={t('nav.finance')} lead={t('finance_lead')}>
        <ExportButtons name="finance" headers={[t('date'), t('type'), t('category'), t('company'), t('project'), t('counterparty'), t('description'), t('amount')]}
          rows={() => [...rows].sort((a, b) => b.occurred_on.localeCompare(a.occurred_on)).map((x) => [x.occurred_on, t(x.kind), category(x.category), company(x.company_id), project(x.project_id), x.counterparty, x.description, x.kind === 'income' ? x.amount : -x.amount])} />
        <Button icon={Plus} variant="primary" onClick={() => setCreating(true)}>{t('new_transaction')}</Button>
      </PageHeader>
      <Filters>
        <SearchBox value={filter.q} onChange={by('q')} placeholder={t('search_transactions')} />
        <FilterSelect label={t('company')} all={t('all_companies')} value={filter.company} onChange={by('company')} options={data.companies.map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect label={t('type')} all={t('all_types')} value={filter.kind} onChange={(kind) => setFilter({ ...filter, kind, category: '' })} options={[{ value: 'income', label: t('income') }, { value: 'expense', label: t('expense') }]} />
        <FilterSelect label={t('category')} all={t('all_categories')} value={filter.category} onChange={by('category')} options={[...(filter.kind !== 'expense' ? INCOME_CATEGORIES : []), ...(filter.kind !== 'income' ? EXPENSE_CATEGORIES : [])].map((c) => ({ value: c, label: category(c) }))} />
        <div className="flex items-center gap-2 text-sm text-muted"><label className="flex items-center gap-2">{t('from')}<input type="date" className="control w-38" value={filter.from} max={filter.to} onChange={(e) => by('from')(e.target.value)} /></label><label className="flex items-center gap-2">{t('to')}<input type="date" className="control w-38" value={filter.to} min={filter.from} onChange={(e) => by('to')(e.target.value)} /></label></div>
      </Filters>
      <div className="space-y-5">
        <StatStrip items={[
          { label: t('revenue'), value: f.money(now.income), ...(before ? { now: now.income, before: before.income } : {}) },
          { label: t('expenses'), value: f.money(now.expense), ...(before ? { now: now.expense, before: before.expense } : {}), goodWhenUp: false },
          { label: t('net_result'), value: f.money(now.net), ...(before ? { now: now.net, before: before.net } : {}), alert: now.net < 0 },
          { label: t('transactions'), value: String(rows.length) },
        ]} />
        <div className="grid items-start gap-5 xl:grid-cols-[1.7fr_1fr]">
          <Panel title={t('cash_flow_12')}><CashFlowChart data={monthly(scoped, 12, ref)} /></Panel>
          <Panel title={t(filter.kind === 'income' ? 'income_by_category' : 'expenses_by_category')}>
            {(filter.kind === 'income' ? now.income : now.expense) > 0 ? <CategoryBars data={byCategory(rows, filter.kind === 'income' ? 'income' : 'expense', 8)} color={filter.kind === 'income' ? 'var(--income)' : 'var(--expense)'} /> : <p className="text-muted">{t('nothing_in_period')}</p>}
          </Panel>
        </div>
        {perCompany.length > 1 && (
          <Panel flush title={t('result_by_company')}>
            <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr className="border-b border-line text-sm text-muted"><th className="py-2 pr-3 pl-5 font-medium">{t('company')}</th><th className="px-3 text-right font-medium max-sm:hidden">{t('revenue')}</th><th className="px-3 text-right font-medium max-sm:hidden">{t('expenses')}</th><th className="pr-5 pl-3 text-right font-medium">{t('net_result')}</th></tr></thead>
              <tbody>{perCompany.map((x) => <tr key={x.c.id} className="border-b border-line last:border-0"><td className="py-3 pr-3 pl-5">{x.c.name}</td><td className="px-3 text-right max-sm:hidden">{f.money(x.income)}</td><td className="px-3 text-right max-sm:hidden">{f.money(x.expense)}</td><td className={x.net < 0 ? 'pr-5 pl-3 text-right font-medium text-bad' : 'pr-5 pl-3 text-right font-medium'}>{f.money(x.net)}</td></tr>)}</tbody></table></div>
          </Panel>
        )}
        <Panel flush title={t('transactions')}><TransactionTable rows={rows} empty={data.transactions.length ? <NoMatches onReset={() => setFilter({ ...start, from: '', to: '' })} /> : <Empty icon={Wallet} title={t('no_transactions')} text={t('no_transactions_text')} />} /></Panel>
      </div>
      {creating && <TransactionForm onClose={() => setCreating(false)} />}
    </>
  );
}
