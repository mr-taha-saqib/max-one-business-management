'use client';

import { Building2, Plus } from 'lucide-react';
import { useState } from 'react';
import { CompanyForm } from '@/components/forms';
import { AppLink, Button, cx, Empty, Monogram, PageHeader } from '@/components/ui/basics';
import { Filters, NoMatches, SearchBox } from '@/components/ui/table';
import { today } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import { comparePeriods, monthly } from '@/lib/metrics';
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
            const own = data.transactions.filter((x) => x.company_id === c.id);
            const { current } = comparePeriods(own, 90, today());
            const months = monthly(own, 12, today()).map((m) => m.income);
            const peak = Math.max(1, ...months);
            const facts = [
              ...(managesCompany(me, c.id) ? [[t('revenue_90'), f.compactMoney(current.income)], [t('net_90'), f.compactMoney(current.net)]] : []),
              [t('active_projects'), data.projects.filter((p) => p.company_id === c.id && p.status === 'active').length], [t('people'), data.profiles.filter((p) => p.active && p.company_ids.includes(c.id)).length],
            ];
            return (
              <li key={c.id}>
                <AppLink href={`/company?id=${c.id}`} className="panel flex h-full flex-col p-5 transition hover:-translate-y-px hover:shadow-lg">
                  <span className="flex items-center gap-3.5"><Monogram name={c.name} size={46} /><span className="min-w-0"><span className="block truncate text-lg leading-snug font-semibold tracking-tight">{c.name}</span><span className="block truncate text-sm text-muted">{[c.industry, c.city].filter(Boolean).join(', ')}</span></span></span>
                  {managesCompany(me, c.id) && <span className="mt-5 block"><span className="flex h-14 items-end gap-1" aria-hidden>{months.map((m, i) => <span key={i} className={cx('flex-1 rounded-t-[3px]', i === 11 ? 'bg-brand' : 'bg-brand/25')} style={{ height: `${Math.max(3, (m / peak) * 100)}%` }} />)}</span><span className="mt-1.5 block text-[13px] text-muted">{t('revenue_12')}</span></span>}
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
