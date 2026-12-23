import { useSyncExternalStore } from 'react';
import { IS_DEMO } from './config';
import { today } from './dates';
import { local, type QueuedOperation } from './db/local';
import { OfflineError, supabase, supabaseRemote } from './db/remote';
import { synchronise } from './db/sync';
import { deriveEffects } from './effects';
import { samplePDF } from './export';
import { applyOperation, companyIsInUse, diff } from './operations';
import { canApply, visibleTo } from './permissions';
import { createSeed, DEMO_USERS } from './seed';
import { EMPTY_DATASET, TABLES, type Dataset, type DocumentRow, type Operation, type Profile, type Role, type Row, type TableName } from './types';

/**
 * Single source of truth for the interface. Reads always come from memory, writes go to
 * memory and IndexedDB first. In live mode they are also queued for Supabase.
 */

export type Status = 'loading' | 'signed_out' | 'no_access' | 'recovery' | 'ready';

export interface State {
  status: Status;
  me: Profile | null;
  /** Only what the signed-in person may read. */
  data: Dataset;
  online: boolean;
  syncing: boolean;
  syncedAt: string | null;
  syncError: string | null;
  pending: number;
  refused: QueuedOperation[];
}

export type StoreErrorCode = 'forbidden' | 'in_use' | 'storage' | 'last_admin';
export class StoreError extends Error {
  constructor(public code: StoreErrorCode) { super(code); }
}

const DEMO_OWNER = 'demo';
const DEMO_SESSION = 'holdwise-demo-user';
const LAST_USER = 'holdwise-last-user';

const initial: State = {
  status: 'loading', me: null, data: EMPTY_DATASET, online: true,
  syncing: false, syncedAt: null, syncError: null, pending: 0, refused: [],
};

let state = initial;
let all: Dataset = EMPTY_DATASET;
let owner = '';
let started = false;
let channel: BroadcastChannel | null = null;
let saving: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};

export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => select(state), () => select(initial));
}
export const useData = () => useStore((s) => s.data);
export const useMe = () => useStore((s) => s.me);

const storage = {
  get(key: string) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key: string, v: string | null) {
    try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, v); } catch { /* private mode */ }
  },
};

function show(data: Dataset, extra: Partial<State> = {}) {
  all = data;
  const me = state.me ? data.profiles.find((p) => p.id === state.me!.id) ?? state.me : null;
  set({ me, data: visibleTo(me, data), ...extra });
}

function persist(): Promise<void> {
  const [o, value] = [owner, { data: all, synced_at: state.syncedAt }];
  saving = saving.catch(() => {}).then(() => local.save(o, value)).then(() => { channel?.postMessage(o); });
  return saving;
}

// ---------------------------------------------------------------- start-up

export function start() {
  if (started) return;
  started = true;
  set({ online: navigator.onLine });
  window.addEventListener('online', () => { set({ online: true }); void sync(); });
  window.addEventListener('offline', () => set({ online: false }));

  if ('BroadcastChannel' in window) {
    channel = new BroadcastChannel('holdwise');
    channel.onmessage = async (e) => {
      if (e.data !== owner || state.status !== 'ready') return;
      const cached = await local.load(owner);
      if (cached) show(cached.data, { syncedAt: cached.synced_at });
      await readQueue();
    };
  }
  void (IS_DEMO ? startDemo() : startLive());
}

function openAs(me: Profile) {
  set({ me });
  show(all, { status: 'ready' });
}

async function startDemo() {
  owner = DEMO_OWNER;
  let data: Dataset | undefined;
  try { data = (await local.load(DEMO_OWNER))?.data; } catch { /* storage blocked: work in memory */ }
  if (!data) {
    data = createSeed(today());
    all = data;
    await persist().catch(() => {});
  }
  all = data;
  const id = storage.get(DEMO_SESSION);
  const me = data.profiles.find((p) => p.id === id && p.active);
  if (me) openAs(me);
  else set({ status: 'signed_out' });
}

async function startLive() {
  const auth = supabase().auth;
  auth.onAuthStateChange((event, session) => {
    // Supabase calls must not run inside this callback, so the work is deferred.
    setTimeout(() => {
      if (event === 'PASSWORD_RECOVERY') set({ status: 'recovery' });
      else if (event === 'SIGNED_OUT') closeWorkspace();
      else if (event === 'SIGNED_IN' && session && owner !== session.user.id && state.status !== 'recovery') void openWorkspace(session.user.id);
    }, 0);
  });
  const { data } = await auth.getSession();
  if (state.status === 'recovery') return;
  const user = data.session?.user.id ?? (navigator.onLine ? null : storage.get(LAST_USER));
  if (user) await openWorkspace(user);
  else set({ status: 'signed_out' });

  setInterval(() => { if (document.visibilityState === 'visible') void sync(); }, 60_000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void sync(); });
}

async function openWorkspace(userId: string) {
  if (owner === userId) return;
  owner = userId;
  storage.set(LAST_USER, userId);
  set({ status: 'loading', me: null });
  const cached = await local.load(userId).catch(() => undefined);
  const me = cached?.data.profiles.find((p) => p.user_id === userId && p.active);
  if (cached && me) {
    all = cached.data;
    set({ syncedAt: cached.synced_at });
    openAs(me);
  }
  await readQueue();
  await sync();
}

function closeWorkspace() {
  owner = '';
  all = EMPTY_DATASET;
  set({ ...initial, status: 'signed_out', online: navigator.onLine });
}

// ---------------------------------------------------------------- sync (live mode)

async function readQueue() {
  if (IS_DEMO || !owner) return;
  const queue = await local.queue(owner);
  set({ pending: queue.filter((q) => !q.error).length, refused: queue.filter((q) => q.error) });
}

const exclusive = <T>(work: () => Promise<T>): Promise<T> =>
  'locks' in navigator ? navigator.locks.request('holdwise-sync', work) as Promise<T> : work();

let again = false;
export async function sync(): Promise<void> {
  if (IS_DEMO || !owner) return;
  if (state.syncing) { again = true; return; }
  const current = owner;
  set({ syncing: true });
  try {
    const { data } = await exclusive(() => synchronise(current, local, supabaseRemote));
    if (owner !== current) return;
    const me = data.profiles.find((p) => p.user_id === current && p.active);
    if (!me) { set({ status: 'no_access', me: null, data: EMPTY_DATASET }); return; }
    all = data;
    set({ syncedAt: new Date().toISOString(), syncError: null });
    openAs(me);
    await persist();
  } catch (e) {
    if (owner !== current) return;
    set({ syncError: e instanceof OfflineError ? e.message : String(e) });
    if (state.status === 'loading') set({ status: 'no_access' });
  } finally {
    set({ syncing: false });
    await readQueue().catch(() => {});
    if (again) { again = false; void sync(); }
  }
}

export async function retryRefused(item: QueuedOperation) {
  await local.updateQueued({ ...item, error: undefined });
  await sync();
}
export async function discardRefused(item: QueuedOperation) {
  if (item.seq !== undefined) await local.dequeue(item.seq);
  if (item.op.table === 'documents' && item.op.type === 'insert') await local.deleteFile(item.op.id);
  await readQueue();
}

// ---------------------------------------------------------------- changes

async function commit(op: Operation) {
  const me = state.me;
  if (!me || !canApply(me, all, op)) throw new StoreError('forbidden');
  const before = all;
  if (!IS_DEMO) {
    try { await local.enqueue({ owner, op, queued_at: new Date().toISOString() }); } catch { throw new StoreError('storage'); }
  }
  let next = applyOperation(all, op);
  if (IS_DEMO) {
    for (const effect of deriveEffects(before, next, op, me, new Date().toISOString(), () => crypto.randomUUID())) {
      next = applyOperation(next, effect);
    }
  }
  show(next);
  try { await persist(); } catch { if (IS_DEMO) throw new StoreError('storage'); }
  if (!IS_DEMO) { await readQueue(); void sync(); }
}

type Fields<T extends TableName> = Omit<Row<T>, 'id' | 'created_at' | 'updated_at'>;

export async function create<T extends TableName>(table: T, fields: Fields<T>, id: string = crypto.randomUUID()): Promise<string> {
  const now = new Date().toISOString();
  await commit({ type: 'insert', table, id, row: { ...fields, id, created_at: now, updated_at: now } });
  return id;
}

export async function update<T extends TableName>(table: T, id: string, fields: Partial<Fields<T>>): Promise<void> {
  const row = (all[table] as Row<T>[]).find((r) => r.id === id);
  if (!row) return;
  const patch = diff<T>(row, fields as Partial<Row<T>>) as Record<string, unknown>;
  if (!Object.keys(patch).length) return;
  if (table === 'profiles') {
    const p = row as Profile;
    const demoted = p.role === 'admin' && ((patch.role && patch.role !== 'admin') || patch.active === false);
    if (demoted && !all.profiles.some((o) => o.id !== id && o.role === 'admin' && o.active)) throw new StoreError('last_admin');
  }
  await commit({ type: 'update', table, id, patch });
}

export async function remove(table: TableName, id: string): Promise<void> {
  if (table === 'companies' && companyIsInUse(all, id)) throw new StoreError('in_use');
  const doc = table === 'documents' ? all.documents.find((d) => d.id === id) : undefined;
  await commit({ type: 'delete', table, id, ...(doc ? { storagePath: doc.storage_path } : {}) });
  if (doc && IS_DEMO) await local.deleteFile(id).catch(() => {});
}

export async function markNotificationsRead() {
  const now = new Date().toISOString();
  for (const n of state.data.notifications.filter((x) => !x.read_at)) await update('notifications', n.id, { read_at: now });
}

// ---------------------------------------------------------------- files

export async function addDocument(file: File, fields: Pick<DocumentRow, 'company_id' | 'project_id' | 'name' | 'kind' | 'expires_on'>) {
  const id = crypto.randomUUID();
  const safeName = file.name.normalize('NFKD').replace(/[^\w.-]+/g, '-').slice(-80) || 'file';
  try { await local.putFile(id, file); } catch { throw new StoreError('storage'); }
  try {
    await create('documents', {
      ...fields, storage_path: `${fields.company_id}/${id}/${safeName}`,
      mime: file.type || 'application/octet-stream', size: file.size, uploaded_by: state.me?.id ?? null,
    }, id);
  } catch (e) {
    await local.deleteFile(id);
    throw e;
  }
}

export async function readDocument(doc: DocumentRow): Promise<Blob> {
  const stored = await local.getFile(doc.id);
  if (stored) return stored;
  if (IS_DEMO) return new Blob([samplePDF(doc.name) as BlobPart], { type: 'application/pdf' });
  const { data, error } = await supabase().storage.from('documents').download(doc.storage_path);
  if (error) throw error;
  return data;
}

// ---------------------------------------------------------------- session

export function demoSignIn(role: Role) {
  const id = DEMO_USERS[role];
  const me = all.profiles.find((p) => p.id === id && p.active) ?? all.profiles.find((p) => p.role === role && p.active);
  if (!me) return false;
  storage.set(DEMO_SESSION, me.id);
  openAs(me);
  return true;
}

export async function signOut() {
  if (IS_DEMO) {
    storage.set(DEMO_SESSION, null);
    set({ status: 'signed_out', me: null, data: EMPTY_DATASET });
    return;
  }
  const leaving = owner;
  // "local" also works without a connection. The cached copy is removed from this device.
  await supabase().auth.signOut({ scope: 'local' });
  closeWorkspace();
  storage.set(LAST_USER, null);
  await local.wipe(leaving).catch(() => {});
}

export function finishRecovery(userId: string) {
  set({ status: 'loading' });
  return openWorkspace(userId);
}

// ---------------------------------------------------------------- backup

export interface Backup { app: 'holdwise'; version: 1; exported_at: string; data: Dataset }

/** Everything the signed-in person can read. File contents are not included. */
export const createBackup = (): Backup => ({ app: 'holdwise', version: 1, exported_at: new Date().toISOString(), data: state.data });

export function parseBackup(text: string): Backup | null {
  try {
    const b = JSON.parse(text) as Backup;
    const ok = b.app === 'holdwise' && b.version === 1 && TABLES.every((t) => Array.isArray(b.data?.[t])) &&
      b.data.profiles.some((p) => p.role === 'admin' && p.active);
    return ok ? b : null;
  } catch { return null; }
}

export async function restoreDemo(data: Dataset) {
  if (!IS_DEMO) throw new StoreError('forbidden');
  const me = data.profiles.find((p) => p.id === state.me?.id && p.active);
  show(data);
  await persist();
  if (!me) await signOut();
}

export const resetDemo = () => restoreDemo(createSeed(today()));
