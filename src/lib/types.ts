/** Row shapes match the Postgres tables one to one (see supabase/migrations). */

export type Role = 'admin' | 'manager' | 'employee';
export type ProjectStatus = 'planned' | 'active' | 'on_hold' | 'completed';
export type Priority = 'low' | 'medium' | 'high' | 'critical';
export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type EntryKind = 'note' | 'decision' | 'approval';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export type TxKind = 'income' | 'expense';
export type ReportType = 'daily' | 'weekly';
export type ReportStatus = 'draft' | 'submitted' | 'reviewed';
export type DocumentKind = 'contract' | 'invoice' | 'permit' | 'report' | 'other';

interface Base {
  id: string;
  created_at: string;
  updated_at: string;
}

export interface Section extends Omit<Base, 'created_at'> {
  slug: string;
  position: number;
  name_en: string;
  name_pl: string;
  description_en: string;
  description_pl: string;
  lead_id: string | null;
}

export interface Company extends Base {
  name: string;
  legal_name: string;
  tax_id: string;
  industry: string;
  address: string;
  city: string;
  email: string;
  phone: string;
}

export interface Profile extends Base {
  user_id: string | null;
  full_name: string;
  email: string;
  phone: string;
  title: string;
  role: Role;
  company_ids: string[];
  active: boolean;
}

export interface Project extends Base {
  name: string;
  description: string;
  company_id: string;
  section_id: string;
  manager_id: string | null;
  member_ids: string[];
  status: ProjectStatus;
  priority: Priority;
  start_date: string;
  due_date: string;
  progress: number;
  auto_progress: boolean;
  budget: number;
}

export interface Task extends Base {
  project_id: string;
  title: string;
  assignee_id: string | null;
  status: TaskStatus;
  priority: Priority;
  due_date: string | null;
  completed_at: string | null;
}

export interface ProjectEntry extends Base {
  project_id: string;
  kind: EntryKind;
  title: string;
  body: string;
  author_id: string | null;
  status: ApprovalStatus | null;
  decided_by: string | null;
  decided_at: string | null;
}

export interface Transaction extends Base {
  company_id: string;
  project_id: string | null;
  kind: TxKind;
  amount: number;
  category: string;
  occurred_on: string;
  counterparty: string;
  description: string;
}

export interface Report extends Base {
  company_id: string;
  author_id: string | null;
  type: ReportType;
  period_start: string;
  period_end: string;
  summary: string;
  achievements: string;
  blockers: string;
  plan: string;
  status: ReportStatus;
  reviewed_by: string | null;
}

export interface DocumentRow extends Base {
  company_id: string;
  project_id: string | null;
  name: string;
  kind: DocumentKind;
  storage_path: string;
  mime: string;
  size: number;
  expires_on: string | null;
  uploaded_by: string | null;
}

export type NotificationType =
  | 'task_assigned'
  | 'approval_requested'
  | 'approval_approved'
  | 'approval_rejected'
  | 'report_submitted'
  | 'report_reviewed';

export interface Notification extends Omit<Base, 'updated_at'> {
  recipient_id: string;
  type: NotificationType;
  label: string;
  entity: 'projects' | 'reports';
  entity_id: string;
  read_at: string | null;
}

export type ActivityAction =
  | 'created'
  | 'updated'
  | 'deleted'
  | 'completed'
  | 'approved'
  | 'rejected'
  | 'submitted'
  | 'reviewed';

export interface Activity extends Omit<Base, 'updated_at'> {
  actor_id: string | null;
  entity: TableName;
  entity_id: string;
  action: ActivityAction;
  label: string;
  company_id: string | null;
  project_id: string | null;
}

export interface Dataset {
  sections: Section[];
  companies: Company[];
  profiles: Profile[];
  projects: Project[];
  tasks: Task[];
  project_entries: ProjectEntry[];
  transactions: Transaction[];
  reports: Report[];
  documents: DocumentRow[];
  notifications: Notification[];
  activity: Activity[];
}

export type TableName = keyof Dataset;
export type Row<T extends TableName> = Dataset[T][number];

export const TABLES: TableName[] = [
  'sections', 'companies', 'profiles', 'projects', 'tasks', 'project_entries',
  'transactions', 'reports', 'documents', 'notifications', 'activity',
];

export const EMPTY_DATASET: Dataset = {
  sections: [], companies: [], profiles: [], projects: [], tasks: [], project_entries: [],
  transactions: [], reports: [], documents: [], notifications: [], activity: [],
};

export const PROJECT_STATUSES: ProjectStatus[] = ['planned', 'active', 'on_hold', 'completed'];
export const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'critical'];
export const TASK_STATUSES: TaskStatus[] = ['todo', 'in_progress', 'done'];
export const DOCUMENT_KINDS: DocumentKind[] = ['contract', 'invoice', 'permit', 'report', 'other'];
export const INCOME_CATEGORIES = ['sales', 'services', 'rent', 'grants', 'other_income'] as const;
export const EXPENSE_CATEGORIES = [
  'payroll', 'materials', 'subcontractors', 'transport', 'marketing', 'software', 'office', 'taxes', 'other_expense',
] as const;

export type Operation =
  | { type: 'insert'; table: TableName; id: string; row: Record<string, unknown> }
  | { type: 'update'; table: TableName; id: string; patch: Record<string, unknown> }
  | { type: 'delete'; table: TableName; id: string; storagePath?: string };
