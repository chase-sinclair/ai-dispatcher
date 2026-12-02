-- ============================================================================
-- The AI Dispatcher — Migration 007: Automated Scheduling, Interrupted-Run
-- Recovery & Failed Revision Restore Support (Milestone 4.3)
-- Target: Supabase Postgres 17 (private schema `dispatcher`)
-- ============================================================================

-- 1. Allow 'restore' action_type in telegram_action_tokens for QA-failed revision recovery
alter table dispatcher.telegram_action_tokens
  drop constraint if exists telegram_action_tokens_action_type_check;

alter table dispatcher.telegram_action_tokens
  add constraint telegram_action_tokens_action_type_check
  check (action_type in ('approve', 'revise', 'sources', 'reject', 'revision_prompt', 'restore'));

-- 2. Extend series_schedules with operational state, atomic lease, and gap tracking
alter table dispatcher.series_schedules
  add column if not exists enabled boolean not null default true,
  add column if not exists last_attempt_at timestamptz,
  add column if not exists last_status text check (
    last_status is null or last_status in ('RUNNING', 'SUCCESS', 'SKIPPED', 'FAILED')
  ),
  add column if not exists last_error text,
  add column if not exists in_progress_until timestamptz,
  add column if not exists last_uncovered_gap jsonb;

-- 3. Seed M4.3 scheduling & operational runtime_config keys (zero secrets)
insert into dispatcher.runtime_config (key, value, description)
values
  ('scheduling_enabled', 'true'::jsonb, 'Global pause/resume toggle for unattended 06 - Editorial Scheduler'),
  ('schedule_general_enabled', 'true'::jsonb, 'Per-series toggle for In Case You Missed AI scheduled runs'),
  ('schedule_battle_labs_enabled', 'true'::jsonb, 'Per-series toggle for AI Battle Labs scheduled runs'),
  ('official_feed_poll_hours', '6'::jsonb, 'Background cheap official RSS/GitHub feed refresh interval in hours'),
  ('research_reuse_ttl_minutes', '90'::jsonb, 'Reuse recent successful official/Grok research runs within this window to avoid overlap duplication'),
  ('editorial_min_events_general', '2'::jsonb, 'Minimum verified eligible events required to generate a scheduled General AI News draft'),
  ('editorial_min_events_battle_labs', '1'::jsonb, 'Minimum verified eligible events required to generate a scheduled AI Battle Labs draft'),
  ('anthropic_reserve_draft_usd', '0.25'::jsonb, 'Conservative pre-call reservation for Anthropic initial draft + 1 bounded corrective retry'),
  ('anthropic_reserve_revision_usd', '0.15'::jsonb, 'Conservative pre-call reservation for Anthropic interactive revision + 1 bounded corrective retry'),
  ('budget_warn_last_sent_date', '""'::jsonb, 'UTC YYYY-MM-DD of the most recent budget_warn_usd Telegram notice (prevents hourly alert spam)')
on conflict (key) do nothing;

-- 4. Atomic schedule lease claim RPC (prevents overlapping scheduled runs for the same series)
create or replace function dispatcher.claim_series_schedule_lease(
  p_series text,
  p_lease_minutes integer default 15
)
returns table (
  claimed boolean,
  series text,
  timezone text,
  cadence_config jsonb,
  next_due_at timestamptz,
  last_success_at timestamptz,
  coverage_watermark timestamptz,
  enabled boolean,
  in_progress_until timestamptz
)
language plpgsql
security invoker
set search_path = dispatcher, pg_catalog
as $$
declare
  v_row dispatcher.series_schedules%rowtype;
begin
  select * into v_row
  from dispatcher.series_schedules s
  where s.series = p_series
  for update;

  if not found then
    return;
  end if;

  if v_row.in_progress_until is not null and v_row.in_progress_until > now() then
    return query select
      false, v_row.series, v_row.timezone, v_row.cadence_config,
      v_row.next_due_at, v_row.last_success_at, v_row.coverage_watermark,
      v_row.enabled, v_row.in_progress_until;
    return;
  end if;

  update dispatcher.series_schedules s
  set in_progress_until = now() + make_interval(mins => greatest(coalesce(p_lease_minutes, 15), 2)),
      last_attempt_at = now(),
      last_status = 'RUNNING'
  where s.series = p_series
  returning * into v_row;

  return query select
    true, v_row.series, v_row.timezone, v_row.cadence_config,
    v_row.next_due_at, v_row.last_success_at, v_row.coverage_watermark,
    v_row.enabled, v_row.in_progress_until;
end;
$$;

-- 5. Complete a scheduled series run and release lease atomically (supports optional retry backoff on failure/budget block)
create or replace function dispatcher.complete_series_schedule_run(
  p_series text,
  p_status text,
  p_next_due_at timestamptz default null,
  p_coverage_watermark timestamptz default null,
  p_uncovered_gap jsonb default null,
  p_error text default null,
  p_backoff_minutes integer default 0
)
returns dispatcher.series_schedules
language plpgsql
security invoker
set search_path = dispatcher, pg_catalog
as $$
declare
  v_row dispatcher.series_schedules%rowtype;
begin
  if p_status not in ('SUCCESS', 'SKIPPED', 'FAILED') then
    raise exception 'Invalid schedule completion status: %', p_status using errcode = 'invalid_parameter_value';
  end if;

  update dispatcher.series_schedules s
  set in_progress_until = case
        when coalesce(p_backoff_minutes, 0) > 0 then now() + make_interval(mins => p_backoff_minutes)
        else null
      end,
      last_status = p_status,
      next_due_at = coalesce(p_next_due_at, s.next_due_at),
      last_success_at = case when p_status in ('SUCCESS', 'SKIPPED') and coalesce(p_backoff_minutes, 0) = 0 then now() else s.last_success_at end,
      coverage_watermark = case when p_status in ('SUCCESS', 'SKIPPED') and p_coverage_watermark is not null then p_coverage_watermark else s.coverage_watermark end,
      last_uncovered_gap = case when p_status in ('SUCCESS', 'SKIPPED') then p_uncovered_gap else s.last_uncovered_gap end,
      last_error = case when p_status = 'FAILED' or p_error is not null then left(coalesce(p_error, 'Unknown schedule failure'), 350) else null end
  where s.series = p_series
  returning * into v_row;

  return v_row;
end;
$$;

-- 6. Atomic restore of last QA-passed draft version (preserves immutability, invalidates stale tokens, requires fresh approval)
create or replace function dispatcher.restore_last_valid_draft_version(
  p_action_nonce text,
  p_approver_id bigint,
  p_chat_id bigint,
  p_approval_ttl_hours integer default 24
)
returns table (
  draft_id bigint,
  draft_version_id bigint,
  version integer,
  restored_from_version integer,
  series text,
  is_fixture boolean,
  text text,
  payload_hash text,
  model_id text,
  prompt_version text,
  story_count integer,
  weighted_chars integer,
  approve_nonce text,
  revise_nonce text,
  sources_nonce text,
  reject_nonce text
)
language plpgsql
security invoker
set search_path = dispatcher, pg_catalog
as $$
declare
  v_token dispatcher.telegram_action_tokens%rowtype;
  v_draft dispatcher.drafts%rowtype;
  v_last_valid dispatcher.draft_versions%rowtype;
  v_created dispatcher.draft_versions%rowtype;
  v_restored_qa jsonb;
  v_approve_nonce text;
  v_revise_nonce text;
  v_sources_nonce text;
  v_reject_nonce text;
begin
  select * into v_token
  from dispatcher.telegram_action_tokens t
  where t.action_nonce = p_action_nonce
  for update;

  if not found or v_token.action_type <> 'restore' or v_token.consumed_at is not null or v_token.expires_at <= now() then
    raise exception 'Invalid, expired, or consumed restore token' using errcode = 'check_violation';
  end if;

  if v_token.chat_id <> p_chat_id then
    raise exception 'Chat ID mismatch for restore token' using errcode = 'insufficient_privilege';
  end if;

  select * into v_draft
  from dispatcher.drafts d
  where d.id = v_token.draft_id
  for update;

  if not found then
    raise exception 'Draft % not found', v_token.draft_id using errcode = 'no_data_found';
  end if;

  if v_draft.status in ('PUBLISHING', 'PUBLISHED', 'DRY_RUN_COMPLETE', 'REJECTED', 'EXPIRED', 'APPROVED') then
    raise exception 'Draft % cannot be restored from status %', v_draft.id, v_draft.status
      using errcode = 'check_violation';
  end if;

  if v_draft.current_version <> v_token.expected_version then
    raise exception 'Stale restore token for v% (current v%)', v_token.expected_version, v_draft.current_version
      using errcode = 'check_violation';
  end if;

  select * into v_last_valid
  from dispatcher.draft_versions dv
  where dv.draft_id = v_draft.id
    and dv.qa_passed = true
  order by dv.version desc
  limit 1;

  if not found then
    raise exception 'No prior QA-passed version exists for draft %', v_draft.id
      using errcode = 'no_data_found';
  end if;

  v_restored_qa := coalesce(v_last_valid.qa_result, '{}'::jsonb) || jsonb_build_object(
    'restored_from_version', v_last_valid.version,
    'restored_after_failed_version', v_draft.current_version,
    'restored_by_user_id', p_approver_id,
    'restored_at', now()
  );

  -- Create a brand-new immutable version; automatically invalidates all prior open tokens
  select * into v_created
  from dispatcher.create_draft_version(
    v_draft.id,
    v_last_valid.text,
    v_last_valid.payload,
    v_last_valid.payload_hash,
    v_last_valid.included_events,
    v_last_valid.claim_map,
    v_restored_qa,
    true,
    v_last_valid.model_id,
    v_last_valid.prompt_version,
    format('Restored last valid version v%s after v%s failed QA (requires fresh approval)', v_last_valid.version, v_draft.current_version),
    v_last_valid.is_fixture
  );

  -- Issue fresh version-bound action tokens requiring fresh approval
  with issued as (
    insert into dispatcher.telegram_action_tokens (
      action_nonce, action_type, draft_id, draft_version_id,
      expected_version, expected_payload_hash, chat_id, expires_at
    )
    select
      encode(extensions.gen_random_bytes(12), 'hex'),
      act,
      v_created.draft_id,
      v_created.id,
      v_created.version,
      v_created.payload_hash,
      p_chat_id,
      now() + make_interval(hours => greatest(coalesce(p_approval_ttl_hours, 24), 1))
    from unnest(array['approve', 'revise', 'sources', 'reject']) as act
    returning action_type, action_nonce
  )
  select
    max(case when action_type = 'approve' then action_nonce end),
    max(case when action_type = 'revise' then action_nonce end),
    max(case when action_type = 'sources' then action_nonce end),
    max(case when action_type = 'reject' then action_nonce end)
  into v_approve_nonce, v_revise_nonce, v_sources_nonce, v_reject_nonce
  from issued;

  return query select
    v_created.draft_id,
    v_created.id,
    v_created.version,
    v_last_valid.version,
    v_draft.series,
    v_created.is_fixture,
    v_created.text,
    v_created.payload_hash,
    v_created.model_id,
    v_created.prompt_version,
    coalesce(jsonb_array_length(v_created.included_events), 0)::int,
    coalesce((v_last_valid.qa_result ->> 'weighted_length')::int, char_length(v_created.text))::int,
    v_approve_nonce,
    v_revise_nonce,
    v_sources_nonce,
    v_reject_nonce;
end;
$$;

-- 7. Maintenance recovery RPC for interrupted workflows, expired publish leases, and stuck schedule locks
create or replace function dispatcher.recover_stale_runtime_state(
  p_run_timeout_minutes integer default 30
)
returns table (
  stale_runs_failed integer,
  stale_dry_jobs_failed integer,
  stale_live_jobs_unknown integer,
  stale_schedule_leases_cleared integer
)
language plpgsql
security invoker
set search_path = dispatcher, pg_catalog
as $$
declare
  v_runs integer := 0;
  v_dry_jobs integer := 0;
  v_live_jobs integer := 0;
  v_sched integer := 0;
begin
  -- 7.1 Mark interrupted/abandoned workflow runs stuck in RUNNING past timeout as FAILED
  with stale_runs as (
    update dispatcher.workflow_runs
    set status = 'FAILED',
        sanitized_error = coalesce(sanitized_error, 'Interrupted or timed out before completion (recovered by maintenance)'),
        finished_at = now()
    where status = 'RUNNING'
      and started_at <= now() - make_interval(mins => greatest(coalesce(p_run_timeout_minutes, 30), 5))
    returning id
  )
  select count(*)::int into v_runs from stale_runs;

  -- 7.2 Dry-run publish jobs stuck in CLAIMED past lease_until -> FAILED (safe to fail cleanly)
  with stale_dry as (
    update dispatcher.publish_jobs pj
    set state = 'FAILED',
        lease_until = null,
        last_error = 'Dry-run publish lease expired after workflow interruption'
    where pj.state = 'CLAIMED'
      and pj.mode = 'dry_run'
      and pj.lease_until is not null
      and pj.lease_until <= now()
    returning pj.draft_id
  ),
  mark_dry_drafts as (
    update dispatcher.drafts d
    set status = 'FAILED'
    where d.id in (select draft_id from stale_dry)
      and d.status = 'PUBLISHING'
    returning d.id
  )
  select count(*)::int into v_dry_jobs from stale_dry;

  -- 7.3 Live non-dry-run publish jobs stuck in CLAIMED past lease_until -> PUBLISH_UNKNOWN (NEVER blind retry!)
  with stale_live as (
    update dispatcher.publish_jobs pj
    set state = 'PUBLISH_UNKNOWN',
        lease_until = null,
        last_error = 'Live publish lease expired after interruption — manual reconciliation required before any retry'
    where pj.state = 'CLAIMED'
      and pj.mode <> 'dry_run'
      and pj.lease_until is not null
      and pj.lease_until <= now()
    returning pj.draft_id
  ),
  mark_live_drafts as (
    update dispatcher.drafts d
    set status = 'PUBLISH_UNKNOWN'
    where d.id in (select draft_id from stale_live)
      and d.status = 'PUBLISHING'
    returning d.id
  )
  select count(*)::int into v_live_jobs from stale_live;

  -- 7.4 Clear abandoned series_schedules leases past in_progress_until
  with stale_sched as (
    update dispatcher.series_schedules
    set in_progress_until = null,
        last_status = 'FAILED',
        last_error = 'Scheduled run lease expired after interruption'
    where in_progress_until is not null
      and in_progress_until <= now()
    returning series
  )
  select count(*)::int into v_sched from stale_sched;

  return query select v_runs, v_dry_jobs, v_live_jobs, v_sched;
end;
$$;

-- 8. Restrict new RPC execution strictly to dispatcher_app
revoke all on function dispatcher.claim_series_schedule_lease(text, integer) from public;
revoke all on function dispatcher.complete_series_schedule_run(text, text, timestamptz, timestamptz, jsonb, text, integer) from public;
revoke all on function dispatcher.restore_last_valid_draft_version(text, bigint, bigint, integer) from public;
revoke all on function dispatcher.recover_stale_runtime_state(integer) from public;

grant execute on function dispatcher.claim_series_schedule_lease(text, integer) to dispatcher_app;
grant execute on function dispatcher.complete_series_schedule_run(text, text, timestamptz, timestamptz, jsonb, text, integer) to dispatcher_app;
grant execute on function dispatcher.restore_last_valid_draft_version(text, bigint, bigint, integer) to dispatcher_app;
grant execute on function dispatcher.recover_stale_runtime_state(integer) to dispatcher_app;
