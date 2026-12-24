'use client';

import { ChevronRight, CircleCheck, type LucideIcon } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { AppLink, cx } from './ui/basics';

export interface AttentionItem { label: string; count: number; href: string; icon: LucideIcon; urgent?: boolean }

/** What is waiting for this person. Every number opens the list behind it. */
export function Attention({ items }: { items: AttentionItem[] }) {
  const { t } = useI18n();
  return (
    <section aria-label={t('needs_attention')}>
      <h2 className="mb-3 text-[17px]">{t('needs_attention')}</h2>
      <ul className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {items.map((i) => {
          const Icon = i.count ? i.icon : CircleCheck;
          return (
            <li key={i.label}>
              <AppLink href={i.href} className="panel group flex h-full items-center gap-3.5 p-3.5 transition hover:-translate-y-px hover:shadow-lg sm:p-4">
                <span className={cx('flex size-11 shrink-0 items-center justify-center rounded-xl max-sm:hidden', !i.count ? 'bg-good-soft text-good' : i.urgent ? 'bg-bad-soft text-bad' : 'bg-warn-soft text-warn')}><Icon size={20} aria-hidden /></span>
                <span className="min-w-0 flex-1"><span className="block text-2xl leading-tight font-semibold tracking-tight">{i.count}</span><span className="block text-sm text-muted">{i.label}</span></span>
                <ChevronRight size={18} className="shrink-0 text-muted transition group-hover:translate-x-0.5 max-sm:hidden" aria-hidden />
              </AppLink>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
