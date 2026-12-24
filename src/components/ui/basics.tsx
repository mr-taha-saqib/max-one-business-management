'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ButtonHTMLAttributes, ComponentProps, CSSProperties, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { BASE_PATH } from '@/lib/config';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/** Without a connection the browser loads the cached page instead of asking the server for a partial one. */
export function AppLink({ href, onClick, ...rest }: Omit<ComponentProps<typeof Link>, 'href'> & { href: string }) {
  return (
    <Link
      href={href}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented && !navigator.onLine && !e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          window.location.assign(BASE_PATH + href);
        }
      }}
      {...rest}
    />
  );
}

/** Navigation from code, with the same offline behaviour as AppLink. */
export function useGo() {
  const router = useRouter();
  return (href: string) => { if (navigator.onLine) router.push(href); else window.location.assign(BASE_PATH + href); };
}

type Variant = 'primary' | 'ink' | 'secondary' | 'ghost' | 'danger';
const variants: Record<Variant, string> = {
  primary: 'bg-brand text-brand-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.16),0_1px_2px_rgb(13_42_33/0.25)] hover:brightness-110',
  ink: 'bg-ink text-bg hover:opacity-88',
  secondary: 'bg-surface shadow-lift hover:bg-raised',
  ghost: 'text-muted hover:bg-raised hover:text-ink',
  danger: 'bg-bad text-white hover:brightness-110 dark:text-[#2b0a07]',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: Variant; icon?: LucideIcon; small?: boolean }
export function Button({ variant = 'secondary', icon: Icon, small, className, children, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        'inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50',
        small ? 'h-8 px-2.5 text-sm' : 'h-10 px-4', variants[variant], className,
      )}
      {...rest}
    >
      {Icon && <Icon size={small ? 15 : 17} aria-hidden />}
      {children}
    </button>
  );
}

export function IconButton({ icon: Icon, label, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string }) {
  return (
    <button
      type="button" aria-label={label} title={label}
      className={cx('inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-raised hover:text-ink disabled:opacity-40', className)}
      {...rest}
    >
      <Icon size={18} aria-hidden />
    </button>
  );
}

export type Tone = 'neutral' | 'good' | 'warn' | 'bad' | 'info';
const tones: Record<Tone, string> = {
  neutral: 'bg-track text-muted',
  good: 'bg-good-soft text-good', warn: 'bg-warn-soft text-warn', bad: 'bg-bad-soft text-bad', info: 'bg-info-soft text-info',
};
export function Badge({ tone = 'neutral', icon: Icon, children }: { tone?: Tone; icon?: LucideIcon; children: ReactNode }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full py-0.5 pr-2.5 pl-2 text-[13px] font-medium whitespace-nowrap', tones[tone])}>
      {Icon && <Icon size={13} aria-hidden />}{children}
    </span>
  );
}

const HUES = [165, 245, 305, 25, 80, 205];
const hueOf = (name: string) => HUES[[...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % HUES.length]!;
const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

/** Square tile for a company, so it never looks like a person. */
export function Monogram({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <span aria-hidden style={{ width: size, height: size, fontSize: size * 0.36, '--hue': hueOf(name) } as CSSProperties} className="tint inline-flex shrink-0 items-center justify-center rounded-xl font-semibold tracking-tight">
      {initials(name)}
    </span>
  );
}

export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  return (
    <span aria-hidden title={name} style={{ width: size, height: size, fontSize: size * 0.38, '--hue': hueOf(name) } as CSSProperties}
      className="tint inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-2 ring-surface">
      {initials(name)}
    </span>
  );
}

export function Progress({ value, label, className }: { value: number; label: string; className?: string }) {
  return (
    <div className={cx('flex items-center gap-2.5', className)}>
      <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} className="h-1.5 min-w-12 flex-1 overflow-hidden rounded-full bg-track">
        <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${value}%` }} />
      </div>
      <span className="w-9 text-right text-sm text-muted">{value}%</span>
    </div>
  );
}

export function Panel({ title, action, children, className, flush }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={cx('panel min-w-0', className)}>
      {title && (
        <header className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-2 px-5 pt-3">
          <h2 className="text-[17px]">{title}</h2>{action}
        </header>
      )}
      <div className={flush ? 'pt-1' : cx('px-5 pb-5', title ? 'pt-2' : 'pt-5')}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, lead, children }: { title: ReactNode; lead?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-3xl">
        <h1 className="text-[2rem] leading-[1.15] tracking-[-0.028em]">{title}</h1>
        {lead && <p className="mt-1 text-muted">{lead}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Empty({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <span className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-track text-muted"><Icon size={22} aria-hidden /></span>
      <p className="font-medium">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Segmented<V extends string>({ value, options, onChange, label }: { value: V; options: { value: V; label: string; icon?: LucideIcon }[]; onChange: (v: V) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full overflow-x-auto rounded-lg bg-track p-1">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className={cx('inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap transition', o.value === value ? 'bg-surface text-ink shadow-lift' : 'text-muted hover:text-ink')}>
          {o.icon && <o.icon size={15} aria-hidden />}{o.label}
        </button>
      ))}
    </div>
  );
}

export function Skeleton() {
  return (
    <div className="animate-pulse space-y-5" aria-hidden>
      <div className="h-9 w-56 rounded-lg bg-line" />
      <div className="h-28 rounded-2xl bg-line" />
      <div className="h-64 rounded-2xl bg-line" />
      <div className="grid gap-5 md:grid-cols-2"><div className="h-56 rounded-2xl bg-line" /><div className="h-56 rounded-2xl bg-line" /></div>
    </div>
  );
}

/** Eight bars, one per project section. */
export function Mark({ size = 28 }: { size?: number }) {
  const h = [10, 15, 20, 24, 24, 20, 15, 10];
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      {h.map((v, i) => <rect key={i} x={1 + i * 3.9} y={28 - v} width="2.7" height={v} rx="0.8" fill={i === 5 ? 'var(--saffron)' : 'currentColor'} />)}
    </svg>
  );
}
