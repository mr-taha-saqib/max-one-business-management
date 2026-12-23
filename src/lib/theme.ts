import { useSyncExternalStore } from 'react';
import { THEME_KEY as KEY } from './theme-script';

export type Theme = 'light' | 'dark' | 'system';
const listeners = new Set<() => void>();

function read(): Theme {
  try {
    const t = localStorage.getItem(KEY);
    return t === 'light' || t === 'dark' ? t : 'system';
  } catch { return 'system'; }
}

function apply() {
  const t = read();
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  listeners.forEach((l) => l());
}

export function setTheme(t: Theme) {
  try { if (t === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, t); } catch { /* private mode */ }
  apply();
}

function subscribe(l: () => void) {
  listeners.add(l);
  const media = matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener('change', apply);
  return () => { listeners.delete(l); media.removeEventListener('change', apply); };
}

export const useTheme = () => useSyncExternalStore(subscribe, read, () => 'system' as Theme);
export const useIsDark = () => useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme === 'dark', () => false);
