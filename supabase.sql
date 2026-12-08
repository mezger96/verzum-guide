-- Verzum-Guide: Tabelle für Profile (Stand, eigene Marktpreise, Fortschritt)
-- Im Supabase-Dashboard unter "SQL Editor" komplett einfügen und "Run" drücken.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint profiles_data_size check (pg_column_size(data) < 500000)
);

alter table public.profiles enable row level security;

drop policy if exists "Angemeldete lesen alle Profile" on public.profiles;
drop policy if exists "Eigenes Profil anlegen" on public.profiles;
drop policy if exists "Eigenes Profil aendern" on public.profiles;
drop policy if exists "Eigenes Profil loeschen" on public.profiles;

create policy "Angemeldete lesen alle Profile" on public.profiles
  for select to authenticated using (true);
create policy "Eigenes Profil anlegen" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "Eigenes Profil aendern" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "Eigenes Profil loeschen" on public.profiles
  for delete to authenticated using ((select auth.uid()) = id);

revoke all on public.profiles from anon;
grant select, insert, update, delete on public.profiles to authenticated;

-- Live-Aktualisierung der Freunde-Seite
do $$ begin
  alter publication supabase_realtime add table public.profiles;
exception when duplicate_object then null; end $$;
