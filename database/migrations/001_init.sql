-- ============================================================================
-- The AI Dispatcher — Migration 001: Core Schema, RLS & Transactional RPCs
-- Target: Supabase Postgres 17 (private schema `dispatcher`)
-- ============================================================================

-- 1. Private schema & least-privilege application role
create schema if not exists dispatcher;

revoke all on schema dispatcher from public;
revoke all on schema dispatcher from anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'dispatcher_app') then
    create role dispatcher_app nologin;
  end if;
end
$$;

grant usage on schema dispatcher to dispatcher_app;

-- 2. Shared helper triggers
create or replace function dispatcher.set_updated_at()
returns trigger
language plpgsql
set search_path = dispatcher, pg_catalog
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function dispatcher.prevent_mutation()
returns trigger
language plpgsql
set search_path = dispatcher, pg_catalog
as $$
begin
  raise exception 'Table %.% is immutable; % operations are prohibited',
    tg_table_schema, tg_table_name, tg_op
    using errcode = 'restrict_violation';
end;
$$;

revoke all on function dispatcher.set_updated_at() from public;
revoke all on function dispatcher.prevent_mutation() from public;

-- ============================================================================
-- 3. Core Tables (13 focused tables in private `dispatcher` schema)
-- ============================================================================

-- 3.1 Sources registry & fetch cursors
create table if not exists dispatcher.sources (
  source_id text primary key,
  name text not null,
  source_type text not null check (
    source_type in ('rss', 'atom', 'api', 'github_releases', 'arxiv', 'x_search', 'web_search', 'manual_url')
  ),
  url text not null,
  companies text[] not null default '{}',
  trust_tier text not null check (
    trust_tier in ('official', 'primary_research', 'reputable_media', 'social_signal')
  ),
  rights_policy text not null check (
    rights_policy in ('public_primary', 'licensed_reuse', 'x_signal_isolated', 'restricted_no_store')
  ),
  allowed_operations text[] not null default array['fetch', 'summarize'],
  retention_days integer not null default 90 check (retention_days > 0),
  fetch_interval_minutes integer not null default 360 check (fetch_interval_minutes >= 15),
  enabled boolean not null default false,
  etag text,
  last_modified text,
  cursor text,
  last_success_at timestamptz,
  last_error_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger sources_set_updated_at
  before update on dispatcher.sources
  for each row execute function dispatcher.set_updated_at();

-- 3.2 Normalized news events (consolidates current version + revision history)
create table if not exists dispatcher.news_events (
  id bigint generated always as identity primary key,
  event_key text not null unique,
  environment text not null default 'development' check (environment in ('development', 'production')),
  is_fixture boolean not null default false,
  company text not null,
  product text,
  category text not null,
  headline text not null,
  original_summary text not null,
  occurred_at timestamptz not null,
  discovered_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  verification_status text not null default 'unverified' check (
    verification_status in ('confirmed', 'credible_report', 'attributed_anecdote', 'unverified', 'disputed', 'retracted')
  ),
  version integer not null default 1 check (version >= 1),
  claims jsonb not null default '[]'::jsonb,
  revision_history jsonb not null default '[]'::jsonb,
  general_score numeric(5,2) check (general_score is null or (general_score >= 0 and general_score <= 100)),
  battle_score numeric(5,2) check (battle_score is null or (battle_score >= 0 and battle_score <= 100)),
  score_reasons jsonb not null default '{}'::jsonb,
  rights_status text not null default 'permitted_primary' check (
    rights_status in ('permitted_primary', 'licensed_reuse', 'x_derived_restricted', 'fixture_only', 'blocked')
  ),
  constraint news_events_fixture_rights_chk check (
    (is_fixture and rights_status = 'fixture_only')
    or (not is_fixture and rights_status <> 'fixture_only')
  )
);

create index if not exists news_events_env_occurred_company_idx
  on dispatcher.news_events (environment, occurred_at desc, company);
create index if not exists news_events_env_status_occurred_idx
  on dispatcher.news_events (environment, verification_status, occurred_at desc);

create trigger news_events_set_updated_at
  before update on dispatcher.news_events
  for each row execute function dispatcher.set_updated_at();

-- 3.3 Permitted evidence pointers & retention controls (no raw restricted bodies)
create table if not exists dispatcher.evidence (
  id bigint generated always as identity primary key,
  evidence_ref text not null,
  event_id bigint not null references dispatcher.news_events(id) on delete cascade,
  event_version integer not null default 1 check (event_version >= 1),
  source_id text references dispatcher.sources(source_id) on delete set null,
  authorized_source_ref text not null,
  source_type text not null,
  published_at timestamptz,
  retrieved_at timestamptz not null default now(),
  verified_at timestamptz,
  supported_claim_ids jsonb not null default '[]'::jsonb,
  rights_class text not null check (
    rights_class in ('permitted_primary', 'licensed_reuse', 'x_derived_restricted', 'fixture_only', 'blocked')
  ),
  retention_until timestamptz,
  is_fixture boolean not null default false,
  constraint evidence_unique_source_per_version unique (event_id, event_version, authorized_source_ref),
  constraint evidence_fixture_rights_chk check (
    (is_fixture and rights_class = 'fixture_only')
    or (not is_fixture and rights_class <> 'fixture_only')
  )
);

create index if not exists evidence_event_id_idx on dispatcher.evidence (event_id);
create index if not exists evidence_source_id_idx on dispatcher.evidence (source_id);
create index if not exists evidence_retention_until_idx
  on dispatcher.evidence (retention_until)
  where retention_until is not null;

-- 3.4 Logical drafts (one active draft per series + window + environment)
create table if not exists dispatcher.drafts (
  id bigint generated always as identity primary key,
  series text not null check (series in ('general', 'battle_labs')),
  window_start timestamptz not null,
  window_end timestamptz not null,
  environment text not null default 'development' check (environment in ('development', 'production')),
  is_fixture boolean not null default false,
  current_version integer not null default 0 check (current_version >= 0),
  status text not null default 'DRAFT' check (
    status in (
      'DRAFT',
      'QA_PASSED',
      'AWAITING_REVIEW',
      'REVISION_REQUESTED',
      'APPROVED',
      'PUBLISHING',
      'PUBLISHED',
      'DRY_RUN_COMPLETE',
      'MANUAL_PENDING',
      'FAILED',
      'PUBLISH_UNKNOWN',
      'REJECTED',
      'EXPIRED'
    )
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint drafts_window_order_chk check (window_end > window_start)
);

create unique index if not exists drafts_active_window_uidx
  on dispatcher.drafts (series, window_start, window_end, environment)
  where status not in ('REJECTED', 'EXPIRED');
create index if not exists drafts_status_created_idx
  on dispatcher.drafts (status, created_at desc);
create index if not exists drafts_env_series_created_idx
  on dispatcher.drafts (environment, series, created_at desc);

create trigger drafts_set_updated_at
  before update on dispatcher.drafts
  for each row execute function dispatcher.set_updated_at();

-- 3.5 Immutable draft versions
create table if not exists dispatcher.draft_versions (
  id bigint generated always as identity primary key,
  draft_id bigint not null references dispatcher.drafts(id) on delete restrict,
  version integer not null check (version >= 1),
  text text not null,
  payload jsonb not null,
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  included_events jsonb not null default '[]'::jsonb,
  claim_map jsonb not null default '[]'::jsonb,
  qa_result jsonb not null default '{}'::jsonb,
  qa_passed boolean not null default false,
  model_id text not null,
  prompt_version text not null,
  change_summary text,
  is_fixture boolean not null default false,
  created_at timestamptz not null default now(),
  constraint draft_versions_unique_version unique (draft_id, version)
);

create index if not exists draft_versions_draft_id_idx on dispatcher.draft_versions (draft_id);

create trigger draft_versions_immutable
  before update or delete on dispatcher.draft_versions
  for each row execute function dispatcher.prevent_mutation();

-- 3.6 Immutable editorial approval & rejection audit trail
create table if not exists dispatcher.approvals (
  id bigint generated always as identity primary key,
  draft_id bigint not null references dispatcher.drafts(id) on delete restrict,
  draft_version_id bigint not null references dispatcher.draft_versions(id) on delete restrict,
  version integer not null check (version >= 1),
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  approver_id bigint not null,
  chat_id bigint not null,
  action_nonce text not null unique,
  decision text not null check (decision in ('APPROVED', 'REJECTED')),
  destination_account text not null,
  publish_mode text not null check (publish_mode in ('dry_run', 'single_long', 'thread', 'manual')),
  approved_at timestamptz not null default now(),
  expires_at timestamptz not null,
  constraint approvals_expiry_chk check (expires_at > approved_at)
);

create index if not exists approvals_draft_id_idx on dispatcher.approvals (draft_id);
create index if not exists approvals_draft_version_id_idx on dispatcher.approvals (draft_version_id);

create trigger approvals_immutable
  before update or delete on dispatcher.approvals
  for each row execute function dispatcher.prevent_mutation();

-- 3.7 Transactional publish job queue & reconciliation state
create table if not exists dispatcher.publish_jobs (
  id bigint generated always as identity primary key,
  draft_id bigint not null references dispatcher.drafts(id) on delete restrict,
  draft_version_id bigint not null references dispatcher.draft_versions(id) on delete restrict,
  approval_id bigint not null references dispatcher.approvals(id) on delete restrict,
  environment text not null check (environment in ('development', 'production')),
  account_id text not null,
  mode text not null check (mode in ('dry_run', 'single_long', 'thread', 'manual')),
  payload jsonb not null,
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  idempotency_key text not null unique,
  state text not null default 'QUEUED' check (
    state in ('QUEUED', 'CLAIMED', 'PUBLISHED', 'DRY_RUN_COMPLETE', 'MANUAL_PENDING', 'FAILED', 'PUBLISH_UNKNOWN', 'CANCELLED')
  ),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  lease_until timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists publish_jobs_one_active_per_draft_uidx
  on dispatcher.publish_jobs (draft_id)
  where state in ('QUEUED', 'CLAIMED', 'PUBLISHED', 'DRY_RUN_COMPLETE', 'MANUAL_PENDING', 'PUBLISH_UNKNOWN');
create index if not exists publish_jobs_draft_version_id_idx on dispatcher.publish_jobs (draft_version_id);
create index if not exists publish_jobs_approval_id_idx on dispatcher.publish_jobs (approval_id);
create index if not exists publish_jobs_state_lease_idx on dispatcher.publish_jobs (state, lease_until);

create trigger publish_jobs_set_updated_at
  before update on dispatcher.publish_jobs
  for each row execute function dispatcher.set_updated_at();

-- 3.8 Immutable publication ledger (strings for X IDs to prevent JS precision loss)
create table if not exists dispatcher.published_posts (
  id bigint generated always as identity primary key,
  job_id bigint not null references dispatcher.publish_jobs(id) on delete restrict,
  draft_id bigint not null references dispatcher.drafts(id) on delete restrict,
  part_index integer not null default 0 check (part_index >= 0),
  x_post_id text,
  x_url text,
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  mode text not null check (mode in ('dry_run', 'single_long', 'thread', 'manual')),
  is_correction_of bigint references dispatcher.published_posts(id) on delete restrict,
  published_at timestamptz not null default now(),
  constraint published_posts_unique_part unique (job_id, part_index),
  constraint published_posts_dry_run_id_chk check (
    (mode = 'dry_run' and x_post_id is null)
    or (mode <> 'dry_run' and x_post_id is not null)
  )
);

create unique index if not exists published_posts_real_x_post_id_uidx
  on dispatcher.published_posts (x_post_id)
  where x_post_id is not null;
create index if not exists published_posts_job_id_idx on dispatcher.published_posts (job_id);
create index if not exists published_posts_draft_id_idx on dispatcher.published_posts (draft_id);
create index if not exists published_posts_correction_idx
  on dispatcher.published_posts (is_correction_of)
  where is_correction_of is not null;

create trigger published_posts_immutable
  before update or delete on dispatcher.published_posts
  for each row execute function dispatcher.prevent_mutation();

-- 3.9 Telegram inbound update deduplication & persisted polling cursor
create table if not exists dispatcher.telegram_updates (
  id bigint generated always as identity primary key,
  bot_env text not null default 'development',
  update_id bigint not null,
  chat_id bigint,
  sender_id bigint,
  update_type text not null,
  processing_state text not null default 'PROCESSED' check (
    processing_state in ('RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED')
  ),
  received_at timestamptz not null default now(),
  constraint telegram_updates_unique_update unique (bot_env, update_id)
);

create index if not exists telegram_updates_env_update_desc_idx
  on dispatcher.telegram_updates (bot_env, update_id desc);

-- 3.10 Opaque 64-byte Telegram callback tokens & reply-to-revision bindings
create table if not exists dispatcher.telegram_action_tokens (
  action_nonce text primary key check (char_length(action_nonce) between 8 and 48),
  action_type text not null check (
    action_type in ('approve', 'revise', 'sources', 'reject', 'revision_prompt')
  ),
  draft_id bigint not null references dispatcher.drafts(id) on delete cascade,
  draft_version_id bigint not null references dispatcher.draft_versions(id) on delete cascade,
  expected_version integer not null check (expected_version >= 1),
  expected_payload_hash text not null check (expected_payload_hash ~ '^[0-9a-f]{64}$'),
  chat_id bigint not null,
  telegram_message_id bigint,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists telegram_action_tokens_draft_id_idx
  on dispatcher.telegram_action_tokens (draft_id);
create index if not exists telegram_action_tokens_draft_version_id_idx
  on dispatcher.telegram_action_tokens (draft_version_id);
create index if not exists telegram_action_tokens_reply_lookup_idx
  on dispatcher.telegram_action_tokens (chat_id, telegram_message_id)
  where telegram_message_id is not null and consumed_at is null;
create index if not exists telegram_action_tokens_open_expiry_idx
  on dispatcher.telegram_action_tokens (expires_at)
  where consumed_at is null;

-- 3.11 Recurring series schedule watermarks
create table if not exists dispatcher.series_schedules (
  series text primary key check (series in ('general', 'battle_labs')),
  timezone text not null default 'America/New_York',
  cadence_config jsonb not null,
  next_due_at timestamptz not null,
  last_success_at timestamptz,
  coverage_watermark timestamptz,
  updated_at timestamptz not null default now()
);

create trigger series_schedules_set_updated_at
  before update on dispatcher.series_schedules
  for each row execute function dispatcher.set_updated_at();

-- 3.12 Workflow runs & provider cost ledger
create table if not exists dispatcher.workflow_runs (
  id bigint generated always as identity primary key,
  run_uuid uuid not null default gen_random_uuid() unique,
  workflow_name text not null,
  environment text not null default 'development' check (environment in ('development', 'production')),
  series text check (series is null or series in ('general', 'battle_labs')),
  window_start timestamptz,
  window_end timestamptz,
  status text not null check (status in ('RUNNING', 'SUCCESS', 'PARTIAL', 'FAILED', 'SKIPPED')),
  coverage_summary jsonb not null default '{}'::jsonb,
  sanitized_error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists workflow_runs_workflow_started_idx
  on dispatcher.workflow_runs (workflow_name, started_at desc);

create table if not exists dispatcher.usage_ledger (
  id bigint generated always as identity primary key,
  run_id bigint references dispatcher.workflow_runs(id) on delete set null,
  provider text not null,
  model_or_tool text not null,
  operation text not null,
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  tool_calls integer not null default 0 check (tool_calls >= 0),
  cost_usd numeric(12,6) not null default 0 check (cost_usd >= 0),
  is_estimated boolean not null default true,
  rate_version text,
  created_at timestamptz not null default now()
);

create index if not exists usage_ledger_created_provider_idx
  on dispatcher.usage_ledger (created_at desc, provider);
create index if not exists usage_ledger_run_id_idx
  on dispatcher.usage_ledger (run_id);

-- ============================================================================
-- 4. Row-Level Security (Defense-in-Depth on Private Schema)
-- ============================================================================

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'sources',
    'news_events',
    'evidence',
    'drafts',
    'draft_versions',
    'approvals',
    'publish_jobs',
    'published_posts',
    'telegram_updates',
    'telegram_action_tokens',
    'series_schedules',
    'workflow_runs',
    'usage_ledger'
  ]
  loop
    execute format('alter table dispatcher.%I enable row level security', tbl);
    if not exists (
      select 1
      from pg_policies
      where schemaname = 'dispatcher'
        and tablename = tbl
        and policyname = 'dispatcher_app_access'
    ) then
      execute format(
        'create policy dispatcher_app_access on dispatcher.%I for all to dispatcher_app using (true) with check (true)',
        tbl
      );
    end if;
  end loop;
end
$$;

-- Least-privilege table & sequence grants for dispatcher_app
grant select, insert, update on
  dispatcher.sources,
  dispatcher.news_events,
  dispatcher.evidence,
  dispatcher.drafts,
  dispatcher.publish_jobs,
  dispatcher.telegram_updates,
  dispatcher.telegram_action_tokens,
  dispatcher.series_schedules,
  dispatcher.workflow_runs
  to dispatcher_app;

-- Allow retention purge of expired evidence & old tokens only
grant delete on dispatcher.evidence, dispatcher.telegram_action_tokens to dispatcher_app;

-- Append-only grants on immutable audit/ledger tables
grant select, insert on
  dispatcher.draft_versions,
  dispatcher.approvals,
  dispatcher.published_posts,
  dispatcher.usage_ledger
  to dispatcher_app;

grant usage, select on all sequences in schema dispatcher to dispatcher_app;

-- ============================================================================
-- 5. Transactional State-Machine RPC Functions (SECURITY INVOKER)
-- ============================================================================

-- 5.1 Atomically create a new immutable draft version and invalidate stale tokens
create or replace function dispatcher.create_draft_version(
  p_draft_id bigint,
  p_text text,
  p_payload jsonb,
  p_payload_hash text,
  p_included_events jsonb,
  p_claim_map jsonb,
  p_qa_result jsonb,
  p_qa_passed boolean,
  p_model_id text,
  p_prompt_version text,
  p_change_summary text default null,
  p_is_fixture boolean default false
)
returns dispatcher.draft_versions
language plpgsql
security invoker
set search_path = dispatcher, pg_catalog
as $$
declare
  v_draft dispatcher.drafts%rowtype;
  v_next_version integer;
  v_created dispatcher.draft_versions%rowtype;
begin
  select * into v_draft
  from dispatcher.drafts
  where id = p_draft_id
  for update;

  if not found then
    raise exception 'Draft % not found', p_draft_id using errcode = 'no_data_found';
  end if;

  if v_draft.status in ('PUBLISHING', 'PUBLISHED', 'DRY_RUN_COMPLETE', 'REJECTED', 'EXPIRED') then
    raise exception 'Cannot create new version for draft % in terminal/locked status %',
      p_draft_id, v_draft.status
      using errcode = 'check_violation';
  end if;

  -- Invalidate open tokens belonging to prior versions
  update dispatcher.telegram_action_tokens
  set consumed_at = now()
  where draft_id = p_draft_id
    and consumed_at is null;

  v_next_version := v_draft.current_version + 1;

  insert into dispatcher.draft_versions (
    draft_id, version, text, payload, payload_hash,
    included_events, claim_map, qa_result, qa_passed,
    model_id, prompt_version, change_summary, is_fixture
  ) values (
    p_draft_id, v_next_version, p_text, p_payload, p_payload_hash,
    coalesce(p_included_events, '[]'::jsonb),
    coalesce(p_claim_map, '[]'::jsonb),
    coalesce(p_qa_result, '{}'::jsonb),
    p_qa_passed,
    p_model_id, p_prompt_version, p_change_summary,
    (v_draft.is_fixture or p_is_fixture)
  )
  returning * into v_created;

  update dispatcher.drafts
  set current_version = v_next_version,
      is_fixture = (v_draft.is_fixture or p_is_fixture),
      status = case when p_qa_passed then 'AWAITING_REVIEW' else 'DRAFT' end
  where id = p_draft_id;

  return v_created;
end;
$$;

-- 5.2 Atomically validate callback nonce, approve exact payload hash, and enqueue one publish job
create or replace function dispatcher.approve_draft_version(
  p_action_nonce text,
  p_approver_id bigint,
  p_chat_id bigint,
  p_destination_account text,
  p_publish_mode text,
  p_approval_ttl_hours integer default 24
)
returns table (
  approval_id bigint,
  job_id bigint,
  draft_id bigint,
  draft_version_id bigint,
  version integer,
  payload_hash text,
  mode text
)
language plpgsql
security invoker
set search_path = dispatcher, pg_catalog
as $$
declare
  v_token dispatcher.telegram_action_tokens%rowtype;
  v_draft dispatcher.drafts%rowtype;
  v_version dispatcher.draft_versions%rowtype;
  v_approval_id bigint;
  v_job_id bigint;
  v_expires_at timestamptz;
begin
  -- Lock token row first to prevent concurrent replay
  select * into v_token
  from dispatcher.telegram_action_tokens
  where action_nonce = p_action_nonce
  for update;

  if not found then
    raise exception 'Invalid approval token' using errcode = 'invalid_parameter_value';
  end if;

  if v_token.action_type <> 'approve' then
    raise exception 'Token % is not an approval token', p_action_nonce using errcode = 'check_violation';
  end if;

  if v_token.consumed_at is not null then
    raise exception 'Approval token already consumed' using errcode = 'unique_violation';
  end if;

  if v_token.expires_at <= now() then
    raise exception 'Approval token expired' using errcode = 'check_violation';
  end if;

  if v_token.chat_id <> p_chat_id then
    raise exception 'Chat ID mismatch for approval token' using errcode = 'insufficient_privilege';
  end if;

  -- Lock parent draft to serialize approve vs. revise/reject races
  select * into v_draft
  from dispatcher.drafts
  where id = v_token.draft_id
  for update;

  if v_draft.status not in ('AWAITING_REVIEW', 'QA_PASSED') then
    raise exception 'Draft % cannot be approved from status %', v_draft.id, v_draft.status
      using errcode = 'check_violation';
  end if;

  select * into v_version
  from dispatcher.draft_versions
  where id = v_token.draft_version_id;

  if v_draft.current_version <> v_version.version then
    raise exception 'Stale approval rejected: draft % is now at v%, token was for v%',
      v_draft.id, v_draft.current_version, v_version.version
      using errcode = 'check_violation';
  end if;

  if not v_version.qa_passed then
    raise exception 'Cannot approve draft version %: QA did not pass', v_version.id
      using errcode = 'check_violation';
  end if;

  if v_version.payload_hash <> v_token.expected_payload_hash then
    raise exception 'Payload hash mismatch for draft version %', v_version.id
      using errcode = 'data_exception';
  end if;

  -- Hard fixture gate: synthetic data may NEVER enter a non-dry-run publish mode
  if p_publish_mode <> 'dry_run' and (v_draft.is_fixture or v_version.is_fixture) then
    raise exception 'Fixture gate blocked non-dry-run publish mode % for fixture draft %',
      p_publish_mode, v_draft.id
      using errcode = 'insufficient_privilege';
  end if;

  -- Consume this token and all sibling open action tokens for this draft
  update dispatcher.telegram_action_tokens
  set consumed_at = now()
  where draft_id = v_draft.id
    and consumed_at is null;

  v_expires_at := now() + make_interval(hours => greatest(p_approval_ttl_hours, 1));

  insert into dispatcher.approvals (
    draft_id, draft_version_id, version, payload_hash,
    approver_id, chat_id, action_nonce, decision,
    destination_account, publish_mode, expires_at
  ) values (
    v_draft.id, v_version.id, v_version.version, v_version.payload_hash,
    p_approver_id, p_chat_id, p_action_nonce, 'APPROVED',
    p_destination_account, p_publish_mode, v_expires_at
  )
  returning id into v_approval_id;

  insert into dispatcher.publish_jobs (
    draft_id, draft_version_id, approval_id, environment,
    account_id, mode, payload, payload_hash, idempotency_key, state
  ) values (
    v_draft.id, v_version.id, v_approval_id, v_draft.environment,
    p_destination_account, p_publish_mode, v_version.payload, v_version.payload_hash,
    format('%s:draft:%s:v%s:%s', v_draft.environment, v_draft.id, v_version.version, v_version.payload_hash),
    'QUEUED'
  )
  returning id into v_job_id;

  update dispatcher.drafts
  set status = 'APPROVED'
  where id = v_draft.id;

  return query
  select v_approval_id, v_job_id, v_draft.id, v_version.id, v_version.version, v_version.payload_hash, p_publish_mode;
end;
$$;

-- 5.3 Atomically reject a draft via valid callback nonce
create or replace function dispatcher.reject_draft_version(
  p_action_nonce text,
  p_approver_id bigint,
  p_chat_id bigint,
  p_destination_account text default '@TheAIDispatcher'
)
returns bigint
language plpgsql
security invoker
set search_path = dispatcher, pg_catalog
as $$
declare
  v_token dispatcher.telegram_action_tokens%rowtype;
  v_draft dispatcher.drafts%rowtype;
  v_version dispatcher.draft_versions%rowtype;
  v_approval_id bigint;
begin
  select * into v_token
  from dispatcher.telegram_action_tokens
  where action_nonce = p_action_nonce
  for update;

  if not found or v_token.action_type <> 'reject' or v_token.consumed_at is not null or v_token.expires_at <= now() then
    raise exception 'Invalid, expired, or consumed reject token' using errcode = 'check_violation';
  end if;

  if v_token.chat_id <> p_chat_id then
    raise exception 'Chat ID mismatch for reject token' using errcode = 'insufficient_privilege';
  end if;

  select * into v_draft
  from dispatcher.drafts
  where id = v_token.draft_id
  for update;

  if v_draft.status in ('PUBLISHING', 'PUBLISHED', 'DRY_RUN_COMPLETE', 'REJECTED', 'EXPIRED') then
    raise exception 'Draft % cannot be rejected from status %', v_draft.id, v_draft.status
      using errcode = 'check_violation';
  end if;

  select * into v_version from dispatcher.draft_versions where id = v_token.draft_version_id;

  if v_draft.current_version <> v_version.version then
    raise exception 'Stale reject action for v% (current v%)', v_version.version, v_draft.current_version
      using errcode = 'check_violation';
  end if;

  update dispatcher.telegram_action_tokens
  set consumed_at = now()
  where draft_id = v_draft.id
    and consumed_at is null;

  insert into dispatcher.approvals (
    draft_id, draft_version_id, version, payload_hash,
    approver_id, chat_id, action_nonce, decision,
    destination_account, publish_mode, expires_at
  ) values (
    v_draft.id, v_version.id, v_version.version, v_version.payload_hash,
    p_approver_id, p_chat_id, p_action_nonce, 'REJECTED',
    p_destination_account, 'dry_run', now() + interval '1 hour'
  )
  returning id into v_approval_id;

  update dispatcher.drafts
  set status = 'REJECTED'
  where id = v_draft.id;

  return v_approval_id;
end;
$$;

-- 5.4 Atomically claim at most ONE queued publish job (FOR UPDATE SKIP LOCKED)
create or replace function dispatcher.claim_publish_job(
  p_environment text,
  p_expected_account text,
  p_publishing_enabled boolean default false,
  p_lease_seconds integer default 300
)
returns setof dispatcher.publish_jobs
language plpgsql
security invoker
set search_path = dispatcher, pg_catalog
as $$
declare
  v_job dispatcher.publish_jobs%rowtype;
begin
  select pj.* into v_job
  from dispatcher.publish_jobs pj
  join dispatcher.drafts d on d.id = pj.draft_id
  join dispatcher.draft_versions dv on dv.id = pj.draft_version_id
  join dispatcher.approvals a on a.id = pj.approval_id
  where pj.state = 'QUEUED'
    and pj.environment = p_environment
    and pj.account_id = p_expected_account
    and d.status = 'APPROVED'
    and d.current_version = dv.version
    and dv.qa_passed = true
    and dv.payload_hash = pj.payload_hash
    and a.decision = 'APPROVED'
    and a.expires_at > now()
    and (
      pj.mode = 'dry_run'
      or (
        p_publishing_enabled = true
        and d.is_fixture = false
        and dv.is_fixture = false
      )
    )
  order by pj.created_at asc
  limit 1
  for update of pj skip locked;

  if not found then
    return;
  end if;

  update dispatcher.publish_jobs
  set state = 'CLAIMED',
      attempt_count = attempt_count + 1,
      lease_until = now() + make_interval(secs => greatest(p_lease_seconds, 60))
  where id = v_job.id
  returning * into v_job;

  update dispatcher.drafts
  set status = 'PUBLISHING'
  where id = v_job.draft_id;

  return next v_job;
end;
$$;

-- 5.5 Record publish outcome & immutable ledger entries (supports manual reconciliation of PUBLISH_UNKNOWN)
create or replace function dispatcher.complete_publish_job(
  p_job_id bigint,
  p_new_state text,
  p_posts jsonb default '[]'::jsonb,
  p_error text default null
)
returns dispatcher.publish_jobs
language plpgsql
security invoker
set search_path = dispatcher, pg_catalog
as $$
declare
  v_job dispatcher.publish_jobs%rowtype;
  v_post jsonb;
begin
  if p_new_state not in ('PUBLISHED', 'DRY_RUN_COMPLETE', 'MANUAL_PENDING', 'FAILED', 'PUBLISH_UNKNOWN') then
    raise exception 'Invalid terminal/reconcile state: %', p_new_state using errcode = 'invalid_parameter_value';
  end if;

  select * into v_job
  from dispatcher.publish_jobs
  where id = p_job_id
  for update;

  if not found then
    raise exception 'Publish job % not found', p_job_id using errcode = 'no_data_found';
  end if;

  if v_job.state not in ('CLAIMED', 'PUBLISH_UNKNOWN', 'MANUAL_PENDING') then
    raise exception 'Cannot complete publish job % from state %', p_job_id, v_job.state
      using errcode = 'check_violation';
  end if;

  if p_new_state in ('PUBLISHED', 'DRY_RUN_COMPLETE') then
    for v_post in select * from jsonb_array_elements(coalesce(p_posts, '[]'::jsonb))
    loop
      insert into dispatcher.published_posts (
        job_id, draft_id, part_index, x_post_id, x_url, content_hash, mode
      ) values (
        v_job.id,
        v_job.draft_id,
        coalesce((v_post ->> 'part_index')::integer, 0),
        case when v_job.mode = 'dry_run' then null else v_post ->> 'x_post_id' end,
        v_post ->> 'x_url',
        coalesce(v_post ->> 'content_hash', v_job.payload_hash),
        v_job.mode
      )
      on conflict (job_id, part_index) do nothing;
    end loop;
  end if;

  update dispatcher.publish_jobs
  set state = p_new_state,
      lease_until = null,
      last_error = p_error
  where id = v_job.id
  returning * into v_job;

  update dispatcher.drafts
  set status = p_new_state
  where id = v_job.draft_id;

  return v_job;
end;
$$;

-- 5.6 Maintenance RPC: expire stale approvals/drafts/tokens & purge expired evidence
create or replace function dispatcher.expire_stale_records(
  p_review_ttl_hours integer default 24
)
returns table (
  expired_drafts integer,
  cancelled_jobs integer,
  purged_evidence integer,
  purged_tokens integer
)
language plpgsql
security invoker
set search_path = dispatcher, pg_catalog
as $$
declare
  v_expired_drafts integer := 0;
  v_cancelled_jobs integer := 0;
  v_purged_evidence integer := 0;
  v_purged_tokens integer := 0;
begin
  -- Cancel queued jobs whose approvals expired before being claimed
  with expired_jobs as (
    update dispatcher.publish_jobs pj
    set state = 'CANCELLED',
        last_error = 'Approval expired prior to claim'
    from dispatcher.approvals a
    where pj.approval_id = a.id
      and pj.state = 'QUEUED'
      and a.expires_at <= now()
    returning pj.draft_id
  ),
  mark_drafts as (
    update dispatcher.drafts d
    set status = 'EXPIRED'
    where d.id in (select draft_id from expired_jobs)
      and d.status = 'APPROVED'
    returning d.id
  )
  select count(*) into v_cancelled_jobs from expired_jobs;

  -- Expire unreviewed drafts older than review TTL
  with stale_reviews as (
    update dispatcher.drafts
    set status = 'EXPIRED'
    where status in ('AWAITING_REVIEW', 'QA_PASSED', 'REVISION_REQUESTED')
      and updated_at <= now() - make_interval(hours => greatest(p_review_ttl_hours, 1))
    returning id
  )
  select count(*) into v_expired_drafts from stale_reviews;

  -- Purge evidence rows past explicit retention_until
  with del_evidence as (
    delete from dispatcher.evidence
    where retention_until is not null
      and retention_until <= now()
    returning id
  )
  select count(*) into v_purged_evidence from del_evidence;

  -- Clean up expired/consumed action tokens older than 7 days
  with del_tokens as (
    delete from dispatcher.telegram_action_tokens
    where expires_at <= now() - interval '7 days'
    returning action_nonce
  )
  select count(*) into v_purged_tokens from del_tokens;

  return query
  select v_expired_drafts, v_cancelled_jobs, v_purged_evidence, v_purged_tokens;
end;
$$;

-- Restrict RPC execution strictly to dispatcher_app (plus table/schema owner postgres)
revoke all on function dispatcher.create_draft_version(bigint, text, jsonb, text, jsonb, jsonb, jsonb, boolean, text, text, text, boolean) from public;
revoke all on function dispatcher.approve_draft_version(text, bigint, bigint, text, text, integer) from public;
revoke all on function dispatcher.reject_draft_version(text, bigint, bigint, text) from public;
revoke all on function dispatcher.claim_publish_job(text, text, boolean, integer) from public;
revoke all on function dispatcher.complete_publish_job(bigint, text, jsonb, text) from public;
revoke all on function dispatcher.expire_stale_records(integer) from public;

grant execute on function dispatcher.create_draft_version(bigint, text, jsonb, text, jsonb, jsonb, jsonb, boolean, text, text, text, boolean) to dispatcher_app;
grant execute on function dispatcher.approve_draft_version(text, bigint, bigint, text, text, integer) to dispatcher_app;
grant execute on function dispatcher.reject_draft_version(text, bigint, bigint, text) to dispatcher_app;
grant execute on function dispatcher.claim_publish_job(text, text, boolean, integer) to dispatcher_app;
grant execute on function dispatcher.complete_publish_job(bigint, text, jsonb, text) to dispatcher_app;
grant execute on function dispatcher.expire_stale_records(integer) to dispatcher_app;

-- ============================================================================
-- 6. Seed Default Series Schedules (America/New_York)
-- ============================================================================

insert into dispatcher.series_schedules (series, timezone, cadence_config, next_due_at)
values
  (
    'general',
    'America/New_York',
    '{"interval_days": 2, "local_time": "08:30", "lookback_hours": 48, "late_discovery_hours": 12}'::jsonb,
    ((date_trunc('day', now() at time zone 'America/New_York') + interval '1 day' + interval '8 hours 30 minutes') at time zone 'America/New_York')
  ),
  (
    'battle_labs',
    'America/New_York',
    '{"day_of_week": "MONDAY", "local_time": "09:00", "window_mode": "previous_monday_0000_to_monday_0000"}'::jsonb,
    -- Next Monday 09:00 America/New_York
    ((date_trunc('week', (now() at time zone 'America/New_York')) + interval '7 days' + interval '9 hours') at time zone 'America/New_York')
  )
on conflict (series) do nothing;
