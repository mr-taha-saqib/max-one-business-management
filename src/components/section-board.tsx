'use client';

import { FolderKanban, TrendingDown, TrendingUp } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { today } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import { change, monthly, sectionStats, type Totals } from '@/lib/metrics';
import { seesFinance } from '@/lib/permissions';
import { useMe } from '@/lib/store';
import type { Dataset } from '@/lib/types';
import { SECTION_ICONS, useSectionName } from './labels';
import { AppLink, cx } from './ui/basics';

/** Net result of the last twelve months. Bars below the line are months with a loss. */
function NetBars({ data }: { data: Dataset }) {
  const { t, f } = useI18n();
  const rows = monthly(data.transactions, 12, today()).map((r) => ({ month: r.month, net: r.income - r.expense }));
  const [picked, setPicked] = useState<number | null>(null);
  const top = Math.max(1, ...rows.map((r) => r.net));
  const low = Math.min(0, ...rows.map((r) => r.net));
  const zero = (top / (top - low)) * 100;
  const shown = rows[picked ?? rows.length - 1]!;
  return (
    <figure className="flex min-w-0 flex-col">
      <figcaption className="flex items-baseline justify-between gap-4 text-sm text-nav-ink">
        <span>{t('net_by_month')}</span>
        <span className="text-right"><span className="max-sm:hidden">{f.monthYear(shown.month)} </span><b className="font-semibold text-white">{f.compactMoney(shown.net)}</b></span>
      </figcaption>
      <ul className="relative mt-4 flex h-36 gap-1.5 sm:gap-2.5" onMouseLeave={() => setPicked(null)}>
        <li aria-hidden className="absolute inset-x-0 h-px bg-white/20" style={{ top: `${zero}%` }} />
        {rows.map((r, i) => {
          const height = (Math.abs(r.net) / (top - low)) * 100;
          const active = i === (picked ?? rows.length - 1);
          return (
            <li key={r.month} className="relative flex-1" onMouseEnter={() => setPicked(i)}>
              <span className="sr-only">{f.monthYear(r.month)}: {f.money(r.net)}</span>
              <span aria-hidden className={cx('absolute inset-x-0 mx-auto max-w-7 transition-colors', r.net >= 0 ? 'origin-bottom rounded-t-[5px]' : 'origin-top rounded-b-[5px]', active ? 'bg-saffron' : 'bg-[#3f9f81]')}
                style={{ height: `${Math.max(height, 1)}%`, animation: `grow 0.5s ${i * 25}ms cubic-bezier(0.2, 0.8, 0.2, 1) backwards`, ...(r.net >= 0 ? { bottom: `${100 - zero}%` } : { top: `${zero}%` }) }} />
            </li>
          );
        })}
      </ul>
      <div aria-hidden className="mt-2 flex gap-1.5 text-center text-[13px] text-nav-ink sm:gap-2.5">{rows.map((r, i) => <span key={r.month} className={cx('flex-1', i % 2 === 0 && 'max-sm:invisible')}>{f.month(r.month).slice(0, 3)}</span>)}</div>
    </figure>
  );
}

function SectionMeters({ data, days }: { data: Dataset; days: number }) {
  const { t, f } = useI18n();
  const me = useMe();
  const name = useSectionName();
  const finance = seesFinance(me);
  const list = [...data.sections].sort((a, b) => a.position - b.position)
    .map((s) => ({ s, x: sectionStats(data, s.id, today(), days) }))
    .filter(({ x }) => finance || x.projects.length > 0);
  return (
    <section aria-label={t(finance ? 'eight_sections' : 'sections')} className="border-t border-white/12 px-3 pt-4 pb-3 sm:px-4">
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 px-3">
        <h2 className="text-base">{t(finance ? 'eight_sections' : 'sections')}</h2>
        <p className="text-sm text-nav-ink">{t(finance ? 'board_legend_finance' : 'board_legend')}</p>
      </header>
      <ul className="mt-2 grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8">
        {list.map(({ s, x }) => {
          const Icon = SECTION_ICONS[s.slug] ?? FolderKanban;
          const some = x.projects.length > 0;
          return (
            <li key={s.id} className="min-w-0">
              <AppLink href={`/section?s=${s.slug}`} className="flex h-full gap-3 rounded-xl p-3 transition-colors xl:gap-2.5 xl:px-2.5 2xl:gap-3 2xl:px-3 hover:bg-white/8 focus-visible:outline-saffron">
                <span aria-hidden className="relative h-21 w-2 shrink-0 overflow-hidden rounded-full bg-white/14">
                  <span className={cx('absolute inset-x-0 bottom-0 origin-bottom rounded-full transition-[height] duration-700', x.overdue ? 'bg-saffron' : 'bg-[#5fd0ab]')} style={{ height: `${x.progress}%`, animation: 'grow 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) backwards' }} />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="flex items-center gap-1.5 text-sm text-nav-ink"><Icon size={15} className="shrink-0 xl:hidden 2xl:block" aria-hidden /><span className="truncate">{name(s)}</span></span>
                  <span className="text-2xl leading-tight font-semibold tracking-tight">{some ? `${x.progress}%` : '–'}</span>
                  <span className="mt-auto truncate text-[13px] text-nav-ink">{!some ? t('no_projects_here') : finance ? f.compactMoney(x.net) : t('active_count', { count: x.active })}</span>
                  <span className={cx('truncate text-[13px]', x.overdue ? 'font-medium text-saffron' : 'text-nav-ink/80')}>{x.overdue ? t('late_count', { count: x.overdue }) : some && finance ? t('active_count', { count: x.active }) : '\u00a0'}</span>
                </span>
              </AppLink>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const Shell = ({ children }: { children: ReactNode }) => <div className="overflow-hidden rounded-3xl bg-nav text-white shadow-panel">{children}</div>;

/** The one loud element of the dashboard: the result of the group and its eight sections. */
export function GroupResult({ data, days, period, current, previous }: { data: Dataset; days: number; period: string; current: Totals; previous: Totals }) {
  const { t, f } = useI18n();
  const delta = change(current.net, previous.net);
  const share = current.income > 0 ? Math.round((current.expense / current.income) * 100) : null;
  const Trend = (delta ?? 0) >= 0 ? TrendingUp : TrendingDown;
  const parts = [[t('revenue'), current.income, change(current.income, previous.income)], [t('expenses'), current.expense, change(current.expense, previous.expense)]] as const;
  return (
    <Shell>
      <div className="grid gap-x-14 gap-y-8 p-6 sm:p-7 sm:px-8 lg:grid-cols-[1fr_1.15fr]">
        <div>
          <p className="text-nav-ink">{t('net_result_period', { period })}</p>
          <p className="mt-1 text-5xl leading-none font-semibold tracking-[-0.04em] whitespace-nowrap sm:text-6xl">{f.compactMoney(current.net)}</p>
          {delta !== null && <p className="mt-3 flex items-center gap-1.5 text-sm text-nav-ink"><Trend size={16} className={delta >= 0 ? 'text-[#5fd0ab]' : 'text-saffron'} aria-hidden /><b className={cx('font-semibold', delta >= 0 ? 'text-[#5fd0ab]' : 'text-saffron')}>{f.percent(delta)}</b>{t('vs_previous')}</p>}
          <dl className="mt-6 grid max-w-md grid-cols-2 gap-6">
            {parts.map(([label, value, d]) => <div key={label}><dt className="text-sm text-nav-ink">{label}</dt><dd className="text-xl font-semibold tracking-tight">{f.compactMoney(value)}{d !== null && <span className="ml-2 text-sm font-normal tracking-normal text-nav-ink">{f.percent(d)}</span>}</dd></div>)}
          </dl>
          {share !== null && <div className="mt-4 max-w-md">
            <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-[#5fd0ab]"><div className="h-full bg-[#346454]" style={{ width: `${Math.min(share, 100)}%` }} /></div>
            <p className="mt-2 text-sm text-nav-ink">{t('costs_share', { share })}</p>
          </div>}
        </div>
        <NetBars data={data} />
      </div>
      <SectionMeters data={data} days={days} />
    </Shell>
  );
}

/** Employees see their own work instead of money. */
export function MyWork({ data, open, late, done }: { data: Dataset; open: number; late: number; done: number }) {
  const { t } = useI18n();
  const facts = [[t('my_late_tasks'), late, late > 0], [t('my_done_tasks'), done, false], [t('active_projects'), data.projects.filter((p) => p.status === 'active').length, false]] as const;
  return (
    <Shell>
      <div className="flex flex-wrap items-end gap-x-16 gap-y-7 p-6 sm:p-8">
        <div><p className="text-nav-ink">{t('my_open_tasks')}</p><p className="mt-1 text-6xl leading-none font-semibold tracking-[-0.04em]">{open}</p></div>
        <dl className="flex flex-wrap gap-x-12 gap-y-4">{facts.map(([label, value, alert]) => <div key={label}><dt className="text-sm text-nav-ink">{label}</dt><dd className={cx('text-2xl font-semibold tracking-tight', alert && 'text-saffron')}>{value}</dd></div>)}</dl>
      </div>
      <SectionMeters data={data} days={90} />
    </Shell>
  );
}
