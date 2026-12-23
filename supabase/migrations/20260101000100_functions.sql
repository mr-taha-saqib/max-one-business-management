-- Helper functions and triggers. Everything sits in the private "app" schema, which the API does not expose.
create schema if not exists app;
revoke all on schema app from public;
grant usage on schema app to authenticated;

-- ---------- who is calling ----------
create function app.me() returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.profiles where user_id = auth.uid() and active
$$;

create function app.my_role() returns text language sql stable security definer set search_path = '' as $$
  select role from public.profiles where user_id = auth.uid() and active
$$;

create function app.my_companies() returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce((select company_ids from public.profiles where user_id = auth.uid() and active), '{}'::uuid[])
$$;

create function app.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(app.my_role() = 'admin', false)
$$;

create function app.in_company(cid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select app.is_admin() or coalesce(cid = any (app.my_companies()), false)
$$;

create function app.manages_company(cid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select app.is_admin() or (coalesce(app.my_role() = 'manager', false) and coalesce(cid = any (app.my_companies()), false))
$$;

create function app.manages_project(pid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.projects p where p.id = pid and app.manages_company(p.company_id))
$$;

create function app.sees_project(pid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.projects p
    where p.id = pid
      and (app.manages_company(p.company_id) or p.manager_id = app.me() or app.me() = any (p.member_ids))
  )
$$;

-- ---------- housekeeping ----------
create function app.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['sections','companies','profiles','projects','tasks','project_entries','transactions','reports','documents'] loop
    execute format('create trigger zz_touch before update on public.%I for each row execute function app.touch_updated_at()', t);
  end loop;
end $$;

create function app.forget_company() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set company_ids = array_remove(company_ids, old.id) where old.id = any (company_ids);
  return old;
end $$;
create trigger forget_company after delete on public.companies for each row execute function app.forget_company();

-- ---------- accounts ----------
-- Runs when an email address is confirmed. Links the account to the profile an admin prepared.
-- The very first confirmed account becomes the admin. Anyone else gets no access.
create function app.claim_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is null or exists (select 1 from public.profiles where user_id = new.id) then
    return new;
  end if;

  update public.profiles set user_id = new.id where lower(email) = lower(new.email) and user_id is null;
  if found then return new; end if;

  perform pg_advisory_xact_lock(hashtext('holdwise-first-admin'));
  if not exists (select 1 from public.profiles where role = 'admin' and user_id is not null) then
    insert into public.profiles (user_id, full_name, email, role, title)
    values (new.id,
            coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
            new.email, 'admin', 'President');
  end if;
  return new;
end $$;
create trigger claim_profile after insert or update of email_confirmed_at on auth.users
  for each row execute function app.claim_profile();

-- The other order: the person signed up first and the admin adds the profile later.
create function app.link_account() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is null then
    update public.profiles p set user_id = u.id
    from auth.users u
    where p.id = new.id and lower(u.email) = lower(new.email) and u.email_confirmed_at is not null
      and not exists (select 1 from public.profiles x where x.user_id = u.id);
  end if;
  return null;
end $$;
create trigger link_account after insert or update of email on public.profiles
  for each row execute function app.link_account();

-- ---------- guards: rules RLS cannot express because they compare old and new values ----------
-- auth.uid() is null only for direct database work (migrations, seeds, the account trigger above).
create function app.guard_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if not app.is_admin() and (new.role, new.company_ids, new.active, new.email, new.user_id, new.title)
      is distinct from (old.role, old.company_ids, old.active, old.email, old.user_id, old.title) then
    raise exception 'Only an admin can change role, companies, email or access' using errcode = '42501';
  end if;
  -- Depth 1 is a direct request. Only app.link_account may set the account, from inside its own trigger.
  if new.user_id is distinct from old.user_id and pg_trigger_depth() = 1 then
    raise exception 'The linked account cannot be changed' using errcode = '42501';
  end if;
  if old.role = 'admin' and old.active and (new.role <> 'admin' or not new.active)
      and not exists (select 1 from public.profiles
                      where role = 'admin' and active and user_id is not null and id <> old.id) then
    raise exception 'At least one active admin is required' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger guard_profile before update on public.profiles for each row execute function app.guard_profile();

create function app.guard_project() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.company_id <> old.company_id then
    raise exception 'A project cannot move to another company' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger guard_project before update on public.projects for each row execute function app.guard_project();

create function app.guard_task() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.project_id <> old.project_id then
      raise exception 'A task cannot move to another project' using errcode = '23514';
    end if;
    if auth.uid() is not null and not app.manages_project(old.project_id)
        and (new.title, new.assignee_id, new.priority, new.due_date)
            is distinct from (old.title, old.assignee_id, old.priority, old.due_date) then
      raise exception 'Assignees can only change the status of a task' using errcode = '42501';
    end if;
  end if;
  if new.status <> 'done' then
    new.completed_at := null;
  elsif tg_op = 'INSERT' or old.status <> 'done' then
    new.completed_at := coalesce(new.completed_at, now());
  else
    new.completed_at := old.completed_at;
  end if;
  return new;
end $$;
create trigger guard_task before insert or update on public.tasks for each row execute function app.guard_task();

create function app.guard_entry() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if (new.kind, new.project_id, new.author_id) is distinct from (old.kind, old.project_id, old.author_id) then
    raise exception 'Type, project and author are fixed' using errcode = '42501';
  end if;
  if (new.title, new.body) is distinct from (old.title, old.body)
      and (old.author_id is distinct from app.me() or old.status in ('approved', 'rejected')) then
    raise exception 'Only the author can edit an open entry' using errcode = '42501';
  end if;
  if new.status is distinct from old.status then
    if old.status <> 'pending' then
      raise exception 'This request was already decided' using errcode = '23514';
    end if;
    if not app.manages_project(old.project_id) or (old.author_id = app.me() and not app.is_admin()) then
      raise exception 'You cannot decide on this request' using errcode = '42501';
    end if;
    new.decided_by := app.me();
    new.decided_at := now();
  else
    new.decided_by := old.decided_by;
    new.decided_at := old.decided_at;
  end if;
  return new;
end $$;
create trigger guard_entry before update on public.project_entries for each row execute function app.guard_entry();

create function app.guard_report() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if new.author_id is distinct from old.author_id then
    raise exception 'The author is fixed' using errcode = '42501';
  end if;
  if old.status = 'reviewed' then
    raise exception 'A reviewed report is closed' using errcode = '23514';
  end if;
  if old.author_id is distinct from app.me()
      and (new.company_id, new.type, new.period_start, new.period_end, new.summary, new.achievements, new.blockers, new.plan)
          is distinct from
          (old.company_id, old.type, old.period_start, old.period_end, old.summary, old.achievements, old.blockers, old.plan) then
    raise exception 'Only the author can edit a report' using errcode = '42501';
  end if;
  if new.status = 'reviewed' then
    if old.status <> 'submitted' or not app.manages_company(old.company_id)
        or (old.author_id = app.me() and not app.is_admin()) then
      raise exception 'You cannot review this report' using errcode = '42501';
    end if;
    new.reviewed_by := app.me();
  else
    if new.status is distinct from old.status and old.author_id is distinct from app.me() then
      raise exception 'Only the author can submit a report' using errcode = '42501';
    end if;
    new.reviewed_by := null;
  end if;
  return new;
end $$;
create trigger guard_report before update on public.reports for each row execute function app.guard_report();

-- A project linked to money or files must belong to the same company.
create function app.check_project_company() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.project_id is not null and not exists (
      select 1 from public.projects where id = new.project_id and company_id = new.company_id) then
    raise exception 'The project belongs to another company' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger check_project_company before insert or update on public.transactions for each row execute function app.check_project_company();
create trigger check_project_company before insert or update on public.documents for each row execute function app.check_project_company();

-- ---------- notifications ----------
create function app.notify(recipient uuid, kind text, label text, entity text, entity_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if recipient is null or recipient is not distinct from app.me() then return; end if;
  insert into public.notifications (recipient_id, type, label, entity, entity_id)
  values (recipient, kind, label, entity, entity_id);
end $$;

create function app.on_task() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if new.assignee_id is not null and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id) then
    perform app.notify(new.assignee_id, 'task_assigned', new.title, 'projects', new.project_id);
  end if;
  return new;
end $$;
create trigger on_task after insert or update on public.tasks for each row execute function app.on_task();

create function app.on_entry() returns trigger language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  if auth.uid() is null or new.kind <> 'approval' then return new; end if;
  if tg_op = 'INSERT' then
    select manager_id into target from public.projects where id = new.project_id;
    if target is not null and target is distinct from new.author_id then
      perform app.notify(target, 'approval_requested', new.title, 'projects', new.project_id);
    else
      perform app.notify(p.id, 'approval_requested', new.title, 'projects', new.project_id)
      from public.profiles p where p.role = 'admin' and p.active;
    end if;
  elsif new.status is distinct from old.status then
    perform app.notify(new.author_id, 'approval_' || new.status, new.title, 'projects', new.project_id);
  end if;
  return new;
end $$;
create trigger on_entry after insert or update on public.project_entries for each row execute function app.on_entry();

create function app.on_report() returns trigger language plpgsql security definer set search_path = '' as $$
declare company text;
begin
  if auth.uid() is null then return new; end if;
  select name into company from public.companies where id = new.company_id;
  if new.status = 'submitted' and (tg_op = 'INSERT' or old.status = 'draft') then
    perform app.notify(p.id, 'report_submitted', company, 'reports', new.id)
    from public.profiles p
    where p.active and (p.role = 'admin' or (p.role = 'manager' and new.company_id = any (p.company_ids)));
  elsif tg_op = 'UPDATE' and new.status = 'reviewed' and old.status <> 'reviewed' then
    perform app.notify(new.author_id, 'report_reviewed', company, 'reports', new.id);
  end if;
  return new;
end $$;
create trigger on_report after insert or update on public.reports for each row execute function app.on_report();

-- ---------- activity log ----------
create function app.log_activity() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else null end;
  act text := case tg_op when 'INSERT' then 'created' when 'DELETE' then 'deleted' else 'updated' end;
  lbl text;
  cid uuid;
  pid uuid;
begin
  if auth.uid() is null then return null; end if;
  if tg_op = 'UPDATE' and (r - 'updated_at') = (o - 'updated_at') then return null; end if;
  -- Rows deleted or unlinked together with their project are covered by the project's own entry.
  if tg_table_name <> 'projects' and coalesce(o, r) ->> 'project_id' is not null
      and (tg_op = 'DELETE' or r ->> 'project_id' is null)
      and not exists (select 1 from public.projects where id = (coalesce(o, r) ->> 'project_id')::uuid) then
    return null;
  end if;

  if tg_table_name = 'tasks' and r ->> 'status' = 'done' and (o is null or o ->> 'status' <> 'done') and tg_op = 'UPDATE' then
    act := 'completed';
  elsif tg_op = 'UPDATE' and tg_table_name = 'project_entries' and r ->> 'status' is distinct from o ->> 'status' then
    act := r ->> 'status';
  elsif tg_table_name = 'reports' and tg_op <> 'DELETE' and r ->> 'status' <> 'draft'
      and (o is null or r ->> 'status' is distinct from o ->> 'status') then
    act := r ->> 'status';
  end if;

  if tg_table_name = 'projects' then
    cid := (r ->> 'company_id')::uuid;
    pid := (r ->> 'id')::uuid;
  elsif tg_table_name in ('tasks', 'project_entries') then
    pid := (r ->> 'project_id')::uuid;
    select company_id into cid from public.projects where id = pid;
  elsif tg_table_name = 'companies' then
    cid := (r ->> 'id')::uuid;
  else
    cid := (r ->> 'company_id')::uuid;
    pid := (r ->> 'project_id')::uuid;
  end if;
  if tg_op = 'DELETE' and tg_table_name = 'projects' then pid := null; end if;
  if tg_op = 'DELETE' and tg_table_name = 'companies' then cid := null; end if;

  lbl := coalesce(r ->> 'name', r ->> 'title', nullif(r ->> 'description', ''), nullif(r ->> 'counterparty', ''),
                  (select name from public.companies where id = cid), '');

  insert into public.activity (actor_id, entity, entity_id, action, label, company_id, project_id)
  values (app.me(), tg_table_name, (r ->> 'id')::uuid, act, lbl, cid, pid);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['companies','projects','tasks','project_entries','transactions','reports','documents'] loop
    execute format('create trigger zz_log after insert or update or delete on public.%I for each row execute function app.log_activity()', t);
  end loop;
end $$;

revoke all on all functions in schema app from public;
grant execute on function app.me(), app.my_role(), app.my_companies(), app.is_admin(), app.in_company(uuid),
  app.manages_company(uuid), app.manages_project(uuid), app.sees_project(uuid) to authenticated;
