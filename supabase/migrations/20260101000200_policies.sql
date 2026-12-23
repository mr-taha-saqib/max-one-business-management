-- Row Level Security. Every table is closed by default and nothing is available to anonymous visitors.
do $$
declare t text;
begin
  foreach t in array array['sections','companies','profiles','projects','tasks','project_entries','transactions','reports','documents','notifications','activity'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  foreach t in array array['companies','projects','tasks','project_entries','transactions','reports','documents'] loop
    execute format('grant insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
grant update on public.sections to authenticated;
grant insert, update on public.profiles to authenticated;
grant update (read_at), delete on public.notifications to authenticated;

-- sections
create policy sections_read on public.sections for select to authenticated using (app.me() is not null);
create policy sections_edit on public.sections for update to authenticated using (app.is_admin()) with check (app.is_admin());

-- companies
create policy companies_read on public.companies for select to authenticated using (app.in_company(id));
create policy companies_add on public.companies for insert to authenticated with check (app.is_admin());
create policy companies_edit on public.companies for update to authenticated using (app.is_admin()) with check (app.is_admin());
create policy companies_remove on public.companies for delete to authenticated using (app.is_admin());

-- profiles: yourself, colleagues in your companies, and the admins
create policy profiles_read on public.profiles for select to authenticated
  using (user_id = auth.uid() or app.is_admin()
         or (app.me() is not null and (role = 'admin' or company_ids && app.my_companies())));
create policy profiles_add on public.profiles for insert to authenticated with check (app.is_admin() and user_id is null);
create policy profiles_edit on public.profiles for update to authenticated
  using (app.is_admin() or id = app.me()) with check (app.is_admin() or id = app.me());

-- projects
create policy projects_read on public.projects for select to authenticated
  using (app.manages_company(company_id) or manager_id = app.me() or app.me() = any (member_ids));
create policy projects_add on public.projects for insert to authenticated with check (app.manages_company(company_id));
create policy projects_edit on public.projects for update to authenticated
  using (app.manages_company(company_id)) with check (app.manages_company(company_id));
create policy projects_remove on public.projects for delete to authenticated using (app.manages_company(company_id));

-- tasks: managers run them, assignees update status (see app.guard_task)
create policy tasks_read on public.tasks for select to authenticated using (app.sees_project(project_id));
create policy tasks_add on public.tasks for insert to authenticated with check (app.manages_project(project_id));
create policy tasks_edit on public.tasks for update to authenticated
  using (app.manages_project(project_id) or (assignee_id = app.me() and app.sees_project(project_id)))
  with check (app.manages_project(project_id) or (assignee_id = app.me() and app.sees_project(project_id)));
create policy tasks_remove on public.tasks for delete to authenticated using (app.manages_project(project_id));

-- notes, decisions and approvals
create policy entries_read on public.project_entries for select to authenticated using (app.sees_project(project_id));
create policy entries_add on public.project_entries for insert to authenticated
  with check (author_id = app.me() and app.sees_project(project_id)
              and (kind <> 'decision' or app.manages_project(project_id))
              and (kind <> 'approval' or status = 'pending')
              and decided_by is null and decided_at is null);
create policy entries_edit on public.project_entries for update to authenticated
  using (app.manages_project(project_id) or (author_id = app.me() and app.sees_project(project_id)))
  with check (app.manages_project(project_id) or (author_id = app.me() and app.sees_project(project_id)));
create policy entries_remove on public.project_entries for delete to authenticated
  using (app.is_admin()
         or ((status is null or status = 'pending')
             and (app.manages_project(project_id) or (author_id = app.me() and app.sees_project(project_id)))));

-- money: admins, and managers of the company
create policy transactions_all on public.transactions for all to authenticated
  using (app.manages_company(company_id)) with check (app.manages_company(company_id));

-- reports: your own, plus everything in companies you manage once it is submitted
create policy reports_read on public.reports for select to authenticated
  using ((author_id = app.me()) or (status <> 'draft' and app.manages_company(company_id)));
create policy reports_add on public.reports for insert to authenticated
  with check (author_id = app.me() and app.in_company(company_id) and status <> 'reviewed' and reviewed_by is null);
create policy reports_edit on public.reports for update to authenticated
  using (author_id = app.me() or app.manages_company(company_id))
  with check ((author_id = app.me() and app.in_company(company_id)) or app.manages_company(company_id));
create policy reports_remove on public.reports for delete to authenticated
  using (app.is_admin() or (author_id = app.me() and status <> 'reviewed'));

-- documents: managers of the company; employees see non-contract files on their own projects
create policy documents_read on public.documents for select to authenticated
  using (app.manages_company(company_id)
         or (project_id is not null and kind <> 'contract' and app.sees_project(project_id)));
create policy documents_add on public.documents for insert to authenticated
  with check (app.manages_company(company_id) and uploaded_by = app.me()
              and storage_path like company_id::text || '/' || id::text || '/%');
create policy documents_edit on public.documents for update to authenticated
  using (app.manages_company(company_id))
  with check (app.manages_company(company_id) and storage_path like company_id::text || '/' || id::text || '/%');
create policy documents_remove on public.documents for delete to authenticated using (app.manages_company(company_id));

-- notifications and activity are written by triggers only
create policy notifications_read on public.notifications for select to authenticated using (recipient_id = app.me());
create policy notifications_edit on public.notifications for update to authenticated
  using (recipient_id = app.me()) with check (recipient_id = app.me());
create policy notifications_remove on public.notifications for delete to authenticated using (recipient_id = app.me());

create policy activity_read on public.activity for select to authenticated
  using (app.is_admin()
         or (company_id is not null and app.manages_company(company_id) and entity <> 'companies')
         or (project_id is not null and entity in ('projects', 'tasks', 'project_entries') and app.sees_project(project_id)));

-- ---------- file storage: private bucket, path is company_id/document_id/file_name ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('documents', 'documents', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

create function app.path_company(path text) returns uuid language plpgsql immutable set search_path = '' as $$
begin
  return split_part(path, '/', 1)::uuid;
exception when invalid_text_representation then
  return null;
end $$;
revoke all on function app.path_company(text) from public;
grant execute on function app.path_company(text) to authenticated;

create policy holdwise_files_read on storage.objects for select to authenticated
  using (bucket_id = 'documents'
         and (app.manages_company(app.path_company(name))
              or exists (select 1 from public.documents d where d.storage_path = name)));
create policy holdwise_files_add on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and app.manages_company(app.path_company(name)));
create policy holdwise_files_edit on storage.objects for update to authenticated
  using (bucket_id = 'documents' and app.manages_company(app.path_company(name)))
  with check (bucket_id = 'documents' and app.manages_company(app.path_company(name)));
create policy holdwise_files_remove on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and app.manages_company(app.path_company(name)));
