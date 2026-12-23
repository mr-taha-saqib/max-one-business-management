import { describe, expect, it } from 'vitest';
import type { QueuedOperation } from '@/lib/db/local';
import { OfflineError, RejectedError, type Remote } from '@/lib/db/remote';
import { synchronise, type Outbox } from '@/lib/db/sync';
import { applyOperation } from '@/lib/operations';
import { EMPTY_DATASET, type Company, type Dataset, type Operation } from '@/lib/types';

function outbox(ops: Operation[]) {
  let items: QueuedOperation[] = ops.map((op, i) => ({ seq: i + 1, owner: 'me', op, queued_at: '' }));
  const box: Outbox = {
    queue: async () => [...items],
    updateQueued: async (x) => { items = items.map((i) => (i.seq === x.seq ? x : i)); },
    dequeue: async (seq) => { items = items.filter((i) => i.seq !== seq); },
  };
  return { box, items: () => items, add: (op: Operation) => { items = [...items, { seq: 99, owner: 'me', op, queued_at: '' }]; } };
}
function server(push?: (op: Operation) => void, onPull?: () => void) {
  let data: Dataset = EMPTY_DATASET;
  const remote: Remote = {
    push: async (op) => { push?.(op); data = applyOperation(data, op); },
    pull: async () => { const snapshot = data; onPull?.(); return snapshot; },
  };
  return { remote, data: () => data };
}
const add = (id: string): Operation => ({ type: 'insert', table: 'companies', id, row: { id, name: id } });
const names = (d: Dataset) => d.companies.map((c: Company) => c.name).sort();

describe('synchronisation', () => {
  it('sends queued changes in order and empties the queue', async () => {
    const q = outbox([add('a'), { type: 'update', table: 'companies', id: 'a', patch: { name: 'renamed' } }]);
    const s = server();
    const r = await synchronise('me', q.box, s.remote);
    expect(names(r.data)).toEqual(['renamed']);
    expect(r).toMatchObject({ sent: 2, refused: 0 });
    expect(q.items()).toHaveLength(0);
  });
  it('keeps everything from the first unsent change when the connection drops', async () => {
    const q = outbox([add('a'), add('b'), add('c')]);
    const s = server((op) => { if (op.id === 'b') throw new OfflineError('gone'); });
    await expect(synchronise('me', q.box, s.remote)).rejects.toBeInstanceOf(OfflineError);
    expect(q.items().map((i) => i.op.id)).toEqual(['b', 'c']);
  });
  it('sets a refused change aside, carries on and does not send it again', async () => {
    const q = outbox([add('a'), add('b')]);
    let attempts = 0;
    const s = server((op) => { if (op.id === 'a') { attempts++; throw new RejectedError('not allowed'); } });
    const r = await synchronise('me', q.box, s.remote);
    expect(names(r.data)).toEqual(['b']);
    expect(q.items()).toMatchObject([{ op: { id: 'a' }, error: 'not allowed' }]);
    await synchronise('me', q.box, s.remote);
    expect(attempts).toBe(1);
  });
  it('does not lose a change made while the server state is loading', async () => {
    const q = outbox([]);
    const s = server(undefined, () => q.add(add('late')));
    expect(names((await synchronise('me', q.box, s.remote)).data)).toEqual(['late']);
    expect(q.items()).toHaveLength(1);
  });
});
