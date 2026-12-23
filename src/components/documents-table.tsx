'use client';

import { Download, FileText, Pencil, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { daysBetween, today } from '@/lib/dates';
import { download } from '@/lib/export';
import { useI18n } from '@/lib/i18n';
import { managesCompany } from '@/lib/permissions';
import { readDocument, remove, useData, useMe } from '@/lib/store';
import type { DocumentRow } from '@/lib/types';
import { DocumentForm } from './forms';
import { Badge, IconButton } from './ui/basics';
import { confirm, run, toast } from './ui/feedback';
import { DataTable, type Column } from './ui/table';

export function DocumentTable({ rows, empty, compact }: { rows: DocumentRow[]; empty: ReactNode; compact?: boolean }) {
  const { t, f } = useI18n();
  const me = useMe();
  const data = useData();
  const [editing, setEditing] = useState<DocumentRow | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const company = (d: DocumentRow) => data.companies.find((c) => c.id === d.company_id)?.name ?? '';
  async function get(d: DocumentRow) {
    setBusy(d.id);
    try {
      const blob = await readDocument(d);
      const extension = /\.[^./]+$/.exec(d.storage_path)?.[0] ?? '';
      download(blob, d.name.toLowerCase().endsWith(extension.toLowerCase()) ? d.name : d.name + extension);
    } catch { toast('error.download', 'bad'); }
    setBusy(null);
  }
  const expiry = (d: DocumentRow) => {
    if (!d.expires_on) return <span className="text-muted">{t('no_expiry')}</span>;
    const days = daysBetween(today(), d.expires_on);
    return <span className="inline-flex flex-wrap items-center gap-2 whitespace-nowrap">{f.date(d.expires_on)}{days < 0 ? <Badge tone="bad">{t('expired')}</Badge> : days <= 30 ? <Badge tone="warn">{t('expires_soon')}</Badge> : null}</span>;
  };
  const columns: Column<DocumentRow>[] = [
    { key: 'name', label: t('document_name'), sort: (d) => d.name, cell: (d) => <span className="flex items-center gap-3"><FileText size={19} className="shrink-0 text-muted" aria-hidden /><span className="min-w-0"><button type="button" className="text-left font-medium wrap-anywhere hover:text-brand hover:underline" onClick={() => void get(d)}>{d.name}</button><span className="block text-sm text-muted">{t(`document.${d.kind}`)}{d.size > 0 && `, ${f.size(d.size)}`}</span></span></span> },
    ...(compact ? [] : [
      { key: 'company', label: t('company'), sort: company, cell: company, from: 'md' as const },
      { key: 'project', label: t('project'), sort: (d: DocumentRow) => data.projects.find((p) => p.id === d.project_id)?.name ?? '', cell: (d: DocumentRow) => data.projects.find((p) => p.id === d.project_id)?.name ?? '–', from: 'xl' as const },
    ]),
    { key: 'expires', label: t('expires_on'), sort: (d) => d.expires_on ?? '9999', cell: expiry, from: 'sm' },
    { key: 'added', label: t('added_on'), sort: (d) => d.created_at, cell: (d) => <span className="whitespace-nowrap">{f.date(d.created_at)}</span>, from: 'lg' },
    {
      key: 'actions', label: '', right: true,
      cell: (d) => (
        <span className="inline-flex">
          <IconButton icon={Download} label={t('download_named', { name: d.name })} disabled={busy === d.id} onClick={() => void get(d)} />
          {managesCompany(me, d.company_id) && <span className="inline-flex"><IconButton icon={Pencil} label={t('edit_named', { name: d.name })} onClick={() => setEditing(d)} />
            <IconButton icon={Trash2} label={t('delete_named', { name: d.name })} onClick={async () => { if (await confirm({ title: t('delete_document'), text: t('delete_text', { name: d.name }), action: t('delete') })) void run(() => remove('documents', d.id), 'deleted'); }} /></span>}
        </span>
      ),
    },
  ];
  return <><DataTable label={t('nav.documents')} rows={rows} columns={columns} initialSort={{ key: 'added', desc: true }} empty={empty} />{editing && <DocumentForm document={editing} onClose={() => setEditing(null)} />}</>;
}
