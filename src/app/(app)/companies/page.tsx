'use client';

import { Building2, MapPin, Plus } from 'lucide-react';
import { useState } from 'react';
import { CompanyForm } from '@/components/forms';
import { AppLink, Button, Empty, PageHeader } from '@/components/ui/basics';
import { Filters, NoMatches, SearchBox } from '@/components/ui/table';
import { today } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import { comparePeriods } from '@/lib/metrics';
import { isAdmin, managesCompany } from '@/lib/permissions';
import { useData, useMe } from '@/lib/store';

export default function CompaniesPage() {
  const { t, f } = useI18n();
  const me = useMe();
  const data = useData();
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const rows = data.companies.filter((c) => `${c.name} ${c.legal_name} ${c.city} ${c.industry} ${c.tax_id}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <PageHeader title={t('nav.companies')} lead={t('companies_lead')}>{isAdmin(me) && <Button icon={Plus} variant="primary" onClick={() => setCreating(true)}>{t('new_company')}</Button>}</PageHeader>
      <Filters><SearchBox value={q} onChange={setQ} placeholder={t('search_companies')} /></Filters>
      {rows.length ? (
        <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((c) => {
            const { current } = comparePeriods(data.transactions.filter((x) => x.company_id === c.id), 90, today());
            const facts = [
              ...(managesCompany(me, c.id) ? [[t('revenue_90'), f.compactMoney(current.income)], [t('net_90'), f.compactMoney(current.net)]] : []),
              [t('active_projects'), data.projects.filter((p) => p.company_id === c.id && p.status === 'active').length], [t('people'), data.profiles.filter((p) => p.active && p.company_ids.includes(c.id)).length],
            ];
            return (
              <li key={c.id}>
                <AppLink href={`/company?id=${c.id}`} className="panel flex h-full flex-col p-5 transition-colors hover:border-brand">
                  <span className="text-lg leading-snug font-semibold tracking-tight">{c.name}</span>
                  <span className="mt-0.5 text-muted">{c.industry}</span>
                  <span className="mt-2 flex items-center gap-1.5 text-sm text-muted">{c.city && <><MapPin size={15} aria-hidden />{c.city}</>}</span>
                  <dl className="mt-auto grid grid-cols-2 gap-x-4 gap-y-3 pt-5">{facts.map(([k, v]) => <div key={String(k)}><dt className="text-sm text-muted">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
                </AppLink>
              </li>
            );
          })}
        </ul>
      ) : <div className="panel">{data.companies.length ? <NoMatches onReset={() => setQ('')} /> : <Empty icon={Building2} title={t('no_companies')} text={t(isAdmin(me) ? 'no_companies_text' : 'no_companies_employee')} />}</div>}
      {creating && <CompanyForm onClose={() => setCreating(false)} />}
    </>
  );
}
