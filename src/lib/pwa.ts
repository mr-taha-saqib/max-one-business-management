import { useSyncExternalStore } from 'react';
import { BASE_PATH } from './config';

interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }
let event: InstallEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function registerPWA() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); event = e as InstallEvent; emit(); });
  window.addEventListener('appinstalled', () => { event = null; emit(); });
  if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
    navigator.serviceWorker.register(`${BASE_PATH}/sw.js`).catch((e) => console.error('Service worker registration failed', e));
  }
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useCanInstall = () => useSyncExternalStore(subscribe, () => event !== null, () => false);
export const useInstalled = () => useSyncExternalStore(subscribe, () => matchMedia('(display-mode: standalone)').matches, () => false);

export async function install() {
  if (!event) return;
  await event.prompt();
  await event.userChoice;
  event = null;
  emit();
}
