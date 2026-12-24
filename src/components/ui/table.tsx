'use client';

import { ArrowDown, ArrowUp, ChevronsUpDown, Download, Search, SearchX, X } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { download, toCSV, toXLSX, type Cell } from '@/lib/export';
import { today } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';
import { Button, cx, Empty } from './basics';
import { toast } from './feedback';
import type { Option } from './form';

export interface Column<R> {
  key: string;
  label: string;
  cell: (r: R) => ReactNode;
  /** Value used for sorting. Leave out for columns that cannot be sorted. */
  sort?: (r: R) => string | number;
  right?: boolean;
  /** Smallest screen on which the column appears. */
  from?: 'sm' | 'md' | 'lg' | 'xl';
}
const hidden = { sm: 'hidden sm:table-cell', md: 'hidden md:table-cell', lg: 'hidden lg:table-cell', xl: 'hidden xl:table-cell' };

const STEP = 25;

export function DataTable<R extends { id: string }>({ rows, columns, initialSort, empty, onRow, label }: {
  rows: R[]; columns: Column<R>[]; initialSort?: { key: string; desc?: boolean }; empty: ReactNode; onRow?: (r: R) => void; label: string;
}) {
  const { t, lang } = useI18n();
  const [sort, setSort] = useState(initialSort ?? null);
  const [limit, setLimit] = useState(STEP);

  const sorted = useMemo(() => {
    const by = columns.find((c) => c.key === sort?.key)?.sort;
    if (!by || !sort) return rows;
    const dir = sort.desc ? -1 : 1;
    return [...rows].sort((a, b) => {
      const [x, y] = [by(a), by(b)];
      return dir * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), lang));
    });
  }, [rows, columns, sort, lang]);

  if (!rows.length) return <>{empty}</>;
  return (
    <>
      <div className="relative overflow-x-auto">
        <table className="w-full text-left" aria-label={label}>
          <thead>
            <tr className="border-b border-line text-sm text-muted">
              {columns.map((c) => {
                const active = sort?.key === c.key;
                const Icon = active ? (sort.desc ? ArrowDown : ArrowUp) : ChevronsUpDown;
                return (
                  <th key={c.key} scope="col" aria-sort={active ? (sort.desc ? 'descending' : 'ascending') : undefined}
                    className={cx('px-3 py-2.5 font-medium whitespace-nowrap first:pl-5 last:pr-5', c.right && 'text-right', c.from && hidden[c.from])}>
                    {c.sort ? (
                      <button type="button" className="inline-flex items-center gap-1 hover:text-ink" onClick={() => setSort({ key: c.key, desc: active ? !sort.desc : false })}>
                        {c.label}<Icon size={13} aria-hidden className={active ? 'text-ink' : 'opacity-50'} />
                      </button>
                    ) : c.label || <span className="sr-only">{t('actions')}</span>}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sorted.slice(0, limit).map((r) => (
              <tr key={r.id} className={cx('group/row border-b border-line last:border-0', 'transition-colors hover:bg-raised/60', onRow && 'cursor-pointer')}
                onClick={onRow ? (e) => { if (!(e.target as HTMLElement).closest('a,button,select,input,label')) onRow(r); } : undefined}>
                {columns.map((c) => (
                  <td key={c.key} className={cx('px-3 py-3 align-middle first:pl-5 last:pr-5', c.right && 'text-right whitespace-nowrap', c.from && hidden[c.from])}>{c.cell(r)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sorted.length > limit && (
        <div className="flex items-center justify-center gap-3 border-t border-line p-3 text-sm text-muted">
          {t('shown_of', { shown: limit, total: sorted.length })}
          <Button small onClick={() => setLimit(limit + STEP * 2)}>{t('show_more')}</Button>
        </div>
      )}
    </>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const { t } = useI18n();
  return (
    <div className="relative min-w-44 flex-1 max-sm:basis-full sm:max-w-72">
      <Search size={16} className="pointer-events-none absolute top-3 left-3 text-muted" aria-hidden />
      <input type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)}
        className="control pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden" />
      {value && <button type="button" aria-label={t('clear_search')} onClick={() => onChange('')} className="absolute top-2.5 right-2.5 rounded p-0.5 text-muted hover:text-ink"><X size={15} aria-hidden /></button>}
    </div>
  );
}

export function FilterSelect({ value, onChange, all, options, label }: { value: string; onChange: (v: string) => void; all: string; options: Option[]; label: string }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={cx('control w-auto max-w-48', value && 'border-brand')}>
      <option value="">{all}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export const Filters = ({ children }: { children: ReactNode }) => <div className="mb-4 flex flex-wrap items-center gap-2">{children}</div>;

export function NoMatches({ onReset }: { onReset: () => void }) {
  const { t } = useI18n();
  return <Empty icon={SearchX} title={t('no_matches')} text={t('no_matches_text')} action={<Button small onClick={onReset}>{t('clear_filters')}</Button>} />;
}

/** Exports exactly the rows that are currently filtered. */
export function ExportButtons({ name, headers, rows }: { name: string; headers: string[]; rows: () => Cell[][] }) {
  const { t, lang } = useI18n();
  const file = `holdwise-${name}-${today()}`;
  return (
    <div className="inline-flex" role="group" aria-label={t('export')}>
      <Button icon={Download} className="rounded-r-none px-3" onClick={() => {
        download(new Blob([toXLSX({ name, headers, rows: rows() }) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${file}.xlsx`);
        toast('exported');
      }}>Excel</Button>
      <Button className="-ml-px rounded-l-none px-3" onClick={() => {
        // Excel with Polish settings expects semicolons and decimal commas.
        download(new Blob([toCSV({ name, headers, rows: rows() }, lang === 'pl' ? ';' : ',')], { type: 'text/csv;charset=utf-8' }), `${file}.csv`);
        toast('exported');
      }}>CSV</Button>
    </div>
  );
}
