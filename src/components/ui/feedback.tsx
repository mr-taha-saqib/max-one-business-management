'use client';

import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { useI18n, type MessageKey } from '@/lib/i18n';
import { StoreError } from '@/lib/store';
import { Button, cx, IconButton } from './basics';

// ---------- dialog ----------
export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useI18n();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref} aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}
      className={cx('w-full rounded-t-2xl bg-surface text-ink shadow-2xl max-sm:mb-0 sm:w-[calc(100%-2rem)] sm:rounded-2xl', wide ? 'sm:max-w-2xl' : 'sm:max-w-lg')}
    >
      <div className="flex max-h-[92dvh] flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-line py-3 pr-3 pl-5">
          <h2 className="text-lg">{title}</h2>
          <IconButton icon={X} label={t('close')} onClick={onClose} />
        </header>
        {children}
      </div>
    </dialog>
  );
}

// ---------- toasts ----------
interface Toast { id: number; tone: 'good' | 'bad'; key: MessageKey; undo?: () => void }
let toasts: Toast[] = [];
const none: Toast[] = [];
let counter = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const dismiss = (id: number) => { toasts = toasts.filter((x) => x.id !== id); emit(); };

export function toast(key: MessageKey, tone: Toast['tone'] = 'good', undo?: () => void) {
  const id = ++counter;
  toasts = [...toasts.slice(-2), { id, tone, key, undo }];
  emit();
  setTimeout(() => dismiss(id), tone === 'bad' || undo ? 7000 : 3500);
}

export function toastError(e: unknown) {
  if (!(e instanceof StoreError)) console.error(e);
  const key: MessageKey = e instanceof StoreError ? `error.${e.code}` : 'error.unknown';
  toast(key, 'bad');
}

/** Runs a change and tells the person how it went. Returns false when it failed. */
export async function run(work: () => Promise<unknown>, success?: MessageKey): Promise<boolean> {
  try {
    await work();
    if (success) toast(success);
    return true;
  } catch (e) {
    toastError(e);
    return false;
  }
}

export function Toasts() {
  const { t } = useI18n();
  const list = useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => toasts, () => none);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-20 z-50 flex flex-col items-center gap-2 lg:bottom-6">
      {list.map((x) => (
        <div key={x.id} className="pointer-events-auto flex max-w-md items-center gap-3 rounded-xl bg-nav py-2 pr-2 pl-4 text-white shadow-xl ring-1 ring-white/10">
          {x.tone === 'good' ? <CircleCheck size={18} className="shrink-0 text-[#5fd0ab]" aria-hidden /> : <CircleAlert size={18} className="shrink-0 text-saffron" aria-hidden />}
          <span className="text-sm">{t(x.key)}</span>
          {x.undo && <button type="button" className="rounded-md px-2 py-1 text-sm font-semibold text-saffron hover:bg-white/10" onClick={() => { dismiss(x.id); x.undo?.(); }}>{t('undo')}</button>}
          <IconButton icon={X} label={t('close')} className="text-white/70 hover:bg-white/10 hover:text-white" onClick={() => dismiss(x.id)} />
        </div>
      ))}
    </div>
  );
}

// ---------- confirmation ----------
interface Question { title: string; text: string; action: string; resolve: (yes: boolean) => void }
let question: Question | null = null;
export function confirm(q: Omit<Question, 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => { question = { ...q, resolve }; emit(); });
}
export function Confirmation() {
  const { t } = useI18n();
  const q = useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => question, () => null);
  if (!q) return null;
  const answer = (yes: boolean) => { question = null; emit(); q.resolve(yes); };
  return (
    <Dialog title={q.title} onClose={() => answer(false)}>
      <p className="px-5 py-5 text-muted">{q.text}</p>
      <footer className="flex justify-end gap-2 border-t border-line px-5 py-3">
        <Button onClick={() => answer(false)}>{t('cancel')}</Button>
        <Button variant="danger" onClick={() => answer(true)}>{q.action}</Button>
      </footer>
    </Dialog>
  );
}
