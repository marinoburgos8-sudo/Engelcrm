-- Imita lo minimo de Supabase (auth, storage, roles) para probar
-- actualizar.sql en un Postgres comun. NO se aplica en produccion.
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
create schema if not exists auth;
create schema if not exists extensions;
create schema if not exists storage;
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  encrypted_password text,
  email_confirmed_at timestamptz,
  updated_at timestamptz,
  last_sign_in_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists auth.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  refreshed_at timestamp,
  aal text,
  ip inet,
  user_agent text,
  tag text,
  factor_id uuid,
  refresh_token_hmac_key text default 'secreto'
);
create table if not exists auth.refresh_tokens (
  id bigserial primary key, user_id varchar(255), session_id uuid references auth.sessions (id) on delete cascade, revoked boolean
);
create table if not exists auth.mfa_factors (
  id uuid primary key default gen_random_uuid(), user_id uuid not null, status text not null, factor_type text default 'totp'
);
create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                  nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub', ''))::uuid
$$;
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb,
                  jsonb_build_object('sub', nullif(current_setting('request.jwt.claim.sub', true), '')))
$$;
create table if not exists storage.buckets (id text primary key, name text, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text, name text
);
alter table storage.objects enable row level security;
grant usage on schema public, auth, storage to anon, authenticated;
-- Como en Supabase: todo lo que se crea en "public" nace abierto para cualquiera; cada tabla y funcion se tiene que cerrar
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant execute on function auth.jwt() to anon, authenticated;
grant select, insert, update, delete on storage.objects to authenticated;
