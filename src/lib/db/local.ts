import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Dataset, Operation } from '../types';

export interface QueuedOperation {
  seq?: number;
  owner: string;
  op: Operation;
  queued_at: string;
  /** Set when the server refused the change. Refused changes wait for the person to decide. */
  error?: string;
}

export interface CachedWorkspace { data: Dataset; synced_at: string | null }

interface Schema extends DBSchema {
  workspaces: { key: string; value: CachedWorkspace };
  outbox: { key: number; value: QueuedOperation; indexes: { owner: string } };
  files: { key: string; value: Blob };
}

let connection: Promise<IDBPDatabase<Schema>> | null = null;

const db = () =>
  (connection ??= openDB<Schema>('holdwise', 1, {
    upgrade(d) {
      d.createObjectStore('workspaces');
      d.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true }).createIndex('owner', 'owner');
      d.createObjectStore('files');
    },
  }));

/** Everything that is kept in the browser: the cached workspace, unsent changes and unsent files. */
export const local = {
  async load(owner: string) {
    return (await db()).get('workspaces', owner);
  },
  async save(owner: string, value: CachedWorkspace) {
    await (await db()).put('workspaces', value, owner);
  },
  async queue(owner: string): Promise<QueuedOperation[]> {
    return (await db()).getAllFromIndex('outbox', 'owner', owner);
  },
  async enqueue(item: QueuedOperation) {
    await (await db()).add('outbox', item);
  },
  async updateQueued(item: QueuedOperation) {
    await (await db()).put('outbox', item);
  },
  async dequeue(seq: number) {
    await (await db()).delete('outbox', seq);
  },
  async getFile(id: string) {
    return (await db()).get('files', id);
  },
  async putFile(id: string, blob: Blob) {
    await (await db()).put('files', blob, id);
  },
  async deleteFile(id: string) {
    await (await db()).delete('files', id);
  },
  async wipe(owner: string) {
    const d = await db();
    await d.delete('workspaces', owner);
    for (const item of await d.getAllFromIndex('outbox', 'owner', owner)) if (item.seq) await d.delete('outbox', item.seq);
    await d.clear('files');
  },
};
