-- Behaviour of accounts, Row Level Security and triggers. Any failed check aborts the run.
\set QUIET on
\set ON_ERROR_STOP on
set client_min_messages = warning;

create schema t;
grant usage on schema t to authenticated, anon;
create table t.passed (n int);
insert into t.passed values (0);
grant select, update on t.passed to authenticated, anon;

create function t.ok(result boolean, name text) returns void language plpgsql as $$
begin
  if result is distinct from true then raise exception 'FAILED: %', name; end if;
  update t.passed set n = n + 1;
end $$;
-- Passes when the statement raises an error, or changes no rows.
create function t.denied(statement text, name text) returns void language plpgsql as $$
declare n int;
begin
  begin
    execute statement;
    get diagnostics n = row_count;
  exception when others then n := 0;
  end;
  perform t.ok(n = 0, name);
end $$;
create function t.allowed(statement text, name text) returns void language plpgsql as $$
declare n int;
begin
  execute statement;
  get diagnostics n = row_count;
  perform t.ok(n > 0, name);
end $$;
create function t.act_as(person uuid) returns void language sql security definer as $$
  select set_config('request.jwt.claim.sub', (select user_id::text from public.profiles where id = person), false)
$$;
grant execute on all functions in schema t to authenticated, anon;

\set admin    '''00000000-0000-4000-8000-000000300001'''
\set manager  '''00000000-0000-4000-8000-000000300002'''
\set employee '''00000000-0000-4000-8000-000000300006'''
\set mate     '''00000000-0000-4000-8000-000000300007'''
\set c1 '''00000000-0000-4000-8000-000000200001'''
\set c2 '''00000000-0000-4000-8000-000000200002'''
\set p1 '''00000000-0000-4000-8000-000000400001'''
\set p5 '''00000000-0000-4000-8000-000000400005'''
\set p6 '''00000000-0000-4000-8000-000000400006'''

-- ---------- accounts ----------
-- The Auth service writes users with its own limited role, so the trigger must work for it too.
set role auth_service;
insert into auth.users (email) values ('maksymilian.nowak@holdwise.example');
reset role;
select t.ok(not exists (select 1 from public.profiles where user_id is not null), 'unconfirmed email gets nothing');
set role auth_service;
update auth.users set email_confirmed_at = now();
reset role;
select t.ok((select user_id is not null from public.profiles where id = :admin), 'confirmed email is linked to the prepared profile');
insert into auth.users (email, email_confirmed_at) select upper(email), now() from public.profiles where id in (:manager, :employee, :mate);
select t.ok((select count(*) = 4 from public.profiles where user_id is not null), 'email match ignores letter case');
insert into auth.users (email, email_confirmed_at) values ('stranger@other.example', now());
select t.ok(not exists (select 1 from public.profiles where email = 'stranger@other.example'), 'a stranger gets no profile once an admin exists');

-- ---------- anonymous ----------
set role anon;
select t.denied('select * from public.companies', 'anonymous cannot read companies');
select t.denied('select * from public.profiles', 'anonymous cannot read profiles');
reset role;

-- ---------- stranger ----------
select set_config('request.jwt.claim.sub', (select id::text from auth.users where email = 'stranger@other.example'), false) \g /dev/null
set role authenticated;
select t.ok((select count(*) = 0 from public.companies) and (select count(*) = 0 from public.profiles) and (select count(*) = 0 from public.projects)
  and (select count(*) = 0 from public.transactions) and (select count(*) = 0 from public.sections), 'a stranger reads nothing');
select t.denied($$insert into public.profiles (full_name, email, role) values ('x', 'x@x.example', 'admin')$$, 'a stranger cannot create a profile');
reset role;

-- ---------- employee ----------
select t.act_as(:employee) \g /dev/null
set role authenticated;
select t.ok((select count(*) = 1 from public.companies), 'employee sees own company only');
select t.ok((select count(*) = 0 from public.transactions), 'employee sees no transactions');
select t.ok((select count(*) = 2 from public.projects), 'employee sees own projects only');
select t.ok((select count(*) = 0 from public.documents where kind = 'contract'), 'employee sees no contracts');
select t.ok((select count(*) > 0 from public.documents), 'employee sees other project files');
select t.ok((select count(*) = 0 from public.activity where entity in ('transactions', 'documents', 'companies')), 'activity does not leak money or files');
select t.denied(format('update public.profiles set role = ''admin'' where id = %L', :employee), 'employee cannot become admin');
select t.denied(format('update public.profiles set company_ids = array[%L]::uuid[] where id = %L', :c2, :employee), 'employee cannot join another company');
select t.allowed(format('update public.profiles set phone = ''1'' where id = %L', :employee), 'employee can change own phone');
select t.denied(format('update public.profiles set phone = ''1'' where id = %L', :mate), 'employee cannot change a colleague');
select t.allowed(format('update public.tasks set status = ''done'' where assignee_id = %L and status <> ''done''', :employee), 'employee can finish own task');
select t.ok((select count(*) = 0 from public.tasks where assignee_id = :employee and completed_at is null), 'finish time is set by the server');
select t.denied(format('update public.tasks set title = ''x'' where assignee_id = %L', :employee), 'employee cannot rename a task');
select t.denied(format('update public.tasks set status = ''done'' where assignee_id = %L', :mate), 'employee cannot finish the task of a colleague');
select t.denied(format('insert into public.tasks (project_id, title) values (%L, ''x'')', :p1), 'employee cannot add tasks');
select t.denied(format('delete from public.projects where id = %L', :p1), 'employee cannot delete a project');
select t.denied(format('insert into public.transactions (company_id, kind, amount, category, occurred_on) values (%L, ''income'', 1, ''sales'', now())', :c1), 'employee cannot record money');
select t.allowed(format('insert into public.project_entries (id, project_id, kind, title, author_id, status) values (''00000000-0000-4000-8000-0000000000aa'', %L, ''approval'', ''New request'', %L, ''pending'')', :p1, :employee), 'employee can request approval');
select t.denied(format('insert into public.project_entries (project_id, kind, title, author_id, status) values (%L, ''approval'', ''x'', %L, ''approved'')', :p1, :employee), 'employee cannot insert an approved request');
select t.denied(format('insert into public.project_entries (project_id, kind, title, author_id) values (%L, ''note'', ''x'', %L)', :p1, :mate), 'employee cannot write as someone else');
select t.denied(format('insert into public.project_entries (project_id, kind, title, author_id) values (%L, ''decision'', ''x'', %L)', :p1, :employee), 'employee cannot record a decision');
select t.denied(format('insert into public.project_entries (project_id, kind, title, author_id) values (%L, ''note'', ''x'', %L)', :p6, :employee), 'employee cannot write in a foreign project');
select t.denied($$update public.project_entries set status = 'approved' where id = '00000000-0000-4000-8000-0000000000aa'$$, 'employee cannot approve');
select t.allowed(format('insert into public.reports (id, company_id, author_id, type, period_start, period_end, summary, status) values (''00000000-0000-4000-8000-0000000000bb'', %L, %L, ''daily'', now(), now(), ''s'', ''submitted'')', :c1, :employee), 'employee can submit a report');
select t.denied($$update public.reports set status = 'reviewed' where id = '00000000-0000-4000-8000-0000000000bb'$$, 'employee cannot review own report');
select t.denied(format('insert into public.reports (company_id, author_id, type, period_start, period_end, summary) values (%L, %L, ''daily'', now(), now(), ''s'')', :c2, :employee), 'employee cannot report for another company');
select t.denied($$insert into public.notifications (recipient_id, type, entity, entity_id) select id, 'task_assigned', 'projects', id from public.profiles$$, 'nobody can forge notifications');
select t.denied($$insert into public.activity (entity, entity_id, action) values ('projects', gen_random_uuid(), 'created')$$, 'nobody can forge activity');
select t.denied(format('insert into storage.objects (bucket_id, name) values (''documents'', %L)', :c1 || '/a/b.pdf'), 'employee cannot upload files');
select t.denied('select app.notify(null, '''', '''', '''', null)', 'internal functions are not callable');
reset role;

-- ---------- manager ----------
select t.act_as(:manager) \g /dev/null
set role authenticated;
select t.ok((select count(*) = 2 from public.companies), 'manager sees own companies');
select t.ok((select count(*) > 0 from public.transactions) and (select count(*) = 0 from public.transactions where company_id = :c2), 'manager sees money of own companies only');
select t.ok((select count(*) >= 2 from public.notifications where type = 'approval_requested'), 'manager was told about the request');
select t.ok((select count(*) >= 2 from public.notifications where type = 'report_submitted'), 'manager was told about the report');
select t.denied($$update public.notifications set label = 'x'$$, 'only the read mark of a notification can change');
select t.allowed($$update public.notifications set read_at = now()$$, 'notifications can be marked as read');
select t.allowed($$update public.project_entries set status = 'approved' where id = '00000000-0000-4000-8000-0000000000aa'$$, 'manager can approve');
select t.ok((select decided_by = :manager and decided_at is not null from public.project_entries where id = '00000000-0000-4000-8000-0000000000aa'), 'the server records who decided');
select t.denied($$update public.project_entries set status = 'rejected' where id = '00000000-0000-4000-8000-0000000000aa'$$, 'a decision is final');
select t.denied($$delete from public.project_entries where id = '00000000-0000-4000-8000-0000000000aa'$$, 'manager cannot delete a decided request');
select t.allowed(format('insert into public.project_entries (id, project_id, kind, title, author_id, status) values (''00000000-0000-4000-8000-0000000000cc'', %L, ''approval'', ''Mine'', %L, ''pending'')', :p1, :manager), 'manager can request approval');
select t.denied($$update public.project_entries set status = 'approved' where id = '00000000-0000-4000-8000-0000000000cc'$$, 'manager cannot approve own request');
select t.denied($$update public.reports set summary = 'changed' where id = '00000000-0000-4000-8000-0000000000bb'$$, 'manager cannot rewrite a report');
select t.allowed($$update public.reports set status = 'reviewed' where id = '00000000-0000-4000-8000-0000000000bb'$$, 'manager can review a report');
select t.allowed(format('insert into public.tasks (project_id, title, assignee_id) values (%L, ''Fresh task'', %L)', :p1, :employee), 'manager can add a task');
select t.denied(format('insert into public.tasks (project_id, title) values (%L, ''x'')', :p5), 'manager cannot add a task elsewhere');
select t.allowed(format('insert into public.transactions (company_id, project_id, kind, amount, category, occurred_on) values (%L, %L, ''income'', 10.55, ''sales'', now())', :c1, :p1), 'manager can record money');
select t.denied(format('insert into public.transactions (company_id, kind, amount, category, occurred_on) values (%L, ''income'', 1, ''sales'', now())', :c2), 'manager cannot record money elsewhere');
select t.denied(format('insert into public.transactions (company_id, project_id, kind, amount, category, occurred_on) values (%L, %L, ''income'', 1, ''sales'', now())', :c1, :p5), 'money cannot point to a project of another company');
select t.denied(format('update public.transactions set company_id = %L', :c2), 'money cannot move to a foreign company');
select t.denied(format('update public.projects set company_id = %L where id = %L', '00000000-0000-4000-8000-000000200005', :p1), 'a project cannot change company');
select t.denied($$insert into public.companies (name) values ('x')$$, 'manager cannot add companies');
select t.denied($$insert into public.profiles (full_name, email) values ('x', 'y@x.example')$$, 'manager cannot add people');
select t.denied(format('update public.profiles set role = ''admin'' where id = %L', :manager), 'manager cannot become admin');
select t.allowed(format('insert into storage.objects (bucket_id, name) values (''documents'', %L)', :c1 || '/a/b.pdf'), 'manager can upload for own company');
select t.denied(format('insert into storage.objects (bucket_id, name) values (''documents'', %L)', :c2 || '/a/b.pdf'), 'manager cannot upload elsewhere');
select t.denied($$insert into storage.objects (bucket_id, name) values ('documents', 'nonsense/b.pdf')$$, 'files need a company folder');
reset role;
insert into storage.objects (bucket_id, name) values ('documents', (:c2 || '/secret/x.pdf'));
set role authenticated;
select t.ok((select count(*) = 1 from storage.objects), 'manager cannot read files of another company');
reset role;

-- ---------- effects seen by the employee ----------
select t.act_as(:employee) \g /dev/null
set role authenticated;
select t.ok(exists (select 1 from public.notifications where type = 'approval_approved' and label = 'New request'), 'author hears about the decision');
select t.ok(exists (select 1 from public.notifications where type = 'report_reviewed'), 'author hears about the review');
select t.ok(exists (select 1 from public.notifications where type = 'task_assigned' and label = 'Fresh task'), 'assignee hears about the task');
select t.ok((select count(*) = 0 from storage.objects), 'employee cannot read stored files without a visible document');
reset role;

-- ---------- admin ----------
select t.act_as(:admin) \g /dev/null
set role authenticated;
select t.ok((select count(*) = 5 from public.companies) and (select count(*) = 16 from public.projects), 'admin sees everything');
select t.ok(exists (select 1 from public.activity where actor_id = :manager and entity = 'transactions'), 'admin sees who recorded money');
select t.allowed($$insert into public.profiles (full_name, email) values ('Late Joiner', 'Stranger@other.example')$$, 'admin can add a person who already signed up');
select t.ok((select user_id is not null from public.profiles where email = 'Stranger@other.example'), 'and the account is linked at once');
select t.denied(format('update public.profiles set user_id = null where id = %L', :employee), 'accounts cannot be unlinked or swapped by request');
select t.denied(format('update public.profiles set role = ''employee'' where id = %L', :admin), 'the last admin cannot step down');
select t.denied(format('update public.profiles set active = false where id = %L', :admin), 'the last admin cannot be locked out');
select t.denied(format('delete from public.companies where id = %L', :c1), 'a company with records cannot be deleted');
select t.allowed($$insert into public.companies (id, name) values ('00000000-0000-4000-8000-0000000000dd', 'Temp')$$, 'admin can add a company');
select t.allowed(format('update public.profiles set company_ids = company_ids || ''00000000-0000-4000-8000-0000000000dd''::uuid where id = %L', :employee), 'admin can assign people');
select t.allowed($$delete from public.companies where id = '00000000-0000-4000-8000-0000000000dd'$$, 'admin can delete an empty company');
select t.ok((select cardinality(company_ids) = 1 from public.profiles where id = :employee), 'deleted company is removed from people');
select t.allowed(format('delete from public.projects where id = %L', :p1), 'admin can delete a project');
select t.ok((select count(*) = 0 from public.tasks where project_id = :p1) and (select count(*) > 0 from public.transactions where project_id is null and description like 'Invoice, Harbour%'), 'money outlives its project');
select t.ok((select count(*) = 1 from public.activity where actor_id = :admin and action in ('deleted', 'updated') and entity <> 'companies'), 'deleting a project is logged once');
select t.allowed(format('update public.profiles set active = false where id = %L', :manager), 'admin can remove access');
reset role;
select t.act_as(:manager) \g /dev/null
set role authenticated;
select t.ok((select count(*) = 0 from public.companies) and (select count(*) = 0 from public.transactions), 'access ends at once');
reset role;

select n || ' database checks passed' as result from t.passed;
