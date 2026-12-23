'use client';

import { Database, Download, HardDriveDownload, Pencil, RefreshCw, RotateCcw, Smartphone, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { PersonForm } from '@/components/forms';
import { Avatar, Badge, Button, PageHeader, Panel, Segmented } from '@/components/ui/basics';
import { confirm, run, toast } from '@/components/ui/feedback';
import { IS_DEMO } from '@/lib/config';
import { today } from '@/lib/dates';
import { download } from '@/lib/export';
import { setLang, useI18n, type MessageKey } from '@/lib/i18n';
import { isAdmin } from '@/lib/permissions';
import { install, useCanInstall, useInstalled } from '@/lib/pwa';
import { createBackup, discardRefused, parseBackup, resetDemo, restoreDemo, retryRefused, sync, useMe, useStore } from '@/lib/store';
import { setTheme, useTheme } from '@/lib/theme';

export default function SettingsPage() {
  const { t, f, lang } = useI18n();
  const me = useMe();
  const theme = useTheme();
  const canInstall = useCanInstall();
  const installed = useInstalled();
  const online = useStore((s) => s.online);
  const syncing = useStore((s) => s.syncing);
  const syncedAt = useStore((s) => s.syncedAt);
  const pending = useStore((s) => s.pending);
  const refused = useStore((s) => s.refused);
  const [editing, setEditing] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  if (!me) return null;
  const admin = isAdmin(me);

  async function restore(chosen: File | undefined) {
    if (!chosen) return;
    const backup = parseBackup(await chosen.text());
    if (file.current) file.current.value = '';
    if (!backup) { toast('error.backup', 'bad'); return; }
    if (await confirm({ title: t('restore_backup'), text: t('restore_text', { date: f.dateTime(backup.exported_at) }), action: t('restore') })) await run(() => restoreDemo(backup.data), 'restored');
  }
  const row = 'flex flex-wrap items-center justify-between gap-3 border-b border-line py-4 first:pt-0 last:border-0 last:pb-0';
  return (
    <div className="max-w-3xl">
      <PageHeader title={t('settings')} />
      <div className="space-y-5">
        <Panel title={t('profile')} action={<Button small icon={Pencil} onClick={() => setEditing(true)}>{t('edit')}</Button>}>
          <div className="flex items-center gap-4"><Avatar name={me.full_name} size={52} /><div className="min-w-0"><p className="font-medium">{me.full_name}</p><p className="truncate text-muted">{me.email}</p><p className="mt-1"><Badge>{t(`role.${me.role}`)}</Badge></p></div></div>
        </Panel>
        <Panel title={t('appearance')}>
          <div className={row}><span>{t('language')}</span><Segmented label={t('language')} value={lang} onChange={setLang} options={[{ value: 'en', label: 'English' }, { value: 'pl', label: 'Polski' }]} /></div>
          <div className={row}><span>{t('theme')}</span><Segmented label={t('theme')} value={theme} onChange={setTheme} options={[{ value: 'light', label: t('light') }, { value: 'dark', label: t('dark') }, { value: 'system', label: t('system') }]} /></div>
          <div className={row}><span className="max-w-md"><span className="block">{t('app_on_device')}</span><span className="text-sm text-muted">{t(installed ? 'app_installed' : canInstall ? 'app_can_install' : 'app_how_install')}</span></span>{canInstall && <Button icon={Smartphone} onClick={() => void install()}>{t('install_app')}</Button>}</div>
        </Panel>

        <div id="data" className="scroll-mt-24"><Panel title={<span className="flex items-center gap-2"><Database size={18} aria-hidden />{t('data_storage')}</span>}>
          <p className="max-w-[65ch]">{t(IS_DEMO ? 'storage_demo' : 'storage_live')}</p>
          {IS_DEMO && <p className="mt-3 rounded-lg bg-raised px-3 py-2 text-sm text-muted">{t('storage_connect')}</p>}
        </Panel></div>

        {!IS_DEMO && <div id="sync" className="scroll-mt-24"><Panel title={t('synchronisation')} action={<Button small icon={RefreshCw} disabled={!online || syncing} onClick={() => void sync()}>{t(syncing ? 'syncing' : 'sync_now')}</Button>}>
          <p>{syncedAt ? t('last_sync', { date: f.dateTime(syncedAt) }) : t('never_synced')} {pending > 0 && t('waiting_changes', { count: pending })}</p>
          {refused.length > 0 && <><p className="mt-4 mb-1 font-medium text-bad">{t('refused_title')}</p><p className="text-sm text-muted">{t('refused_text')}</p>
            <ul className="mt-3 divide-y divide-line rounded-xl border border-line">{refused.map((q) => (
              <li key={q.seq} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"><span className="min-w-0"><span className="block">{t(`table.${q.op.table}` as MessageKey)}, {f.dateTime(q.queued_at)}</span><span className="block text-sm wrap-break-word text-muted">{q.error}</span></span>
                <span className="flex gap-2"><Button small onClick={() => void discardRefused(q)}>{t('discard')}</Button><Button small onClick={() => void retryRefused(q)}>{t('try_again')}</Button></span></li>))}</ul></>}
        </Panel></div>}

        {admin && <Panel title={t('backup')}>
          <div className={row}><span className="max-w-md"><span className="block">{t('download_backup')}</span><span className="text-sm text-muted">{t('download_backup_text')}</span></span>
            <Button icon={HardDriveDownload} onClick={() => { download(new Blob([JSON.stringify(createBackup(), null, 2)], { type: 'application/json' }), `holdwise-backup-${today()}.json`); toast('backup_saved'); }}>{t('download')}</Button></div>
          {IS_DEMO && <>
            <div className={row}><span className="max-w-md"><span className="block">{t('restore_backup')}</span><span className="text-sm text-muted">{t('restore_hint')}</span></span><Button icon={Upload} onClick={() => file.current?.click()}>{t('choose_backup')}</Button><input ref={file} type="file" accept="application/json,.json" aria-label={t('restore_backup')} className="hidden" onChange={(e) => void restore(e.target.files?.[0])} /></div>
            <div className={row}><span className="max-w-md"><span className="block">{t('reset_demo')}</span><span className="text-sm text-muted">{t('reset_demo_hint')}</span></span><Button icon={RotateCcw} onClick={async () => { if (await confirm({ title: t('reset_demo'), text: t('reset_demo_text'), action: t('reset') })) void run(resetDemo, 'demo_reset'); }}>{t('reset')}</Button></div>
          </>}
          <p className="mt-4 flex gap-2 text-sm text-muted"><Download size={16} className="mt-0.5 shrink-0" aria-hidden />{t(IS_DEMO ? 'backup_auto_demo' : 'backup_auto_live')}</p>
        </Panel>}
      </div>
      {editing && <PersonForm person={me} onClose={() => setEditing(false)} />}
    </div>
  );
}
