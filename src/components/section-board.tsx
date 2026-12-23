'use client';

import { FolderKanban } from 'lucide-react';
import { today } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import { sectionStats } from '@/lib/metrics';
import { seesFinance } from '@/lib/permissions';
import { useMe } from '@/lib/store';
import type { Dataset } from '@/lib/types';
import { SECTION_ICONS, useSectionName } from './labels';
import { AppLink } from './ui/basics';

/** The eight sections side by side. The fill level is the average progress of running projects. */
export function SectionBoard({ data, days }: { data: Dataset; days: number }) {
  const { t, f } = useI18n();
  const me = useMe();
  const name = useSectionName();
  const finance = seesFinance(me);
  const ref = today();
  return (
    <section aria-label={t('eight_sections')} className="rounded-2xl bg-nav p-4 text-white sm:p-5">
      <header className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-base">{t('eight_sections')}</h2>
        <p className="text-sm text-nav-ink">{t(finance ? 'board_legend_finance' : 'board_legend')}</p>
      </header>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-4 xl:grid-cols-8">
        {[...data.sections].sort((a, b) => a.position - b.position).map((s) => {
          const x = sectionStats(data, s.id, ref, days);
          const Icon = SECTION_ICONS[s.slug] ?? FolderKanban;
          return (
            <li key={s.id}>
              <AppLink href={`/section?s=${s.slug}`} className="group flex h-full gap-3 rounded-xl bg-white/7 p-3 transition-colors hover:bg-white/12 focus-visible:outline-saffron max-sm:items-center sm:flex-col">
                <span className="flex min-w-0 flex-1 items-center gap-3 sm:flex-none sm:flex-col sm:items-start sm:gap-2">
                  <Icon size={20} className="shrink-0" aria-hidden />
                  <span className="min-w-0 max-w-full">
                    <span className="block truncate font-medium">{name(s)}</span>
                    <span className="block text-[13px] text-white/80">{x.projects.length ? t('active_count', { count: x.active }) : t('no_projects_here')}</span>
                  </span>
                </span>
                <span aria-hidden className="relative block h-28 w-full overflow-hidden rounded-md bg-black/25 max-sm:hidden">
                  <span className="absolute inset-x-0 bottom-0 bg-[#2f8f72] transition-[height] duration-700" style={{ height: `${x.progress}%` }} />
                </span>
                <span className="text-right sm:text-left">
                  <span className="block text-xl leading-tight font-semibold sm:text-2xl">{x.projects.length ? `${x.progress}%` : '–'}</span>
                  {finance && x.projects.length > 0 && <span className="block text-[13px] whitespace-nowrap text-white/85">{f.compactMoney(x.net)}</span>}
                  {x.overdue > 0 && <span className="mt-1 inline-block rounded bg-saffron px-1.5 text-[13px] font-medium whitespace-nowrap text-[#12211c]">{t('late_count', { count: x.overdue })}</span>}
                </span>
              </AppLink>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
