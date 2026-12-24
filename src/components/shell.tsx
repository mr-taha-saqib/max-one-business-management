'use client';

import {
  Bell, Building2, CircleAlert, CloudOff, Download, FileText, FolderKanban, History, LayoutDashboard, ListChecks, LogOut, Menu, NotebookPen, Plus, RefreshCw, Search, Settings, Users, Wallet, X, type LucideIcon,
} from 'lucide-react';
import { usePathname as useRawPathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { IS_DEMO } from '@/lib/config';
import { useI18n, type MessageKey } from '@/lib/i18n';
import { install, registerPWA, useCanInstall } from '@/lib/pwa';
import { seesFinance } from '@/lib/permissions';
import { markNotificationsRead, signOut, start, sync, update, useData, useMe, useStore } from '@/lib/store';
import type { Notification } from '@/lib/types';
import { LangThemeSwitch, NewPassword, NoAccess, SignIn } from './auth';
import { DocumentForm, ProjectForm, ReportForm, TaskForm, TransactionForm } from './forms';
import { SECTION_ICONS, useSectionName } from './labels';
import { overdueTasks } from './lists';
import { AppLink, Avatar, Button, cx, IconButton, Mark, Skeleton, useGo } from './ui/basics';
import { confirm, Confirmation, run, Toasts } from './ui/feedback';

/** File hosts add a slash to every address. */
const usePathname = () => useRawPathname().replace(/(.)\/$/, '$1');

interface Item { href: string; label: MessageKey; icon: LucideIcon; finance?: boolean }
const NAV: Item[] = [
  { href: '/', label: 'nav.dashboard', icon: LayoutDashboard },
  { href: '/projects', label: 'nav.projects', icon: FolderKanban },
  { href: '/tasks', label: 'nav.tasks', icon: ListChecks },
  { href: '/companies', label: 'nav.companies', icon: Building2 },
  { href: '/finance', label: 'nav.finance', icon: Wallet, finance: true },
  { href: '/team', label: 'nav.team', icon: Users },
  { href: '/reports', label: 'nav.reports', icon: NotebookPen },
  { href: '/documents', label: 'nav.documents', icon: FileText },
];
const PARENT: Record<string, string> = { '/project': '/projects', '/company': '/companies' };

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useI18n();
  const me = useMe();
  const name = useSectionName();
  const data = useData();
  const sections = data.sections;
  const late = overdueTasks(seesFinance(me) ? data.tasks : data.tasks.filter((x) => x.assignee_id === me?.id)).length;
  const path = usePathname();
  const sectionSlug = useSearchParams().get('s');
  const current = PARENT[path] ?? path;
  const link = (active: boolean) => cx('flex h-9 items-center gap-3 rounded-lg px-3 text-[15px] transition-colors [&>svg]:shrink-0', active ? 'bg-surface font-medium text-ink shadow-lift [&>svg]:text-brand' : 'text-muted hover:bg-track hover:text-ink');
  return (
    <nav aria-label={t('main_navigation')} className="flex-1 space-y-6 overflow-y-auto px-3 py-2">
      <ul className="space-y-0.5">
        {NAV.filter((i) => !i.finance || seesFinance(me)).map((i) => (
          <li key={i.href}><AppLink href={i.href} onClick={onNavigate} aria-current={current === i.href ? 'page' : undefined} className={link(current === i.href)}><i.icon size={18} aria-hidden />{t(i.label)}{i.href === '/tasks' && late > 0 && <span aria-hidden title={t('late_tasks', { count: late })} className="ml-auto rounded-full bg-warn-soft px-2 text-[13px] font-medium text-warn">{late}</span>}</AppLink></li>
        ))}
      </ul>
      <div>
        <h2 className="px-3 pb-1.5 text-sm font-normal tracking-normal text-muted">{t('sections')}</h2>
        <ul className="space-y-0.5">
          {[...sections].sort((a, b) => a.position - b.position).map((s) => {
            const Icon = SECTION_ICONS[s.slug] ?? FolderKanban;
            const active = path === '/section' && sectionSlug === s.slug;
            return <li key={s.id}><AppLink href={`/section?s=${s.slug}`} onClick={onNavigate} aria-current={active ? 'page' : undefined} className={link(active)}><Icon size={18} aria-hidden /><span className="truncate">{name(s)}</span></AppLink></li>;
          })}
        </ul>
      </div>
    </nav>
  );
}

function SidebarFoot({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useI18n();
  const me = useMe();
  const pending = useStore((s) => s.pending);
  const canInstall = useCanInstall();
  const path = usePathname();
  const leave = async () => {
    if (!IS_DEMO && pending && !(await confirm({ title: t('sign_out'), text: t('sign_out_pending', { count: pending }), action: t('sign_out') }))) return;
    await signOut();
  };
  return (
    <div className="border-t border-line p-3 text-muted">
      {canInstall && <button type="button" onClick={() => void install()} className="mb-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[15px] hover:bg-track hover:text-ink"><Download size={18} aria-hidden />{t('install_app')}</button>}
      <AppLink href="/settings" onClick={onNavigate} aria-current={path === '/settings' ? 'page' : undefined} className={cx('mb-3 flex h-9 items-center gap-3 rounded-lg px-3 text-[15px] transition-colors', path === '/settings' ? 'bg-surface font-medium text-ink shadow-lift [&>svg]:text-brand' : 'hover:bg-track hover:text-ink')}><Settings size={18} aria-hidden />{t('settings')}</AppLink>
      <div className="flex items-center gap-2.5 pl-2">
        {me && <span className="contents [&_span]:ring-0"><Avatar name={me.full_name} size={34} /></span>}
        <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-ink">{me?.full_name}</p><p className="truncate text-[13px]">{me && t(`role.${me.role}`)}</p></div>
        <button type="button" onClick={() => void leave()} aria-label={t('sign_out')} title={t('sign_out')} className="rounded-lg p-2 hover:bg-track hover:text-ink"><LogOut size={18} aria-hidden /></button>
      </div>
    </div>
  );
}

const Brand = () => <AppLink href="/" className="flex items-center gap-2.5 text-xl font-semibold tracking-[-0.03em] text-ink"><span className="flex size-8 items-center justify-center rounded-[10px] bg-nav text-white"><Mark size={21} /></span>Holdwise</AppLink>;

/** Says exactly where data is kept and whether anything is waiting to be sent. */
function SyncStatus() {
  const { t } = useI18n();
  const online = useStore((s) => s.online);
  const syncing = useStore((s) => s.syncing);
  const pending = useStore((s) => s.pending);
  const refused = useStore((s) => s.refused.length);
  const failed = useStore((s) => s.syncError);
  const box = 'flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm font-medium whitespace-nowrap';
  const label = (s: string) => <span className="max-md:sr-only">{s}</span>;
  if (refused) return <AppLink href="/settings#sync" className={cx(box, 'bg-bad-soft text-bad')}><CircleAlert size={16} aria-hidden />{label(t('changes_refused', { count: refused }))}</AppLink>;
  if (!online) return <span className={cx(box, 'bg-warn-soft text-warn')}><CloudOff size={16} aria-hidden />{label(pending ? t('offline_pending', { count: pending }) : t('offline'))}</span>;
  if (IS_DEMO) return <AppLink href="/settings#data" className={cx(box, 'text-muted hover:bg-track hover:text-ink')}><span className="size-2 rounded-full bg-saffron" aria-hidden />{label(t('demo_mode'))}</AppLink>;
  if (syncing || pending) return <span className={cx(box, 'text-muted')}><RefreshCw size={16} className="animate-spin" aria-hidden />{label(t('syncing'))}</span>;
  if (failed) return <button type="button" onClick={() => void sync()} className={cx(box, 'bg-warn-soft text-warn')}><CloudOff size={16} aria-hidden />{label(t('sync_failed'))}</button>;
  return null;
}

function useOutside(close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [close]);
  return ref;
}

const hrefOf = (n: Notification) => (n.entity === 'projects' ? `/project?id=${n.entity_id}` : `/reports?id=${n.entity_id}`);

function NotificationPanel({ close }: { close: () => void }) {
  const { t, f } = useI18n();
  const list = [...useData().notifications].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 20);
  const unread = list.some((n) => !n.read_at);
  return (
    <div role="dialog" aria-label={t('notifications')} className="fixed inset-x-3 top-16 z-40 origin-top-right animate-[pop_0.14s_ease-out] overflow-hidden rounded-2xl bg-surface shadow-2xl ring-1 ring-line sm:absolute sm:inset-x-auto sm:top-11 sm:right-0 sm:w-96">
      <header className="flex h-13 items-center justify-between border-b border-line px-4"><h2 className="text-base">{t('notifications')}</h2>
        {unread && <button type="button" className="text-sm font-medium text-brand hover:underline" onClick={() => void run(markNotificationsRead)}>{t('mark_all_read')}</button>}</header>
      <ul className="max-h-[60dvh] overflow-y-auto">
        {list.map((n) => (
          <li key={n.id} className="border-b border-line last:border-0">
            <AppLink href={hrefOf(n)} className="flex gap-3 px-4 py-3 hover:bg-raised" onClick={() => { close(); if (!n.read_at) void run(() => update('notifications', n.id, { read_at: new Date().toISOString() })); }}>
              <span className={cx('mt-2 size-2 shrink-0 rounded-full', n.read_at ? 'bg-transparent' : 'bg-saffron')} aria-hidden />
              <span className="min-w-0"><span className={cx('block text-sm', !n.read_at && 'font-medium')}>{t(`notify.${n.type}`)}{!n.read_at && <span className="sr-only"> ({t('unread')})</span>}</span><span className="block truncate text-sm text-muted">{n.label}</span><span className="text-[13px] text-muted">{f.dateTime(n.created_at)}</span></span>
            </AppLink>
          </li>
        ))}
        {!list.length && <li className="px-4 py-8 text-center text-sm text-muted">{t('no_notifications')}</li>}
      </ul>
      <AppLink href="/activity" onClick={close} className="flex items-center justify-center gap-2 border-t border-line py-3 text-sm font-medium hover:bg-raised"><History size={16} aria-hidden />{t('all_activity')}</AppLink>
    </div>
  );
}

function Notifications() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [close] = useState(() => () => setOpen(false));
  const ref = useOutside(close);
  const count = useData().notifications.filter((n) => !n.read_at).length;
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-expanded={open} aria-label={count ? t('notifications_unread', { count }) : t('notifications')} onClick={() => setOpen(!open)} className="relative flex size-9 items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-ink">
        <Bell size={18} aria-hidden />{count > 0 && <span className="absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-saffron px-1 text-[11px] font-semibold text-[#12211c]">{count}</span>}
      </button>
      {open && <NotificationPanel close={close} />}
    </div>
  );
}

type Creatable = 'project' | 'task' | 'transaction' | 'document' | 'report';

/** New records from anywhere, limited to what the role may add. */
function CreateMenu() {
  const { t } = useI18n();
  const me = useMe();
  const data = useData();
  const go = useGo();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Creatable | null>(null);
  const [close] = useState(() => () => setOpen(false));
  const ref = useOutside(close);
  const manages = seesFinance(me) && data.companies.length > 0;
  const items: { form: Creatable; label: MessageKey; icon: LucideIcon; show: boolean }[] = [
    { form: 'project', label: 'new_project', icon: FolderKanban, show: manages },
    { form: 'task', label: 'new_task', icon: ListChecks, show: manages && data.projects.some((p) => p.status !== 'completed') },
    { form: 'transaction', label: 'record_transaction', icon: Wallet, show: manages },
    { form: 'document', label: 'upload_document', icon: FileText, show: manages },
    { form: 'report', label: 'new_report', icon: NotebookPen, show: data.companies.length > 0 },
  ];
  const shown = items.filter((i) => i.show);
  const done = () => setForm(null);
  if (!shown.length) return null;
  return (
    <div ref={ref} className="relative ml-1.5">
      <Button variant="ink" icon={Plus} aria-expanded={open} aria-label={t('create')} onClick={() => setOpen(!open)} className="h-9 px-3"><span className="max-sm:hidden">{t('create')}</span></Button>
      {open && (
        <ul className="absolute top-11 right-0 z-40 w-60 origin-top-right animate-[pop_0.14s_ease-out] rounded-2xl bg-surface p-1.5 shadow-2xl ring-1 ring-line">
          {shown.map((i) => <li key={i.form}><button type="button" className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left hover:bg-raised" onClick={() => { setOpen(false); setForm(i.form); }}><i.icon size={18} className="text-muted" aria-hidden />{t(i.label)}</button></li>)}
        </ul>
      )}
      {form === 'project' && <ProjectForm onClose={done} onCreated={(id) => go(`/project?id=${id}`)} />}
      {form === 'task' && <TaskForm onClose={done} />}
      {form === 'transaction' && <TransactionForm onClose={done} />}
      {form === 'document' && <DocumentForm onClose={done} />}
      {form === 'report' && <ReportForm onClose={done} />}
    </div>
  );
}

const fold = (s: string) => s.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function SearchDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const data = useData();
  const me = useMe();
  const navigate = useGo();
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState('');
  const [index, setIndex] = useState(0);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  const needle = fold(q.trim());
  const match = (...s: string[]) => s.some((x) => fold(x).includes(needle));
  const projectName = new Map(data.projects.map((p) => [p.id, p.name]));
  const pages = NAV.filter((i) => !i.finance || seesFinance(me)).map((i) => ({ id: i.href.slice(1) || 'home', icon: i.icon, title: t(i.label), sub: '', href: i.href }));
  const results = needle.length < 2 ? pages : [
    ...data.projects.filter((p) => match(p.name, p.description)).slice(0, 5).map((p) => ({ id: p.id, icon: FolderKanban, title: p.name, sub: t('project'), href: `/project?id=${p.id}` })),
    ...data.companies.filter((c) => match(c.name, c.legal_name, c.tax_id, c.city)).slice(0, 4).map((c) => ({ id: c.id, icon: Building2, title: c.name, sub: t('company'), href: `/company?id=${c.id}` })),
    ...data.tasks.filter((x) => match(x.title)).slice(0, 5).map((x) => ({ id: x.id, icon: ListChecks, title: x.title, sub: projectName.get(x.project_id) ?? '', href: `/project?id=${x.project_id}` })),
    ...data.profiles.filter((p) => match(p.full_name, p.email, p.title)).slice(0, 4).map((p) => ({ id: p.id, icon: Users, title: p.full_name, sub: p.title, href: `/team?q=${encodeURIComponent(p.full_name)}` })),
    ...data.documents.filter((d) => match(d.name)).slice(0, 4).map((d) => ({ id: d.id, icon: FileText, title: d.name, sub: t(`document.${d.kind}`), href: `/documents?q=${encodeURIComponent(d.name)}` })),
  ];
  const go = (href: string) => { onClose(); navigate(href); };
  return (
    <dialog ref={ref} aria-label={t('search')} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}
      className="mt-[12vh] w-[calc(100%-1.5rem)] max-w-xl overflow-hidden rounded-2xl bg-surface shadow-2xl">
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Search size={19} className="text-muted" aria-hidden />
        <input autoFocus role="combobox" aria-expanded={results.length > 0} aria-controls="search-results" aria-activedescendant={results[index] ? `r-${results[index].id}` : undefined}
          aria-label={t('search')} placeholder={t('search_hint')} value={q} className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
          onChange={(e) => { setQ(e.target.value); setIndex(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setIndex(Math.min(index + 1, results.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setIndex(Math.max(index - 1, 0)); }
            if (e.key === 'Enter' && results[index]) go(results[index].href);
          }} />
        <IconButton icon={X} label={t('close')} onClick={onClose} />
      </div>
      {needle.length < 2 && <p className="px-5 pt-3 text-sm text-muted">{t('go_to')}</p>}
      <ul id="search-results" role="listbox" aria-label={t('results')} className="max-h-[50dvh] overflow-y-auto p-2 empty:hidden">
        {results.map((r, i) => (
          <li key={r.id} id={`r-${r.id}`} role="option" aria-selected={i === index} onMouseEnter={() => setIndex(i)} onClick={() => go(r.href)} className={cx('flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5', i === index && 'bg-raised')}>
            <r.icon size={18} className="shrink-0 text-muted" aria-hidden /><span className="min-w-0 flex-1 truncate">{r.title}</span><span className="max-w-40 truncate text-sm text-muted">{r.sub}</span>
          </li>
        ))}
      </ul>
      {!results.length && <p className="px-5 py-6 text-sm text-muted">{t('no_matches')}</p>}
    </dialog>
  );
}

function Drawer({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} aria-label={t('menu')} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}
      className="m-0 h-dvh w-72 max-w-[85vw] bg-bg open:animate-[drawer_0.2s_ease-out]">
      <div className="flex h-full flex-col">
        <div className="flex h-16 items-center justify-between pr-3 pl-5"><Brand /><IconButton icon={X} label={t('close')} onClick={onClose} /></div>
        <NavLinks onNavigate={onClose} /><SidebarFoot onNavigate={onClose} />
      </div>
    </dialog>
  );
}

function Workspace({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [drawer, setDrawer] = useState(false);
  const [search, setSearch] = useState(false);
  const path = usePathname();
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch(true); } };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  const mobile = NAV.slice(0, 3);
  return (
    <div className="lg:pl-64">
      <a href="#content" className="sr-only z-50 rounded-lg bg-brand px-4 py-2 text-brand-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3">{t('skip_to_content')}</a>
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-line bg-bg lg:flex"><div className="flex h-16 shrink-0 items-center px-5"><Brand /></div><NavLinks /><SidebarFoot /></aside>
      <header className="sticky top-0 z-10 flex h-16 items-center gap-1.5 border-b border-line bg-bg/85 px-4 backdrop-blur-md sm:px-8">
        <IconButton icon={Menu} label={t('menu')} className="-ml-2 lg:hidden" onClick={() => setDrawer(true)} />
        <button type="button" onClick={() => setSearch(true)} className="flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-lg bg-track px-3 text-sm text-muted transition hover:text-ink sm:max-w-80 sm:flex-initial sm:basis-80">
          <Search size={16} className="shrink-0" aria-hidden /><span className="truncate">{t('search')}</span><kbd className="ml-auto rounded-md bg-surface px-1.5 py-0.5 font-sans text-xs shadow-lift max-sm:hidden">Ctrl K</kbd>
        </button>
        <div className="ml-auto flex items-center gap-1"><SyncStatus /><LangThemeSwitch className="flex items-center max-sm:hidden" /><Notifications /><CreateMenu /></div>
      </header>
      <main id="content" tabIndex={-1} className="mx-auto max-w-[1400px] px-4 pt-6 pb-28 outline-none sm:px-8 lg:pb-12">{children}</main>
      <nav aria-label={t('quick_navigation')} className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-line bg-surface/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] lg:hidden">
        {mobile.map((i) => <AppLink key={i.href} href={i.href} aria-current={path === i.href ? 'page' : undefined} className={cx('flex flex-col items-center gap-1 py-2.5 text-xs font-medium', (PARENT[path] ?? path) === i.href ? 'text-brand' : 'text-muted')}><i.icon size={20} aria-hidden />{t(i.label)}</AppLink>)}
        <button type="button" onClick={() => setDrawer(true)} className="flex flex-col items-center gap-1 py-2.5 text-xs font-medium text-muted"><Menu size={20} aria-hidden />{t('menu')}</button>
      </nav>
      {drawer && <Drawer onClose={() => setDrawer(false)} />}
      {search && <SearchDialog onClose={() => setSearch(false)} />}
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const status = useStore((s) => s.status);
  const { t } = useI18n();
  useEffect(() => { registerPWA(); start(); }, []);
  return (
    <>
      {status === 'loading' && <div className="lg:pl-64" role="status" aria-label={t('loading')}><div className="fixed inset-y-0 left-0 hidden w-64 border-r border-line bg-bg lg:block" /><div className="mx-auto max-w-[1400px] px-4 pt-22 sm:px-8"><Skeleton /></div></div>}
      {status === 'signed_out' && <SignIn />}
      {status === 'recovery' && <NewPassword />}
      {status === 'no_access' && <NoAccess />}
      {status === 'ready' && <Suspense fallback={<Skeleton />}><Workspace>{children}</Workspace></Suspense>}
      <Toasts /><Confirmation />
    </>
  );
}
