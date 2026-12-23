import type { Dataset, Operation, Row, TableName } from './types';

type AnyRow = { id: string } & Record<string, unknown>;

/** Applies a change to a dataset and returns a new one. Follows the foreign key rules of the database. */
export function applyOperation(data: Dataset, op: Operation): Dataset {
  const rows = data[op.table] as unknown as AnyRow[];
  let next: AnyRow[];
  if (op.type === 'insert') {
    const row = op.row as AnyRow;
    next = rows.some((r) => r.id === op.id) ? rows.map((r) => (r.id === op.id ? row : r)) : [row, ...rows];
  } else if (op.type === 'update') {
    next = rows.map((r) => (r.id === op.id ? { ...r, ...op.patch } : r));
  } else {
    next = rows.filter((r) => r.id !== op.id);
  }
  const result = { ...data, [op.table]: next } as Dataset;

  if (op.type === 'delete' && op.table === 'projects') {
    const unlink = <T extends { project_id: string | null }>(list: T[]) =>
      list.map((r) => (r.project_id === op.id ? { ...r, project_id: null } : r));
    result.tasks = result.tasks.filter((t) => t.project_id !== op.id);
    result.project_entries = result.project_entries.filter((e) => e.project_id !== op.id);
    result.activity = result.activity.filter((a) => a.project_id !== op.id);
    result.transactions = unlink(result.transactions);
    result.documents = unlink(result.documents);
  }
  if (op.type === 'delete' && op.table === 'companies') {
    result.profiles = result.profiles.map((p) =>
      p.company_ids.includes(op.id) ? { ...p, company_ids: p.company_ids.filter((c) => c !== op.id) } : p,
    );
    result.activity = result.activity.filter((a) => a.company_id !== op.id);
  }
  return result;
}

/** Records that keep a company from being deleted. */
export function companyIsInUse(data: Dataset, companyId: string): boolean {
  return (['projects', 'transactions', 'documents', 'reports'] as const).some((table) =>
    (data[table] as { company_id: string }[]).some((r) => r.company_id === companyId),
  );
}

/** Keeps only the fields that really changed, so two people can edit different fields of one record. */
export function diff<T extends TableName>(before: Row<T>, patch: Partial<Row<T>>): Partial<Row<T>> {
  return Object.fromEntries(
    Object.entries(patch).filter(([k, v]) => JSON.stringify((before as unknown as Record<string, unknown>)[k]) !== JSON.stringify(v)),
  ) as Partial<Row<T>>;
}
