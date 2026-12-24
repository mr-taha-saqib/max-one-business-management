'use client';

import { TrendingDown, TrendingUp } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { change } from '@/lib/metrics';
import { cx } from './ui/basics';

export interface Stat { label: string; value: string; now?: number; before?: number; goodWhenUp?: boolean; note?: string; alert?: boolean }

/** One strip with dividers, so related numbers read as a line. */
export function StatStrip({ items }: { items: Stat[] }) {
  const { t, f } = useI18n();
  return (
    <dl className="panel grid grid-cols-2 overflow-hidden lg:grid-cols-4">
      {items.map((s, i) => {
        const delta = s.now !== undefined && s.before !== undefined ? change(s.now, s.before) : null;
        const good = delta === null || Math.abs(delta) < 0.0005 ? null : delta > 0 === (s.goodWhenUp ?? true);
        return (
          <div key={s.label} className={cx('min-w-0 border-line px-4 py-4 sm:px-6 sm:py-5', i % 2 === 1 && 'border-l', i > 1 && 'max-lg:border-t', i > 0 && 'lg:border-l')}>
            <dt className="text-sm text-muted">{s.label}</dt>
            <dd className="mt-1">
              <span className={cx('block truncate text-xl font-semibold tracking-tight sm:text-[1.75rem] sm:tracking-[-0.025em] sm:leading-tight', s.alert && 'text-bad')}>{s.value}</span>
              {delta !== null ? (
                <span className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm">
                  <span className={cx('inline-flex items-center gap-1 font-medium', good === null ? 'text-muted' : good ? 'text-good' : 'text-bad')}>
                    {delta >= 0 ? <TrendingUp size={15} aria-hidden /> : <TrendingDown size={15} aria-hidden />}{f.percent(delta)}
                  </span>
                  <span className="text-muted">{t('vs_previous')}</span>
                </span>
              ) : s.note && <span className="mt-1 block text-sm text-muted">{s.note}</span>}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
