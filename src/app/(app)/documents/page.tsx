'use client';

import { FileText, Upload } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { DocumentTable } from '@/components/documents-table';
import { DocumentForm } from '@/components/forms';
import { Button, Empty, PageHeader } from '@/components/ui/basics';
import { ExportButtons, Filters, FilterSelect, NoMatches, SearchBox } from '@/components/ui/table';
import { addDays, today } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import { seesFinance } from '@/lib/permissions';
import { useData, useMe } from '@/lib/store';
import { DOCUMENT_KINDS } from '@/lib/types';

function Documents({ initialQuery, initialExpiry }: { initialQuery: string; initialExpiry: string }) {
  const { t } = useI18n();
  const me = useMe();
  const data = useData();
  const [filter, setFilter] = useState({ q: initialQuery, kind: '', company: '', expiry: initialExpiry });
  const [uploading, setUploading] = useState(false);
  const by = (k: keyof typeof filter) => (v: string) => setFilter({ ...filter, [k]: v });
  const now = today();
  const soon = addDays(now, 30);
  const rows = data.documents.filter((d) => d.name.toLowerCase().includes(filter.q.toLowerCase()) && (!filter.kind || d.kind === filter.kind) && (!filter.company || d.company_id === filter.company) &&
    (!filter.expiry || (!!d.expires_on && (filter.expiry === 'attention' || (filter.expiry === 'expired' ? d.expires_on < now : d.expires_on >= now)) && (filter.expiry === 'expired' || d.expires_on <= soon))));
  return (
    <>
      <PageHeader title={t('nav.documents')} lead={t('documents_lead')}>{seesFinance(me) && <Button icon={Upload} variant="primary" onClick={() => setUploading(true)}>{t('upload_document')}</Button>}</PageHeader>
      <Filters>
        <SearchBox value={filter.q} onChange={by('q')} placeholder={t('search_documents')} />
        <FilterSelect label={t('type')} all={t('all_types')} value={filter.kind} onChange={by('kind')} options={DOCUMENT_KINDS.map((k) => ({ value: k, label: t(`document.${k}`) }))} />
        <FilterSelect label={t('company')} all={t('all_companies')} value={filter.company} onChange={by('company')} options={data.companies.map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect label={t('expires_on')} all={t('any_expiry')} value={filter.expiry} onChange={by('expiry')} options={[{ value: 'attention', label: t('expired_or_soon') }, { value: 'soon', label: t('expires_soon') }, { value: 'expired', label: t('expired') }]} />
        <div className="ml-auto"><ExportButtons name="documents" headers={[t('document_name'), t('type'), t('company'), t('project'), t('expires_on'), t('added_on')]} rows={() => rows.map((d) => [d.name, t(`document.${d.kind}`), data.companies.find((c) => c.id === d.company_id)?.name, data.projects.find((p) => p.id === d.project_id)?.name, d.expires_on, d.created_at.slice(0, 10)])} /></div>
      </Filters>
      <div className="panel"><DocumentTable rows={rows} empty={data.documents.length ? <NoMatches onReset={() => setFilter({ q: '', kind: '', company: '', expiry: '' })} /> : <Empty icon={FileText} title={t('no_documents')} text={t('no_documents_text')} />} /></div>
      {uploading && <DocumentForm onClose={() => setUploading(false)} />}
    </>
  );
}

export default function DocumentsPage() {
  const params = useSearchParams();
  const q = params.get('q') ?? '';
  const expiry = params.get('expiry') === 'attention' ? 'attention' : '';
  return <Documents key={q + expiry} initialQuery={q} initialExpiry={expiry} />;
}
