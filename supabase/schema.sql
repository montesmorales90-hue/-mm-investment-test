-- MM Investment · esquema privado para Supabase (versión 1)
-- Cómo usarlo: Supabase → SQL Editor → New query → pega TODO este archivo → Run.
-- Se puede volver a correr sin perder datos (no borra tablas ni filas).
-- Este archivo no contiene datos financieros, correos ni claves.

-- 1) Lista de usuarios autorizados. Solo el propietario se añade aquí (ver supabase/allow-owner.sql).
create table if not exists public.mmi_allowed (
  user_id uuid primary key,
  note text,
  added_at timestamptz not null default now()
);
alter table public.mmi_allowed enable row level security;
-- Sin políticas: ningún cliente (anon ni authenticated) puede leerla ni cambiarla.
revoke all on table public.mmi_allowed from public, anon, authenticated;

-- 2) Documentos de la app. Cada fila pertenece a un usuario (owner = auth.uid()).
create table if not exists public.mmi_docs (
  owner uuid not null default auth.uid(),
  path text not null,
  coll text not null,
  doc_id text not null,
  data jsonb not null,
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner, path),
  constraint mmi_docs_path_ok check (path = coll || '/' || doc_id),
  constraint mmi_docs_id_ok check (doc_id ~ '^[A-Za-z0-9._:@-]{1,160}$'),
  constraint mmi_docs_coll_ok check (coll ~ '^[A-Za-z0-9_-]{1,60}(/[A-Za-z0-9._:@-]{1,160}/[A-Za-z0-9_-]{1,60})*$'),
  constraint mmi_docs_is_object check (jsonb_typeof(data) = 'object'),
  constraint mmi_docs_size check (pg_column_size(data) < 1000000)
);
create index if not exists mmi_docs_owner_coll_idx on public.mmi_docs (owner, coll);

-- 3) ¿El usuario de la sesión está autorizado? (lee la lista sin exponerla)
create or replace function public.mmi_is_allowed() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.mmi_allowed a where a.user_id = auth.uid()); $$;
revoke all on function public.mmi_is_allowed() from public, anon;
grant execute on function public.mmi_is_allowed() to authenticated;

-- 4) Identidad para la app (sin sesión: sin permiso).
create or replace function public.mmi_whoami() returns jsonb
language sql stable security definer set search_path = ''
as $$ select jsonb_build_object('uid', auth.uid(), 'allowed', exists (select 1 from public.mmi_allowed a where a.user_id = auth.uid()), 'schema', 1); $$;
revoke all on function public.mmi_whoami() from public, anon;
grant execute on function public.mmi_whoami() to authenticated;

-- 5) Versión y fechas automáticas; el dueño y la ruta de una fila no se pueden cambiar.
create or replace function public.mmi_docs_touch() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.owner := old.owner; new.path := old.path; new.coll := old.coll; new.doc_id := old.doc_id;
    new.created_at := old.created_at; new.version := old.version + 1;
  else
    new.version := 1; new.created_at := now();
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.mmi_docs_touch() from public, anon, authenticated;
drop trigger if exists mmi_docs_touch on public.mmi_docs;
create trigger mmi_docs_touch before insert or update on public.mmi_docs
  for each row execute function public.mmi_docs_touch();

-- 6) Row Level Security: solo el dueño autorizado ve y cambia sus filas. Sin DELETE: la app no borra definitivamente.
alter table public.mmi_docs enable row level security;
revoke all on table public.mmi_docs from public, anon, authenticated;
grant select, insert, update on table public.mmi_docs to authenticated;

drop policy if exists mmi_docs_select on public.mmi_docs;
drop policy if exists mmi_docs_insert on public.mmi_docs;
drop policy if exists mmi_docs_update on public.mmi_docs;
create policy mmi_docs_select on public.mmi_docs for select to authenticated
  using (owner = (select auth.uid()) and (select public.mmi_is_allowed()));
create policy mmi_docs_insert on public.mmi_docs for insert to authenticated
  with check (owner = (select auth.uid()) and (select public.mmi_is_allowed()));
create policy mmi_docs_update on public.mmi_docs for update to authenticated
  using (owner = (select auth.uid()) and (select public.mmi_is_allowed()))
  with check (owner = (select auth.uid()) and (select public.mmi_is_allowed()));

-- 7) Tiempo real para sincronizar iPhone y computadora (respeta RLS).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'mmi_docs') then
    execute 'alter publication supabase_realtime add table public.mmi_docs';
  end if;
end $$;

-- Comprobación rápida: debe salir rls_activo = true en ambas tablas.
select c.relname as tabla, c.relrowsecurity as rls_activo
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('mmi_docs', 'mmi_allowed');
