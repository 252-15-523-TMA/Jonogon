-- Optional upgrade migration for Jonogon's expanded civic data stack:
-- 1. Persistent CivicSignal hazard reports with geographic coordinates & clustering metadata
-- 2. Outbound signed webhook subscriptions for civic partner notifications
-- 3. Optional pgvector extension + service knowledge embeddings table for server-side vector search

create extension if not exists vector;

create table if not exists public.civic_reports (
  id text primary key,
  user_id uuid references auth.users (id) on delete set null,
  title_bn text not null,
  title_en text not null,
  category_bn text not null,
  category_en text not null,
  location_bn text not null,
  location_en text not null,
  lat double precision,
  lng double precision,
  severity text not null default 'Medium' check (severity in ('Low', 'Medium', 'High')),
  severity_score numeric(4,2) not null default 5.0,
  status text not null default 'Reported' check (status in ('Reported', 'In Progress', 'Resolved')),
  assigned_dept_en text not null default 'City Corporation',
  created_at timestamptz not null default now()
);

create index if not exists civic_reports_created_at_idx on public.civic_reports (created_at desc);
create index if not exists civic_reports_status_idx on public.civic_reports (status, severity_score desc);

alter table public.civic_reports enable row level security;
revoke all on public.civic_reports from anon, authenticated;
grant select on public.civic_reports to anon, authenticated;
grant insert on public.civic_reports to authenticated;
grant update (status, assigned_dept_en) on public.civic_reports to authenticated;

drop policy if exists "Public read civic reports" on public.civic_reports;
create policy "Public read civic reports"
  on public.civic_reports for select to anon, authenticated
  using (true);

drop policy if exists "Authenticated users submit civic reports" on public.civic_reports;
create policy "Authenticated users submit civic reports"
  on public.civic_reports for insert to authenticated
  with check ((select auth.uid()) = user_id or user_id is null);

drop policy if exists "Owner updates civic report status" on public.civic_reports;
create policy "Owner updates civic report status"
  on public.civic_reports for update to authenticated
  using ((select public.is_site_owner()))
  with check ((select public.is_site_owner()));

create table if not exists public.webhook_subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  target_url text not null,
  event_type text not null check (event_type in ('bazaar.anomaly', 'civic.hazard.high', 'portal.advisory')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.webhook_subscriptions enable row level security;
revoke all on public.webhook_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.webhook_subscriptions to authenticated;

drop policy if exists "Owner manages webhook subscriptions" on public.webhook_subscriptions;
create policy "Owner manages webhook subscriptions"
  on public.webhook_subscriptions for all to authenticated
  using ((select public.is_site_owner()) and (select auth.uid()) = owner_id)
  with check ((select public.is_site_owner()) and (select auth.uid()) = owner_id);

create table if not exists public.service_embeddings (
  id text primary key,
  title_en text not null,
  url text not null,
  content_en text not null,
  embedding vector(768),
  updated_at timestamptz not null default now()
);

alter table public.service_embeddings enable row level security;
revoke all on public.service_embeddings from anon, authenticated;
grant select on public.service_embeddings to anon, authenticated;

drop policy if exists "Public read service embeddings" on public.service_embeddings;
create policy "Public read service embeddings"
  on public.service_embeddings for select to anon, authenticated
  using (true);
