'use client';

import { useState } from 'react';
import { ActivityList } from '@/components/lists';
import { Button, PageHeader } from '@/components/ui/basics';
import { Filters, FilterSelect, NoMatches } from '@/components/ui/table';
import { useI18n } from '@/lib/i18n';
import { useData } from '@/lib/store';

export default function ActivityPage() {
  const { t } = useI18n();
  const data = useData();
  const [who, setWho] = useState('');
  const [company, setCompany] = useState('');
  const [limit, setLimit] = useState(30);
  const rows = data.activity.filter((a) => (!who || a.actor_id === who) && (!company || a.company_id === company)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  return (
    <>
      <PageHeader title={t('activity')} lead={t('activity_lead')} />
      <Filters>
        <FilterSelect label={t('people')} all={t('everyone')} value={who} onChange={setWho} options={data.profiles.map((p) => ({ value: p.id, label: p.full_name }))} />
        <FilterSelect label={t('company')} all={t('all_companies')} value={company} onChange={setCompany} options={data.companies.map((c) => ({ value: c.id, label: c.name }))} />
      </Filters>
      <div className="panel max-w-4xl">
        {rows.length || !data.activity.length ? <ActivityList items={rows.slice(0, limit)} /> : <NoMatches onReset={() => { setWho(''); setCompany(''); }} />}
        {rows.length > limit && <div className="border-t border-line p-3 text-center"><Button small onClick={() => setLimit(limit + 50)}>{t('show_more')}</Button></div>}
      </div>
    </>
  );
}
