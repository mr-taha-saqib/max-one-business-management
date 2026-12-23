'use client';

import { ArrowDownLeft, ArrowUpRight, Pencil, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useI18n, type MessageKey } from '@/lib/i18n';
import { remove, useData } from '@/lib/store';
import type { Transaction } from '@/lib/types';
import { TransactionForm } from './forms';
import { AppLink, cx, IconButton } from './ui/basics';
import { confirm, run } from './ui/feedback';
import { DataTable, type Column } from './ui/table';

export function TransactionTable({ rows, empty, compact }: { rows: Transaction[]; empty: ReactNode; compact?: boolean }) {
  const { t, f } = useI18n();
  const data = useData();
  const [editing, setEditing] = useState<Transaction | null>(null);
  const company = (x: Transaction) => data.companies.find((c) => c.id === x.company_id)?.name ?? '';
  const project = (x: Transaction) => data.projects.find((p) => p.id === x.project_id);
  const category = (x: Transaction) => t(`category.${x.category}` as MessageKey);
  async function removeRow(x: Transaction) {
    if (await confirm({ title: t('delete_transaction'), text: t('delete_text', { name: `${x.counterparty || category(x)}, ${f.exact(x.amount)}` }), action: t('delete') })) void run(() => remove('transactions', x.id), 'deleted');
  }
  const columns: Column<Transaction>[] = [
    { key: 'date', label: t('date'), sort: (x) => x.occurred_on, cell: (x) => <span className="whitespace-nowrap">{f.date(x.occurred_on)}</span>, from: 'sm' },
    {
      key: 'what', label: t('description'), sort: (x) => x.counterparty,
      cell: (x) => (
        <div className="flex items-center gap-3">
          <span className={cx('flex size-8 shrink-0 items-center justify-center rounded-lg', x.kind === 'income' ? 'bg-good-soft text-good' : 'bg-warn-soft text-warn')} title={t(x.kind)}>{x.kind === 'income' ? <ArrowDownLeft size={17} aria-hidden /> : <ArrowUpRight size={17} aria-hidden />}<span className="sr-only">{t(x.kind)}</span></span>
          <span className="min-w-0"><span className="block">{x.counterparty || x.description || category(x)}</span>{x.counterparty && x.description && <span className="block text-sm text-muted">{x.description}</span>}<span className="block text-sm text-muted sm:hidden">{f.date(x.occurred_on)}</span></span>
        </div>
      ),
    },
    { key: 'category', label: t('category'), sort: category, cell: category, from: 'md' },
    ...(compact ? [] : [
      { key: 'company', label: t('company'), sort: company, cell: company, from: 'lg' as const },
      { key: 'project', label: t('project'), sort: (x: Transaction) => project(x)?.name ?? '', from: 'xl' as const, cell: (x: Transaction) => { const p = project(x); return p ? <AppLink href={`/project?id=${p.id}`} className="hover:text-brand hover:underline">{p.name}</AppLink> : <span className="text-muted">–</span>; } },
    ]),
    { key: 'amount', label: t('amount'), right: true, sort: (x) => (x.kind === 'income' ? x.amount : -x.amount), cell: (x) => <span className="font-medium">{x.kind === 'income' ? '+' : '−'}{f.exact(x.amount)}</span> },
    {
      key: 'actions', label: '', right: true, from: 'sm',
      cell: (x) => <span className="inline-flex"><IconButton icon={Pencil} label={t('edit_named', { name: x.counterparty || category(x) })} onClick={() => setEditing(x)} /><IconButton icon={Trash2} label={t('delete_named', { name: x.counterparty || category(x) })} onClick={() => void removeRow(x)} /></span>,
    },
  ];
  return <><DataTable label={t('transactions')} rows={rows} columns={columns} initialSort={{ key: 'date', desc: true }} empty={empty} onRow={setEditing} />{editing && <TransactionForm transaction={editing} onClose={() => setEditing(null)} onDelete={() => { setEditing(null); void removeRow(editing); }} />}</>;
}
