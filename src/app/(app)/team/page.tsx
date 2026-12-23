'use client';

import { Crown, Pencil, UserPlus, Users } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { PersonForm } from '@/components/forms';
import { overdueTasks } from '@/components/lists';
import { Avatar, Badge, Button, Empty, IconButton, PageHeader } from '@/components/ui/basics';
import { DataTable, ExportButtons, Filters, FilterSelect, NoMatches, SearchBox, type Column } from '@/components/ui/table';
import { IS_DEMO } from '@/lib/config';
import { useI18n } from '@/lib/i18n';
import { isAdmin } from '@/lib/permissions';
import { useData, useMe } from '@/lib/store';
import type { Profile } from '@/lib/types';

function Team({ initialQuery }: { initialQuery: string }) {
  const { t } = useI18n();
  const me = useMe();
  const data = useData();
  const admin = isAdmin(me);
  const [filter, setFilter] = useState({ q: initialQuery, role: '', company: '' });
  const [form, setForm] = useState<Profile | 'new' | null>(null);
  const names = (p: Profile) => data.companies.filter((c) => p.company_ids.includes(c.id)).map((c) => c.name).join(', ');
  const open = (p: Profile) => data.tasks.filter((x) => x.assignee_id === p.id && x.status !== 'done');
  const rows = data.profiles.filter((p) => (admin || p.active) && `${p.full_name} ${p.email} ${p.title}`.toLowerCase().includes(filter.q.toLowerCase()) && (!filter.role || p.role === filter.role) && (!filter.company || p.company_ids.includes(filter.company)));
  const columns: Column<Profile>[] = [
    { key: 'name', label: t('full_name'), sort: (p) => p.full_name, cell: (p) => <span className="flex items-center gap-3"><Avatar name={p.full_name} size={36} /><span className="min-w-0"><span className="block font-medium">{p.full_name}{p.id === me?.id && <span className="font-normal text-muted"> ({t('you')})</span>}</span><span className="block text-sm text-muted">{p.title}</span><span className="block text-sm sm:hidden">{t(`role.${p.role}`)}{!p.active && `, ${t('no_access_badge')}`}</span></span></span> },
    { key: 'role', label: t('role'), from: 'sm', sort: (p) => p.role, cell: (p) => <span className="flex flex-wrap gap-1.5"><Badge tone={p.role === 'admin' ? 'good' : p.role === 'manager' ? 'info' : 'neutral'} icon={p.role === 'admin' ? Crown : undefined}>{t(`role.${p.role}`)}</Badge>{!p.active && <Badge tone="bad">{t('no_access_badge')}</Badge>}{!IS_DEMO && p.active && !p.user_id && <Badge tone="warn">{t('not_joined')}</Badge>}</span> },
    { key: 'companies', label: t('companies'), sort: names, cell: (p) => <span className="text-sm">{names(p) || '–'}</span>, from: 'lg' },
    { key: 'contact', label: t('contact'), from: 'xl', cell: (p) => <span className="text-sm"><a href={`mailto:${p.email}`} className="hover:text-brand hover:underline">{p.email}</a>{p.phone && <a href={`tel:${p.phone.replace(/\s/g, '')}`} className="block text-muted hover:text-brand hover:underline">{p.phone}</a>}</span> },
    { key: 'open', label: t('open_tasks'), right: true, from: 'sm', sort: (p) => open(p).length, cell: (p) => { const late = overdueTasks(open(p)).length; return <span>{open(p).length}{late > 0 && <span className="block text-sm text-bad">{t('late_count', { count: late })}</span>}</span>; } },
    { key: 'actions', label: '', right: true, cell: (p) => (admin || p.id === me?.id) && <IconButton icon={Pencil} label={t('edit_named', { name: p.full_name })} onClick={() => setForm(p)} /> },
  ];
  return (
    <>
      <PageHeader title={t('nav.team')} lead={t(admin ? 'team_lead_admin' : 'team_lead')}>{admin && <Button icon={UserPlus} variant="primary" onClick={() => setForm('new')}>{t('new_person')}</Button>}</PageHeader>
      <Filters>
        <SearchBox value={filter.q} onChange={(q) => setFilter({ ...filter, q })} placeholder={t('search_people')} />
        <FilterSelect label={t('role')} all={t('all_roles')} value={filter.role} onChange={(role) => setFilter({ ...filter, role })} options={(['admin', 'manager', 'employee'] as const).map((r) => ({ value: r, label: t(`role.${r}`) }))} />
        <FilterSelect label={t('company')} all={t('all_companies')} value={filter.company} onChange={(company) => setFilter({ ...filter, company })} options={data.companies.map((c) => ({ value: c.id, label: c.name }))} />
        <div className="ml-auto"><ExportButtons name="team" headers={[t('full_name'), t('job_title'), t('role'), t('companies'), t('email'), t('phone'), t('open_tasks')]} rows={() => rows.map((p) => [p.full_name, p.title, t(`role.${p.role}`), names(p), p.email, p.phone, open(p).length])} /></div>
      </Filters>
      <div className="panel"><DataTable label={t('nav.team')} rows={rows} columns={columns} initialSort={{ key: 'name' }} empty={data.profiles.length ? <NoMatches onReset={() => setFilter({ q: '', role: '', company: '' })} /> : <Empty icon={Users} title={t('no_people')} />} /></div>
      {form && <PersonForm person={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}
    </>
  );
}

export default function TeamPage() {
  const q = useSearchParams().get('q') ?? '';
  return <Team key={q} initialQuery={q} />;
}
