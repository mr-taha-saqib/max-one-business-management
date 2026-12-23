import { applyOperation } from '../operations';
import type { Dataset } from '../types';
import type { QueuedOperation } from './local';
import { OfflineError, RejectedError, type Remote } from './remote';

export interface Outbox {
  queue(owner: string): Promise<QueuedOperation[]>;
  updateQueued(item: QueuedOperation): Promise<void>;
  dequeue(seq: number): Promise<void>;
}

export interface SyncResult { data: Dataset; sent: number; refused: number }

/**
 * One synchronisation round: send queued changes in order, read the server state,
 * then put changes that are still waiting back on top. Throws OfflineError when the server is unreachable;
 * whatever was not confirmed stays in the outbox.
 *
 * Conflicts: only changed fields are sent, so edits to different fields of a record both survive.
 * When two people change the same field, the change that reaches the server last wins.
 */
export async function synchronise(owner: string, outbox: Outbox, remote: Remote): Promise<SyncResult> {
  let sent = 0;
  let refused = 0;
  for (const item of await outbox.queue(owner)) {
    if (item.error || item.seq === undefined) continue;
    try {
      await remote.push(item.op);
      await outbox.dequeue(item.seq);
      sent++;
    } catch (e) {
      if (!(e instanceof RejectedError)) throw e instanceof OfflineError ? e : new OfflineError(String(e));
      await outbox.updateQueued({ ...item, error: e.message });
      refused++;
    }
  }
  let data = await remote.pull();
  for (const item of await outbox.queue(owner)) if (!item.error) data = applyOperation(data, item.op);
  return { data, sent, refused };
}
