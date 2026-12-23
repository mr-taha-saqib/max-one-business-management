-- Minimal stand-in for the parts of Supabase the migrations use, so they can run on plain Postgres.
create role anon nologin;
create role authenticated nologin;
create role auth_service nologin;
create schema auth;
create schema storage;
grant usage on schema public, auth, storage to anon, authenticated;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}');
grant usage on schema auth to auth_service;
grant select, insert, update on auth.users to auth_service;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.objects to authenticated;
-- Supabase grants table rights to both API roles by default; the migrations have to take them back.
alter default privileges in schema public grant all on tables to anon, authenticated;
