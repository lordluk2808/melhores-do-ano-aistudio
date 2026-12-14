-- ============================================================================
-- MELHORES DO ANO DA FAMÍLIA — SCRIPT SQL COMPLETO PARA SUPABASE
-- Execute este script no SQL Editor do seu projeto Supabase.
-- ============================================================================

-- 1. Extensão para geração de UUIDs
create extension if not exists "pgcrypto";

-- 2. Tabela de Participantes (membros da família)
create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  avatar_url text,
  created_at timestamptz not null default now()
);

-- 3. Tabela de Categorias da premiação
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  display_order integer not null default 0,
  winner_id uuid references public.participants(id) on delete set null,
  winner_votes integer,
  created_at timestamptz not null default now()
);

-- 4. Tabela de Controle Global do Evento (linha única id = 1)
create table if not exists public.event_state (
  id integer primary key default 1 check (id = 1),
  status text not null default 'lobby'
    check (status in ('lobby', 'voting', 'tie_breaker', 'revealing', 'winner')),
  active_category_id uuid references public.categories(id) on delete set null,
  tied_candidates uuid[] not null default '{}',
  round integer not null default 1,
  updated_at timestamptz not null default now()
);

-- 5. Tabela de Votos (um voto por eleitor por categoria e rodada)
create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  voter_id uuid not null references public.participants(id) on delete cascade,
  candidate_id uuid not null references public.participants(id) on delete cascade,
  round integer not null default 1,
  created_at timestamptz not null default now(),
  constraint votes_unique_voter_round unique (category_id, voter_id, round)
);

-- Índices para apuração rápida em tempo real
create index if not exists idx_votes_category_round on public.votes(category_id, round);
create index if not exists idx_categories_order on public.categories(display_order, created_at);

-- 6. Inserir estado inicial do evento (singleton)
insert into public.event_state (id, status, active_category_id, tied_candidates, round)
values (1, 'lobby', null, '{}', 1)
on conflict (id) do nothing;

-- 7. Habilitar Row Level Security (RLS) com acesso aberto para uso em rede local/familiar
alter table public.participants enable row level security;
alter table public.categories enable row level security;
alter table public.event_state enable row level security;
alter table public.votes enable row level security;

drop policy if exists "Acesso público familiar - participants" on public.participants;
create policy "Acesso público familiar - participants"
  on public.participants for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Acesso público familiar - categories" on public.categories;
create policy "Acesso público familiar - categories"
  on public.categories for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Acesso público familiar - event_state" on public.event_state;
create policy "Acesso público familiar - event_state"
  on public.event_state for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Acesso público familiar - votes" on public.votes;
create policy "Acesso público familiar - votes"
  on public.votes for all
  to anon, authenticated
  using (true)
  with check (true);

-- 8. Habilitar REPLICA IDENTITY FULL e publicação no Supabase Realtime
alter table public.participants replica identity full;
alter table public.categories replica identity full;
alter table public.event_state replica identity full;
alter table public.votes replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'participants'
  ) then
    alter publication supabase_realtime add table public.participants;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'categories'
  ) then
    alter publication supabase_realtime add table public.categories;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'event_state'
  ) then
    alter publication supabase_realtime add table public.event_state;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'votes'
  ) then
    alter publication supabase_realtime add table public.votes;
  end if;
end $$;

-- 9. Bucket público no Supabase Storage para fotos dos participantes
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do update set public = true;

drop policy if exists "Leitura pública avatars" on storage.objects;
create policy "Leitura pública avatars"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'avatars');

drop policy if exists "Upload público avatars" on storage.objects;
create policy "Upload público avatars"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'avatars');

drop policy if exists "Atualização pública avatars" on storage.objects;
create policy "Atualização pública avatars"
  on storage.objects for update
  to anon, authenticated
  using (bucket_id = 'avatars');

drop policy if exists "Exclusão pública avatars" on storage.objects;
create policy "Exclusão pública avatars"
  on storage.objects for delete
  to anon, authenticated
  using (bucket_id = 'avatars');
