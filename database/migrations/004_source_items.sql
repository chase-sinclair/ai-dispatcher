-- ============================================================================
-- The AI Dispatcher — Migration 004: Source Items Dedup Table
-- Target: Supabase Postgres 17 (private schema `dispatcher`)
-- ============================================================================

create table if not exists dispatcher.source_items (
  id bigint generated always as identity primary key,
  source_id text not null references dispatcher.sources(source_id) on delete cascade,
  canonical_url text not null unique,
  content_hash text not null,
  title text not null,
  summary_excerpt text,
  published_at timestamptz not null,
  discovered_at timestamptz not null default now(),
  status text not null default 'PROCESSED' check (
    status in ('INGESTED', 'PROCESSED', 'SKIPPED_STALE', 'SKIPPED_LOW_SIGNAL', 'FAILED')
  ),
  event_id bigint references dispatcher.news_events(id) on delete set null,
  retention_until timestamptz not null default (now() + interval '90 days')
);

create index if not exists source_items_source_id_idx
  on dispatcher.source_items (source_id);
create index if not exists source_items_event_id_idx
  on dispatcher.source_items (event_id)
  where event_id is not null;
create index if not exists source_items_published_at_idx
  on dispatcher.source_items (published_at desc);
create index if not exists source_items_retention_until_idx
  on dispatcher.source_items (retention_until);

alter table dispatcher.source_items enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'dispatcher'
      and tablename = 'source_items'
      and policyname = 'dispatcher_app_access'
  ) then
    create policy dispatcher_app_access
      on dispatcher.source_items
      for all
      to dispatcher_app
      using (true)
      with check (true);
  end if;
end
$$;

grant select, insert, update on dispatcher.source_items to dispatcher_app;
grant usage, select on all sequences in schema dispatcher to dispatcher_app;
