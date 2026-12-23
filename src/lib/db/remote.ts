import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { IS_DEMO, SUPABASE_KEY, SUPABASE_URL } from '../config';
import { EMPTY_DATASET, TABLES, type Dataset, type Operation, type TableName } from '../types';
import { local } from './local';

/** The server could not be reached. The change stays queued and is sent again later. */
export class OfflineError extends Error {}
/** The server answered and refused the change. Sending it again would not help. */
export class RejectedError extends Error {}

export interface Remote {
  push(op: Operation): Promise<void>;
  pull(): Promise<Dataset>;
}

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (IS_DEMO) throw new Error('Supabase is not configured');
  return (client ??= createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  }));
}

function fail(error: { message: string; code?: string }, status: number): never {
  if (!status || status === 401 || status === 408 || status === 429 || status >= 500) throw new OfflineError(error.message);
  throw new RejectedError(error.message);
}

const PAGE = 1000;

const ORDER: Partial<Record<TableName, string>> = { activity: 'created_at', notifications: 'created_at', transactions: 'occurred_on' };
/** The activity log only grows, so only its latest part is kept on the device. */
const LIMIT: Partial<Record<TableName, number>> = { activity: 500, notifications: 200 };

async function pullTable(c: SupabaseClient, table: TableName): Promise<unknown[]> {
  const rows: unknown[] = [];
  const limit = LIMIT[table] ?? Infinity;
  for (let from = 0; rows.length < limit; from += PAGE) {
    const to = Math.min(from + PAGE, limit) - 1;
    const { data, error, status } = await c.from(table).select('*')
      .order(ORDER[table] ?? 'id', { ascending: !ORDER[table] }).order('id').range(from, to);
    if (error) fail(error, status);
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return rows;
}

export const supabaseRemote: Remote = {
  async push(op) {
    const c = supabase();
    if (op.type === 'insert') {
      if (op.table === 'documents') {
        const file = await local.getFile(op.id);
        if (file) {
          const { error } = await c.storage.from('documents').upload(String(op.row.storage_path), file, {
            upsert: true, contentType: String(op.row.mime),
          });
          if (error) {
            const status = Number((error as { statusCode?: string }).statusCode ?? 0);
            fail(error, status);
          }
        }
      }
      const { error, status } = await c.from(op.table).insert(op.row);
      // A duplicate key means an earlier attempt arrived and only the answer got lost.
      if (error && !(error.code === '23505' && error.message.includes('_pkey'))) fail(error, status);
      if (op.table === 'documents') await local.deleteFile(op.id);
      return;
    }
    if (op.type === 'update') {
      const { data, error, status } = await c.from(op.table).update(op.patch).eq('id', op.id).select('id');
      if (error) fail(error, status);
      if (!data.length) throw new RejectedError('The record no longer exists, or you do not have permission to change it.');
      return;
    }
    const { data, error, status } = await c.from(op.table).delete().eq('id', op.id).select('id');
    if (error) fail(error, status);
    if (!data.length) {
      const { count } = await c.from(op.table).select('id', { count: 'exact', head: true }).eq('id', op.id);
      if (count) throw new RejectedError('You do not have permission to delete this record.');
    }
    if (op.table === 'documents' && op.storagePath) await c.storage.from('documents').remove([op.storagePath]);
  },

  async pull() {
    const c = supabase();
    const lists = await Promise.all(TABLES.map((t) => pullTable(c, t)));
    return { ...EMPTY_DATASET, ...Object.fromEntries(TABLES.map((t, i) => [t, lists[i]])) } as Dataset;
  },
};
