-- Holdwise: tables, constraints and indexes
create extension if not exists pgcrypto;

create table public.sections (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  position int not null unique check (position between 1 and 8),
  name_en text not null check (length(trim(name_en)) > 0),
  name_pl text not null check (length(trim(name_pl)) > 0),
  description_en text not null default '',
  description_pl text not null default '',
  lead_id uuid,
  updated_at timestamptz not null default now()
);

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  legal_name text not null default '',
  tax_id text not null default '',
  industry text not null default '',
  address text not null default '',
  city text not null default '',
  email text not null default '',
  phone text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A profile can exist before its owner has an account. The admin adds the person by email,
-- and the profile is linked to auth.users once that address is confirmed.
create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete set null,
  full_name text not null check (length(trim(full_name)) > 0),
  email text not null check (position('@' in email) > 1),
  phone text not null default '',
  title text not null default '',
  role text not null default 'employee' check (role in ('admin', 'manager', 'employee')),
  company_ids uuid[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (lower(email));
create index profiles_company_ids_idx on public.profiles using gin (company_ids);

alter table public.sections
  add constraint sections_lead_fk foreign key (lead_id) references public.profiles (id) on delete set null;

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  description text not null default '',
  company_id uuid not null references public.companies (id) on delete restrict,
  section_id uuid not null references public.sections (id) on delete restrict,
  manager_id uuid references public.profiles (id) on delete set null,
  member_ids uuid[] not null default '{}',
  status text not null default 'planned' check (status in ('planned', 'active', 'on_hold', 'completed')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'critical')),
  start_date date not null,
  due_date date not null,
  progress int not null default 0 check (progress between 0 and 100),
  auto_progress boolean not null default true,
  budget numeric(14, 2) not null default 0 check (budget >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (due_date >= start_date)
);
create index projects_company_idx on public.projects (company_id);
create index projects_section_idx on public.projects (section_id);
create index projects_members_idx on public.projects using gin (member_ids);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  assignee_id uuid references public.profiles (id) on delete set null,
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'critical')),
  due_date date,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tasks_project_idx on public.tasks (project_id);
create index tasks_assignee_idx on public.tasks (assignee_id);

create table public.project_entries (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  kind text not null check (kind in ('note', 'decision', 'approval')),
  title text not null check (length(trim(title)) > 0),
  body text not null default '',
  author_id uuid references public.profiles (id) on delete set null,
  status text check (status in ('pending', 'approved', 'rejected')),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'approval') = (status is not null))
);
create index project_entries_project_idx on public.project_entries (project_id);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete restrict,
  project_id uuid references public.projects (id) on delete set null,
  kind text not null check (kind in ('income', 'expense')),
  amount numeric(14, 2) not null check (amount > 0),
  category text not null,
  occurred_on date not null,
  counterparty text not null default '',
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index transactions_company_date_idx on public.transactions (company_id, occurred_on desc);
create index transactions_project_idx on public.transactions (project_id);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete restrict,
  author_id uuid references public.profiles (id) on delete set null,
  type text not null check (type in ('daily', 'weekly')),
  period_start date not null,
  period_end date not null,
  summary text not null check (length(trim(summary)) > 0),
  achievements text not null default '',
  blockers text not null default '',
  plan text not null default '',
  status text not null default 'draft' check (status in ('draft', 'submitted', 'reviewed')),
  reviewed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start)
);
create index reports_company_idx on public.reports (company_id, period_start desc);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete restrict,
  project_id uuid references public.projects (id) on delete set null,
  name text not null check (length(trim(name)) > 0),
  kind text not null default 'other' check (kind in ('contract', 'invoice', 'permit', 'report', 'other')),
  storage_path text not null unique,
  mime text not null default 'application/octet-stream',
  size bigint not null default 0 check (size >= 0),
  expires_on date,
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index documents_company_idx on public.documents (company_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('task_assigned', 'approval_requested', 'approval_approved',
                                     'approval_rejected', 'report_submitted', 'report_reviewed')),
  label text not null default '',
  entity text not null check (entity in ('projects', 'reports')),
  entity_id uuid not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc);

create table public.activity (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  entity text not null,
  entity_id uuid not null,
  action text not null,
  label text not null default '',
  company_id uuid references public.companies (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index activity_created_idx on public.activity (created_at desc);

-- The eight independent project sections. Admins can rename them in the app.
insert into public.sections (id, slug, position, name_en, name_pl, description_en, description_pl) values
  ('00000000-0000-4000-8000-000000000101', 'construction', 1, 'Construction', 'Budownictwo', 'Building sites, fit-outs and civil works', 'Budowy, wykończenia i roboty inżynieryjne'),
  ('00000000-0000-4000-8000-000000000102', 'real-estate', 2, 'Real estate', 'Nieruchomości', 'Acquisition, leasing and property management', 'Zakup, najem i zarządzanie nieruchomościami'),
  ('00000000-0000-4000-8000-000000000103', 'logistics', 3, 'Logistics', 'Logistyka', 'Fleet, warehousing and freight', 'Flota, magazyny i spedycja'),
  ('00000000-0000-4000-8000-000000000104', 'retail', 4, 'Retail', 'Handel', 'Stores, e-commerce and purchasing', 'Sklepy, e-commerce i zakupy'),
  ('00000000-0000-4000-8000-000000000105', 'hospitality', 5, 'Hospitality', 'Hotelarstwo', 'Hotels, restaurants and events', 'Hotele, restauracje i wydarzenia'),
  ('00000000-0000-4000-8000-000000000106', 'technology', 6, 'Technology', 'Technologia', 'Software, data and internal systems', 'Oprogramowanie, dane i systemy wewnętrzne'),
  ('00000000-0000-4000-8000-000000000107', 'energy', 7, 'Energy', 'Energetyka', 'Solar farms, storage and grid work', 'Farmy słoneczne, magazyny energii i sieci'),
  ('00000000-0000-4000-8000-000000000108', 'consulting', 8, 'Consulting', 'Doradztwo', 'Advisory work for outside clients', 'Usługi doradcze dla klientów zewnętrznych');
