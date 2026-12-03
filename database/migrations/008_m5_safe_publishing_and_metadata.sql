-- ============================================================================
-- The AI Dispatcher — Migration 008: Safe X Publishing Gates, Dry-Run/Live
-- Isolation, PUBLISH_UNKNOWN Reconciliation & Launch Analytics Metadata (M5)
-- Target: Supabase Postgres 17 (private schema `dispatcher`)
-- ============================================================================

-- 1. Extend immutable published_posts with launch metadata columns for M6 analytics
--    (Adding nullable/defaulted columns preserves the before-update/delete immutability trigger.)
alter table dispatcher.published_posts
  add column if not exists draft_version_id bigint references dispatcher.draft_versions(id) on delete restrict,
  add column if not exists x_account_id text,
  add column if not exists editorial_metadata jsonb not null default '{}'::jsonb;

create index if not exists published_posts_draft_version_id_idx
  on dispatcher.published_posts (draft_version_id)
  where draft_version_id is not null;

-- 2. Seed M5 X publishing & entitlement runtime_config keys (ZERO secrets!)
insert into dispatcher.runtime_config (key, value, description)
values
  ('x_expected_user_id', '""'::jsonb, 'Verified numeric X user ID for @TheAIDispatcher (fail-closed while empty)'),
  ('x_account_subscription_type', '"unknown"'::jsonb, 'Verified X subscription_type from read-only /2/users/me'),
  ('x_verified_type', '"none"'::jsonb, 'Verified X verified_type from read-only /2/users/me'),
  ('x_long_form_verified', 'false'::jsonb, 'True only after X Premium/Plus >280-char entitlement is verified'),
  ('x_max_post_chars', '280'::jsonb, 'Maximum weighted X characters permitted for single-post mode (280 non-Premium; 25000 Premium/Plus)'),
  ('x_monthly_budget_usd', '5.00'::jsonb, 'Provider-specific monthly spend cap for X API v2 in USD'),
  ('x_reserve_per_post_usd', '0.02'::jsonb, 'Conservative pre-call reservation per link-free X post ($0.015 write + $0.001 read)')
on conflict (key) do nothing;

-- 3. Extend reserve_provider_budget to enforce x_monthly_budget_usd for provider = 'x'
create or replace function dispatcher.reserve_provider_budget(
  p_provider text,
  p_workflow_name text,
  p_run_id bigint,
  p_reserve_usd numeric,
  p_lease_minutes integer default 10
)
returns table (
  allowed boolean,
  reservation_id bigint,
  reason text,
  provider_mtd_usd numeric,
  provider_cap_usd numeric,
  total_mtd_usd numeric,
  total_cap_usd numeric
)
language plpgsql
security invoker
set search_path = dispatcher, pg_catalog
as $$
declare
  v_active_count integer := 0;
  v_total_cap numeric := 30;
  v_provider_cap numeric := null;
  v_total_ledger numeric := 0;
  v_provider_ledger numeric := 0;
  v_total_reserved numeric := 0;
  v_provider_reserved numeric := 0;
  v_res_id bigint := null;
begin
  perform pg_advisory_xact_lock(hashtext('dispatcher_budget:' || coalesce(p_provider, 'unknown')));

  update dispatcher.budget_reservations
  set state = 'EXPIRED',
      reconciled_at = now()
  where state = 'ACTIVE'
    and expires_at <= now();

  select count(*)::int into v_active_count
  from dispatcher.budget_reservations
  where provider = p_provider
    and state = 'ACTIVE'
    and expires_at > now();

  select coalesce((value #>> '{}')::numeric, 30) into v_total_cap
  from dispatcher.runtime_config
  where key = 'monthly_budget_usd';
  v_total_cap := coalesce(v_total_cap, 30);

  if p_provider = 'xai' then
    select coalesce((value #>> '{}')::numeric, 10) into v_provider_cap
    from dispatcher.runtime_config
    where key = 'grok_monthly_budget_usd';
    v_provider_cap := coalesce(v_provider_cap, 10);
  elsif p_provider = 'x' then
    select coalesce((value #>> '{}')::numeric, 5) into v_provider_cap
    from dispatcher.runtime_config
    where key = 'x_monthly_budget_usd';
    v_provider_cap := coalesce(v_provider_cap, 5);
  end if;

  select coalesce(sum(cost_usd), 0)::numeric(12,6) into v_total_ledger
  from dispatcher.usage_ledger
  where created_at >= date_trunc('month', now());

  select coalesce(sum(cost_usd), 0)::numeric(12,6) into v_provider_ledger
  from dispatcher.usage_ledger
  where created_at >= date_trunc('month', now())
    and provider = p_provider;

  select coalesce(sum(reserved_usd), 0)::numeric(12,6) into v_total_reserved
  from dispatcher.budget_reservations
  where state = 'ACTIVE'
    and expires_at > now();

  select coalesce(sum(reserved_usd), 0)::numeric(12,6) into v_provider_reserved
  from dispatcher.budget_reservations
  where provider = p_provider
    and state = 'ACTIVE'
    and expires_at > now();

  if v_active_count > 0 then
    return query select
      false, null::bigint, 'concurrent_run_active',
      (v_provider_ledger + v_provider_reserved), v_provider_cap,
      (v_total_ledger + v_total_reserved), v_total_cap;
    return;
  end if;

  if v_provider_cap is not null and (v_provider_ledger + v_provider_reserved + greatest(coalesce(p_reserve_usd, 0), 0)) > v_provider_cap then
    return query select
      false, null::bigint, 'provider_monthly_budget_exceeded',
      (v_provider_ledger + v_provider_reserved), v_provider_cap,
      (v_total_ledger + v_total_reserved), v_total_cap;
    return;
  end if;

  if (v_total_ledger + v_total_reserved + greatest(coalesce(p_reserve_usd, 0), 0)) > v_total_cap then
    return query select
      false, null::bigint, 'total_monthly_budget_exceeded',
      (v_provider_ledger + v_provider_reserved), v_provider_cap,
      (v_total_ledger + v_total_reserved), v_total_cap;
    return;
  end if;

  insert into dispatcher.budget_reservations (
    provider, workflow_name, run_id, reserved_usd, state, expires_at
  ) values (
    p_provider,
    coalesce(p_workflow_name, 'unknown'),
    p_run_id,
    greatest(coalesce(p_reserve_usd, 0), 0),
    'ACTIVE',
    now() + make_interval(mins => greatest(coalesce(p_lease_minutes, 10), 1))
  )
  returning id into v_res_id;

  return query select
    true, v_res_id, 'reserved',
    (v_provider_ledger + v_provider_reserved), v_provider_cap,
    (v_total_ledger + v_total_reserved), v_total_cap;
end;
$$;

-- 4. Harden approve_draft_version:
--    - Require exact mode match between p_publish_mode and payload->>'mode' so a draft
--      previewed/hashed in dry_run mode can NEVER be approved as a live publication.
--    - Require exact account match between p_destination_account and payload->>'destination_account'.
--    - Enforce kill switches (dry_run=false & publishing_enabled=true) before queuing any live mode.
--    - Enforce fixture + restricted-data gate across included_events before queuing any live mode.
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
#variable_conflict use_column
declare
  v_token dispatcher.telegram_action_tokens%rowtype;
  v_draft dispatcher.drafts%rowtype;
  v_version dispatcher.draft_versions%rowtype;
  v_approval_id bigint;
  v_job_id bigint;
  v_expires_at timestamptz;
  v_payload_mode text;
  v_payload_account text;
  v_dry_run boolean := true;
  v_publishing_enabled boolean := false;
  v_restricted_count integer := 0;
begin
  select t.* into v_token
  from dispatcher.telegram_action_tokens as t
  where t.action_nonce = p_action_nonce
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

  select d.* into v_draft
  from dispatcher.drafts as d
  where d.id = v_token.draft_id
  for update;

  if v_draft.status not in ('AWAITING_REVIEW', 'QA_PASSED') then
    raise exception 'Draft % cannot be approved from status %', v_draft.id, v_draft.status
      using errcode = 'check_violation';
  end if;

  select dv.* into v_version
  from dispatcher.draft_versions as dv
  where dv.id = v_token.draft_version_id;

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

  -- Bind approval strictly to the exact publish mode & destination account hashed in the draft payload
  v_payload_mode := coalesce(v_version.payload ->> 'mode', 'dry_run');
  v_payload_account := coalesce(v_version.payload ->> 'destination_account', '');

  if p_publish_mode <> v_payload_mode then
    raise exception 'Publish mode mismatch: draft v% was prepared for mode %, not %. Regenerate in target mode before approving.',
      v_version.version, v_payload_mode, p_publish_mode
      using errcode = 'check_violation';
  end if;

  if v_payload_account <> '' and lower(v_payload_account) <> lower(p_destination_account) then
    raise exception 'Destination account mismatch: draft v% bound to %, not %',
      v_version.version, v_payload_account, p_destination_account
      using errcode = 'insufficient_privilege';
  end if;

  -- Hard fixture gate: synthetic data may NEVER enter a non-dry-run publish mode
  if p_publish_mode <> 'dry_run' and (v_draft.is_fixture or v_version.is_fixture) then
    raise exception 'Fixture gate blocked non-dry-run publish mode % for fixture draft %',
      p_publish_mode, v_draft.id
      using errcode = 'insufficient_privilege';
  end if;

  -- Live X API modes require active kill switches AND zero restricted/ineligible events
  if p_publish_mode in ('single_long', 'thread') then
    select
      coalesce(max(case when key = 'dry_run' then value #>> '{}' end)::boolean, true),
      coalesce(max(case when key = 'publishing_enabled' then value #>> '{}' end)::boolean, false)
    into v_dry_run, v_publishing_enabled
    from dispatcher.runtime_config;

    if v_dry_run or not v_publishing_enabled then
      raise exception 'Live publish kill switch active (dry_run=%, publishing_enabled=%)', v_dry_run, v_publishing_enabled
        using errcode = 'insufficient_privilege';
    end if;

    select count(*)::int into v_restricted_count
    from jsonb_array_elements(coalesce(v_version.included_events, '[]'::jsonb)) inc
    left join dispatcher.news_events ne
      on ne.event_key = coalesce(inc ->> 'event_id', inc ->> 'event_key')
     and ne.environment = v_draft.environment
    where ne.id is null
       or ne.is_fixture = true
       or ne.rights_status in ('x_derived_restricted', 'fixture_only', 'blocked')
       or ne.evidence_rights_tier in ('x_derived_restricted', 'fixture_only', 'blocked')
       or ne.verification_status not in ('confirmed', 'credible_report');

    if v_restricted_count > 0 then
      raise exception 'Restricted/ineligible event gate blocked live approval for draft % (% event(s))',
        v_draft.id, v_restricted_count
        using errcode = 'insufficient_privilege';
    end if;
  end if;

  update dispatcher.telegram_action_tokens as t
  set consumed_at = now()
  where t.draft_id = v_draft.id
    and t.consumed_at is null;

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
    format('%s:draft:%s:v%s:%s:%s', v_draft.environment, v_draft.id, v_version.version, p_publish_mode, v_version.payload_hash),
    'QUEUED'
  )
  returning id into v_job_id;

  update dispatcher.drafts as d
  set status = 'APPROVED'
  where d.id = v_draft.id;

  return query
  select v_approval_id, v_job_id, v_draft.id, v_version.id, v_version.version, v_version.payload_hash, p_publish_mode;
end;
$$;

-- 5. Harden claim_publish_job:
--    - Enforce triple hash match (publish_jobs = draft_versions = approvals)
--    - Enforce mode match (publish_jobs.mode = approvals.publish_mode = payload->>'mode')
--    - Enforce live kill switches (dry_run=false AND publishing_enabled=true from runtime_config)
--    - Block duplicate live publication if a non-dry-run published_posts row already exists for draft_id
--    - Block fixtures & restricted events on all live modes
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
  v_dry_run boolean := true;
  v_cfg_pub boolean := false;
begin
  select
    coalesce(max(case when key = 'dry_run' then value #>> '{}' end)::boolean, true),
    coalesce(max(case when key = 'publishing_enabled' then value #>> '{}' end)::boolean, false)
  into v_dry_run, v_cfg_pub
  from dispatcher.runtime_config;

  select pj.* into v_job
  from dispatcher.publish_jobs pj
  join dispatcher.drafts d on d.id = pj.draft_id
  join dispatcher.draft_versions dv on dv.id = pj.draft_version_id
  join dispatcher.approvals a on a.id = pj.approval_id
  where pj.state = 'QUEUED'
    and pj.environment = p_environment
    and lower(pj.account_id) = lower(p_expected_account)
    and d.status = 'APPROVED'
    and d.current_version = dv.version
    and dv.qa_passed = true
    and dv.payload_hash = pj.payload_hash
    and a.payload_hash = pj.payload_hash
    and a.decision = 'APPROVED'
    and a.publish_mode = pj.mode
    and coalesce(pj.payload ->> 'mode', '') = pj.mode
    and a.expires_at > now()
    and (
      pj.mode = 'dry_run'
      or (
        pj.mode = 'manual'
        and d.is_fixture = false
        and dv.is_fixture = false
      )
      or (
        pj.mode in ('single_long', 'thread')
        and p_publishing_enabled = true
        and v_cfg_pub = true
        and v_dry_run = false
        and d.is_fixture = false
        and dv.is_fixture = false
        and not exists (
          select 1
          from dispatcher.published_posts pp
          where pp.draft_id = pj.draft_id
            and pp.mode <> 'dry_run'
        )
        and not exists (
          select 1
          from jsonb_array_elements(coalesce(dv.included_events, '[]'::jsonb)) inc
          left join dispatcher.news_events ne
            on ne.event_key = coalesce(inc ->> 'event_id', inc ->> 'event_key')
           and ne.environment = d.environment
          where ne.id is null
             or ne.is_fixture = true
             or ne.rights_status in ('x_derived_restricted', 'fixture_only', 'blocked')
             or ne.evidence_rights_tier in ('x_derived_restricted', 'fixture_only', 'blocked')
             or ne.verification_status not in ('confirmed', 'credible_report')
        )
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

-- 6. Upgrade complete_publish_job to automatically snapshot full M6 launch
--    analytics metadata (model, prompt, topics, companies, revision history,
--    ET publish timestamp, reconciliation flag) into immutable published_posts.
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
  v_draft dispatcher.drafts%rowtype;
  v_ver dispatcher.draft_versions%rowtype;
  v_app dispatcher.approvals%rowtype;
  v_initial_model text;
  v_revision_history jsonb := '[]'::jsonb;
  v_topics jsonb := '[]'::jsonb;
  v_companies jsonb := '[]'::jsonb;
  v_categories jsonb := '[]'::jsonb;
  v_editorial_meta jsonb := '{}'::jsonb;
  v_was_reconciled boolean := false;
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

  v_was_reconciled := v_job.state in ('PUBLISH_UNKNOWN', 'MANUAL_PENDING');

  if p_new_state in ('PUBLISHED', 'DRY_RUN_COMPLETE') then
    select * into v_draft from dispatcher.drafts where id = v_job.draft_id;
    select * into v_ver from dispatcher.draft_versions where id = v_job.draft_version_id;
    select * into v_app from dispatcher.approvals where id = v_job.approval_id;

    select dv1.model_id into v_initial_model
    from dispatcher.draft_versions dv1
    where dv1.draft_id = v_job.draft_id
    order by dv1.version asc
    limit 1;

    select coalesce(jsonb_agg(jsonb_build_object(
      'version', r.version,
      'model_id', r.model_id,
      'prompt_version', r.prompt_version,
      'qa_passed', r.qa_passed,
      'change_summary', r.change_summary,
      'created_at', r.created_at
    ) order by r.version asc), '[]'::jsonb)
    into v_revision_history
    from dispatcher.draft_versions r
    where r.draft_id = v_job.draft_id
      and r.version <= v_ver.version;

    with inc_events as (
      select ne.event_key, ne.company, ne.product, ne.category, ne.headline, ne.discovery_provider, ne.general_score, ne.battle_score
      from jsonb_array_elements(coalesce(v_ver.included_events, '[]'::jsonb)) inc
      join dispatcher.news_events ne
        on ne.event_key = coalesce(inc ->> 'event_id', inc ->> 'event_key')
       and ne.environment = v_draft.environment
    )
    select
      coalesce((select jsonb_agg(jsonb_build_object(
        'event_key', event_key,
        'company', company,
        'product', product,
        'category', category,
        'headline', headline,
        'discovery_provider', discovery_provider,
        'general_score', general_score,
        'battle_score', battle_score
      )) from inc_events), '[]'::jsonb),
      coalesce((select jsonb_agg(distinct company) from inc_events where company is not null), '[]'::jsonb),
      coalesce((select jsonb_agg(distinct category) from inc_events where category is not null), '[]'::jsonb)
    into v_topics, v_companies, v_categories;

    v_editorial_meta := jsonb_build_object(
      'series', v_draft.series,
      'environment', v_draft.environment,
      'window_start', v_draft.window_start,
      'window_end', v_draft.window_end,
      'draft_version', v_ver.version,
      'model_id', v_ver.model_id,
      'initial_model_id', coalesce(v_initial_model, v_ver.model_id),
      'prompt_version', v_ver.prompt_version,
      'effort', coalesce(v_ver.qa_result ->> 'effort', 'low'),
      'revision_count', greatest(v_ver.version - 1, 0),
      'revision_history', v_revision_history,
      'story_count', coalesce(jsonb_array_length(v_ver.included_events), 0),
      'weighted_char_count', coalesce((v_ver.qa_result ->> 'weighted_length')::int, char_length(v_ver.text)),
      'companies', v_companies,
      'categories', v_categories,
      'topics', v_topics,
      'approver_id', v_app.approver_id,
      'approved_at', v_app.approved_at,
      'publish_mode', v_job.mode,
      'x_account_handle', v_job.account_id,
      'published_at_et', to_char(now() at time zone 'America/New_York', 'Dy YYYY-MM-DD HH24:MI "ET"'),
      'reconciled', v_was_reconciled
    );

    for v_post in select * from jsonb_array_elements(coalesce(p_posts, '[]'::jsonb))
    loop
      insert into dispatcher.published_posts (
        job_id, draft_id, draft_version_id, part_index,
        x_post_id, x_url, x_account_id, content_hash, mode, editorial_metadata
      ) values (
        v_job.id,
        v_job.draft_id,
        v_job.draft_version_id,
        coalesce((v_post ->> 'part_index')::integer, 0),
        case when v_job.mode = 'dry_run' then null else v_post ->> 'x_post_id' end,
        v_post ->> 'x_url',
        nullif(v_post ->> 'x_account_id', ''),
        coalesce(v_post ->> 'content_hash', v_job.payload_hash),
        v_job.mode,
        v_editorial_meta || coalesce(v_post -> 'extra_metadata', '{}'::jsonb)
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
