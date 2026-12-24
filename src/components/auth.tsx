'use client';

import { ArrowRight, BriefcaseBusiness, Crown, HardHat, Languages, LogOut, MailCheck, Moon, ShieldAlert, Sun, WifiOff } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { BASE_PATH, IS_DEMO } from '@/lib/config';
import { supabase } from '@/lib/db/remote';
import { setLang, useI18n, type MessageKey } from '@/lib/i18n';
import { demoSignIn, finishRecovery, signOut, sync, useStore } from '@/lib/store';
import { setTheme, useIsDark } from '@/lib/theme';
import type { Role } from '@/lib/types';
import { Button, IconButton, Mark } from './ui/basics';
import { Field } from './ui/form';

export function LangThemeSwitch({ className }: { className?: string }) {
  const { t, lang } = useI18n();
  const dark = useIsDark();
  return (
    <div className={className}>
      <button type="button" onClick={() => setLang(lang === 'en' ? 'pl' : 'en')} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-muted transition hover:bg-raised hover:text-ink" aria-label={t('switch_language')}>
        <Languages size={17} aria-hidden />{lang === 'en' ? 'PL' : 'EN'}
      </button>
      <IconButton icon={dark ? Sun : Moon} label={t(dark ? 'light_theme' : 'dark_theme')} onClick={() => setTheme(dark ? 'light' : 'dark')} />
    </div>
  );
}

const HEIGHTS = [64, 41, 78, 30, 52, 47, 60, 70];
function Frame({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-nav p-12 text-white lg:flex">
        <span className="flex items-center gap-3 text-xl font-semibold"><Mark size={34} />Holdwise</span>
        <div className="flex h-[42vh] items-end gap-3" aria-hidden>
          {HEIGHTS.map((h, i) => (
            <div key={i} className="relative h-full flex-1 overflow-hidden rounded-lg bg-white/6">
              <div className={i === 5 ? 'absolute inset-x-0 bottom-0 bg-saffron' : 'absolute inset-x-0 bottom-0 bg-[#2f8f72]'} style={{ height: `${h}%` }} />
            </div>
          ))}
        </div>
        <p className="max-w-md text-2xl leading-snug font-medium">{t('auth_claim')}</p>
      </div>
      <div className="flex flex-col p-6 sm:p-10">
        <div className="flex items-center justify-between lg:justify-end">
          <span className="flex items-center gap-2.5 text-lg font-semibold lg:hidden"><Mark />Holdwise</span>
          <LangThemeSwitch className="flex items-center" />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
      </div>
    </main>
  );
}

function DemoSignIn() {
  const { t } = useI18n();
  const roles: { role: Role; icon: typeof Crown }[] = [
    { role: 'admin', icon: Crown }, { role: 'manager', icon: BriefcaseBusiness }, { role: 'employee', icon: HardHat },
  ];
  return (
    <Frame>
      <h1 className="text-2xl">{t('demo_title')}</h1>
      <p className="mt-2 text-muted">{t('demo_text')}</p>
      <div className="mt-6 divide-y divide-line overflow-hidden rounded-xl border border-line-strong bg-surface">
        {roles.map(({ role, icon: Icon }) => (
          <button key={role} type="button" onClick={() => demoSignIn(role)} className="group flex w-full items-center gap-4 px-4 py-4 text-left transition hover:bg-raised">
            <Icon size={22} className="shrink-0 text-brand" aria-hidden />
            <span className="flex-1"><span className="block font-medium">{t(`role.${role}`)}</span><span className="block text-sm text-muted">{t(`role_text.${role}`)}</span></span>
            <ArrowRight size={18} className="text-muted transition group-hover:translate-x-0.5" aria-hidden />
          </button>
        ))}
      </div>
      <p className="mt-5 text-sm text-muted">{t('demo_note')}</p>
    </Frame>
  );
}

type Mode = 'in' | 'up' | 'forgot';
function LiveSignIn() {
  const { t } = useI18n();
  const online = useStore((s) => s.online);
  const [mode, setMode] = useState<Mode>('in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<MessageKey | null>(null);
  const [sent, setSent] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);

  const go = (m: Mode) => { setMode(m); setError(null); setSent(null); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email)) { setError('error.email'); return; }
    if (mode === 'up' && !name.trim()) { setError('error.name_required'); return; }
    if (mode !== 'forgot' && password.length < (mode === 'up' ? 10 : 1)) { setError(mode === 'up' ? 'error.password_short' : 'error.password_required'); return; }
    setBusy(true);
    const auth = supabase().auth;
    const origin = window.location.origin + BASE_PATH;
    try {
      if (mode === 'in') {
        const { error: err } = await auth.signInWithPassword({ email, password });
        if (err) setError(err.code === 'invalid_credentials' ? 'error.credentials' : err.code === 'email_not_confirmed' ? 'error.not_confirmed' : err.status === 429 ? 'error.too_many' : 'error.connection');
      } else if (mode === 'up') {
        const { data, error: err } = await auth.signUp({ email, password, options: { data: { full_name: name.trim() }, emailRedirectTo: origin } });
        if (err) setError(err.code === 'weak_password' ? 'error.password_weak' : err.status === 429 ? 'error.too_many' : 'error.sign_up');
        else if (!data.session) setSent('check_email');
      } else {
        const { error: err } = await auth.resetPasswordForEmail(email, { redirectTo: origin });
        if (err) setError(err.status === 429 ? 'error.too_many' : 'error.connection');
        else setSent('reset_sent');
      }
    } catch { setError('error.connection'); }
    setBusy(false);
  }

  if (sent) return (
    <Frame>
      <MailCheck size={30} className="text-brand" aria-hidden />
      <h1 className="mt-4 text-2xl">{t('check_inbox')}</h1>
      <p className="mt-2 text-muted">{t(sent, { email })}</p>
      <Button className="mt-6 self-start" onClick={() => go('in')}>{t('back_to_sign_in')}</Button>
    </Frame>
  );
  const link = 'font-medium text-brand underline-offset-4 hover:underline';
  return (
    <Frame>
      <h1 className="text-2xl">{t(mode === 'in' ? 'sign_in' : mode === 'up' ? 'create_account' : 'reset_password')}</h1>
      <p className="mt-2 text-muted">{t(mode === 'in' ? 'sign_in_text' : mode === 'up' ? 'sign_up_text' : 'reset_text')}</p>
      {!online && <p className="mt-4 flex items-center gap-2 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn"><WifiOff size={16} aria-hidden />{t('sign_in_offline')}</p>}
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        {mode === 'up' && <Field id="name" label={t('full_name')} required><input id="name" autoComplete="name" className="control" value={name} onChange={(e) => setName(e.target.value)} /></Field>}
        <Field id="email" label={t('email')} required><input id="email" type="email" autoComplete="email" className="control" value={email} onChange={(e) => setEmail(e.target.value.trim())} /></Field>
        {mode !== 'forgot' && <Field id="password" label={t('password')} required hint={mode === 'up' ? t('password_hint') : undefined}><input id="password" type="password" autoComplete={mode === 'up' ? 'new-password' : 'current-password'} className="control" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>}
        {error && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{t(error)}</p>}
        <Button type="submit" variant="primary" className="w-full" disabled={busy || !online}>{busy ? t('one_moment') : t(mode === 'in' ? 'sign_in' : mode === 'up' ? 'create_account' : 'send_link')}</Button>
      </form>
      <div className="mt-6 flex flex-wrap justify-between gap-3 text-sm">
        {mode === 'in' ? <><button type="button" className={link} onClick={() => go('up')}>{t('create_account')}</button><button type="button" className={link} onClick={() => go('forgot')}>{t('forgot_password')}</button></>
          : <button type="button" className={link} onClick={() => go('in')}>{t('back_to_sign_in')}</button>}
      </div>
    </Frame>
  );
}

export const SignIn = () => (IS_DEMO ? <DemoSignIn /> : <LiveSignIn />);

export function NewPassword() {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 10) { setError('error.password_short'); return; }
    setBusy(true);
    const { data, error: err } = await supabase().auth.updateUser({ password });
    if (err) { setError(err.code === 'weak_password' ? 'error.password_weak' : err.code === 'same_password' ? 'error.password_same' : 'error.connection'); setBusy(false); }
    else await finishRecovery(data.user.id);
  }
  return (
    <Frame>
      <h1 className="text-2xl">{t('new_password')}</h1>
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        <Field id="password" label={t('new_password')} required hint={t('password_hint')}><input id="password" type="password" autoComplete="new-password" className="control" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {error && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{t(error)}</p>}
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>{t(busy ? 'one_moment' : 'save_password')}</Button>
      </form>
    </Frame>
  );
}

export function NoAccess() {
  const { t } = useI18n();
  const failed = useStore((s) => s.syncError);
  const busy = useStore((s) => s.syncing);
  return (
    <Frame>
      {failed ? <WifiOff size={30} className="text-warn" aria-hidden /> : <ShieldAlert size={30} className="text-warn" aria-hidden />}
      <h1 className="mt-4 text-2xl">{t(failed ? 'cannot_load' : 'no_access')}</h1>
      <p className="mt-2 text-muted">{t(failed ? 'cannot_load_text' : 'no_access_text')}</p>
      <div className="mt-6 flex gap-2">
        <Button variant="primary" disabled={busy} onClick={() => void sync()}>{t('try_again')}</Button>
        <Button icon={LogOut} onClick={() => void signOut()}>{t('sign_out')}</Button>
      </div>
    </Frame>
  );
}
