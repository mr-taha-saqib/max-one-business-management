import { useCallback, useSyncExternalStore } from 'react';
import { CURRENCY } from './config';
import { parseISODate } from './dates';
import { messages, type MessageKey } from './messages';

export type Lang = 'en' | 'pl';
export type { MessageKey };

const KEY = 'holdwise-lang';
const listeners = new Set<() => void>();
let current: Lang | null = null;

function read(): Lang {
  if (current) return current;
  let saved: string | null = null;
  try { saved = localStorage.getItem(KEY); } catch { /* private mode */ }
  current = saved === 'pl' || saved === 'en' ? saved : navigator.language.toLowerCase().startsWith('pl') ? 'pl' : 'en';
  document.documentElement.lang = current;
  return current;
}

export function setLang(lang: Lang) {
  current = lang;
  try { localStorage.setItem(KEY, lang); } catch { /* private mode */ }
  document.documentElement.lang = lang;
  listeners.forEach((l) => l());
}

export const useLang = (): Lang =>
  useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, read, () => 'en');

export function translate(lang: Lang, key: MessageKey, params?: Record<string, string | number>): string {
  const text = messages[key][lang === 'pl' ? 1 : 0];
  return params ? text.replace(/\{(\w+)\}/g, (_, k: string) => String(params[k] ?? '')) : text;
}

const locale = { en: 'en-GB', pl: 'pl-PL' } as const;

export function formatters(lang: Lang) {
  const l = locale[lang];
  const money = new Intl.NumberFormat(l, { style: 'currency', currency: CURRENCY, maximumFractionDigits: 0 });
  const exact = new Intl.NumberFormat(l, { style: 'currency', currency: CURRENCY });
  const compact = new Intl.NumberFormat(l, { notation: 'compact', maximumFractionDigits: 1 });
  const compactMoney = new Intl.NumberFormat(l, { style: 'currency', currency: CURRENCY, notation: 'compact', maximumFractionDigits: 1 });
  const percent = new Intl.NumberFormat(l, { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' });
  const date = new Intl.DateTimeFormat(l, { day: 'numeric', month: 'short', year: 'numeric' });
  const full = new Intl.DateTimeFormat(l, { weekday: 'long', day: 'numeric', month: 'long' });
  const short = new Intl.DateTimeFormat(l, { day: 'numeric', month: 'short' });
  const month = new Intl.DateTimeFormat(l, { month: 'short' });
  const monthYear = new Intl.DateTimeFormat(l, { month: 'long', year: 'numeric' });
  const time = new Intl.DateTimeFormat(l, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const relative = new Intl.RelativeTimeFormat(l, { numeric: 'auto' });
  return {
    money: (n: number) => money.format(n),
    exact: (n: number) => exact.format(n),
    compact: (n: number) => compact.format(n),
    compactMoney: (n: number) => compactMoney.format(n),
    percent: (n: number) => percent.format(n),
    date: (s: string) => date.format(parseISODate(s)),
    fullDate: (s: string) => { const d = full.format(parseISODate(s)); return d.charAt(0).toUpperCase() + d.slice(1); },
    shortDate: (s: string) => short.format(parseISODate(s)),
    month: (ym: string) => month.format(parseISODate(`${ym}-01`)),
    monthYear: (ym: string) => monthYear.format(parseISODate(`${ym}-01`)),
    dateTime: (iso: string) => time.format(new Date(iso)),
    inDays: (n: number) => relative.format(n, 'day'),
    size: (bytes: number) =>
      bytes < 1024 * 1024
        ? `${new Intl.NumberFormat(l, { maximumFractionDigits: 0 }).format(Math.max(1, bytes / 1024))} KB`
        : `${new Intl.NumberFormat(l, { maximumFractionDigits: 1 }).format(bytes / 1024 / 1024)} MB`,
  };
}

const cache = { en: formatters('en'), pl: formatters('pl') };

export function useI18n() {
  const lang = useLang();
  const t = useCallback((key: MessageKey, params?: Record<string, string | number>) => translate(lang, key, params), [lang]);
  return { lang, t, f: cache[lang] };
}
export type T = ReturnType<typeof useI18n>['t'];
export type Format = (typeof cache)['en'];
