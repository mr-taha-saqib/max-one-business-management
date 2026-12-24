'use client';

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useI18n, type MessageKey } from '@/lib/i18n';

const axis = { tick: { fill: 'var(--muted)', fontSize: 13 }, tickLine: false, axisLine: false } as const;

function Key({ color, label, value }: { color: string; label: string; value?: string }) {
  return (
    <span className="flex items-center gap-2 text-sm">
      <span className="size-2.5 rounded-xs" style={{ background: color }} aria-hidden />
      <span className="text-muted">{label}</span>{value && <span className="ml-auto pl-4 font-medium">{value}</span>}
    </span>
  );
}

/** Axis steps of 1, 2, 2.5 or 5 times a power of ten. */
function axisTicks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw)!;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

export function CashFlowChart({ data, height = 260 }: { data: { month: string; income: number; expense: number }[]; height?: number }) {
  const { t, f } = useI18n();
  const ticks = axisTicks(Math.max(...data.flatMap((d) => [d.income, d.expense])));
  return (
    <figure>
      <figcaption className="mb-3 flex gap-5"><Key color="var(--income)" label={t('income')} /><Key color="var(--expense)" label={t('expenses')} /></figcaption>
      <div style={{ height }} aria-hidden>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height }}>
          <BarChart data={data} barGap={3} barCategoryGap="30%" margin={{ top: 4, right: 0, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="2 5" />
            <XAxis dataKey="month" tickFormatter={f.month} {...axis} interval="equidistantPreserveStart" minTickGap={6} />
            <YAxis ticks={ticks} domain={[0, ticks.at(-1)!]} interval={0} tickFormatter={(v: number) => f.compact(v)} width={62} {...axis} />
            <Tooltip
              cursor={{ fill: 'var(--raised)' }} isAnimationActive={false}
              content={({ active, payload }) => {
                const r = payload?.[0]?.payload as { month: string; income: number; expense: number } | undefined;
                if (!active || !r) return null;
                return (
                  <div className="space-y-1 rounded-xl bg-surface px-3.5 py-2.5 shadow-xl ring-1 ring-line">
                    <p className="text-sm font-medium">{f.monthYear(r.month)}</p>
                    <Key color="var(--income)" label={t('income')} value={f.money(r.income)} />
                    <Key color="var(--expense)" label={t('expenses')} value={f.money(r.expense)} />
                    <Key color="transparent" label={t('net_result')} value={f.money(r.income - r.expense)} />
                  </div>
                );
              }}
            />
            <Bar dataKey="income" fill="var(--income)" radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
            <Bar dataKey="expense" fill="var(--expense)" radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-sm">
        <summary className="w-fit text-muted hover:text-ink">{t('show_table')}</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left">
            <thead><tr className="border-b border-line text-muted"><th className="py-1.5 pr-3 font-medium">{t('month')}</th><th className="px-3 text-right font-medium">{t('income')}</th><th className="px-3 text-right font-medium">{t('expenses')}</th><th className="pl-3 text-right font-medium">{t('net_result')}</th></tr></thead>
            <tbody>{data.map((r) => <tr key={r.month} className="border-b border-line last:border-0"><td className="py-1.5 pr-3">{f.monthYear(r.month)}</td><td className="px-3 text-right">{f.money(r.income)}</td><td className="px-3 text-right">{f.money(r.expense)}</td><td className="pl-3 text-right">{f.money(r.income - r.expense)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

/** Ranked bars. One measure, one colour, the value printed beside each bar. */
export function CategoryBars({ data, color = 'var(--expense)' }: { data: { category: string; amount: number }[]; color?: string }) {
  const { t, f } = useI18n();
  const max = Math.max(1, ...data.map((d) => d.amount));
  return (
    <ul className="space-y-4">
      {data.map((d) => (
        <li key={d.category}>
          <div className="mb-1 flex justify-between gap-3 text-sm"><span>{t(`category.${d.category}` as MessageKey)}</span><span className="text-muted">{f.money(d.amount)}</span></div>
          <div className="h-1.5 overflow-hidden rounded-full bg-track"><div className="h-full rounded-full" style={{ width: `${Math.max(1, (d.amount / max) * 100)}%`, background: color }} /></div>
        </li>
      ))}
    </ul>
  );
}
