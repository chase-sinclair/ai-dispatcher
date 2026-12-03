-- M5.1 remains fail closed until the supervised job is authorized separately.
begin;

alter table dispatcher.source_items drop constraint source_items_status_check;
alter table dispatcher.source_items add constraint source_items_status_check check (
  status in ('INGESTED','PROCESSED','SKIPPED_STALE','SKIPPED_LOW_SIGNAL','FAILED',
             'INSUFFICIENT_EVIDENCE','INVALID_MAPPING','UNASSESSED')
);
update dispatcher.source_items
set status = 'INSUFFICIENT_EVIDENCE'
where status in ('PROCESSED','SKIPPED_LOW_SIGNAL') and length(coalesce(summary_excerpt, '')) < 100;

insert into dispatcher.runtime_config(key, value)
values ('m51_new_drafts_after', to_jsonb(clock_timestamp())), ('m51_supervised_job_id', 'null')
on conflict (key) do nothing;

-- Start a checkpoint immediately before each xAI request. A crash or missing
-- usage leaves an unknown bill, including when a crash precedes the actual send.
create table dispatcher.grok_attempts (
  run_id bigint not null references dispatcher.workflow_runs(id),
  stage text not null check (stage in ('a','b','web')),
  state text not null default 'unknown' check (state in ('unknown','reported','reconciled')),
  started_at timestamptz not null default clock_timestamp(),
  primary key(run_id, stage)
);
alter table dispatcher.grok_attempts enable row level security;
create policy dispatcher_app_access on dispatcher.grok_attempts for all to dispatcher_app
  using (true) with check (true);
grant select, insert, update (state) on dispatcher.grok_attempts to dispatcher_app;
grant delete on dispatcher.source_items to dispatcher_app;

-- A password and runtime connection are provisioned separately. Until then
-- the role has no usable credential.
do $$
begin
  if not exists (select from pg_roles where rolname = 'dispatcher_n8n') then
    create role dispatcher_n8n nologin inherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
  end if;
end $$;
grant dispatcher_app to dispatcher_n8n;
revoke insert, update on dispatcher.runtime_config from dispatcher_app;
grant update(value) on dispatcher.runtime_config to dispatcher_app;
create policy dispatcher_runtime_config_write on dispatcher.runtime_config
  as restrictive for update to dispatcher_app
  using (key in ('scheduling_enabled','schedule_general_enabled','schedule_battle_labs_enabled',
                 'grok_research_enabled','budget_warn_last_sent_date'))
  with check (key in ('scheduling_enabled','schedule_general_enabled','schedule_battle_labs_enabled',
                      'grok_research_enabled','budget_warn_last_sent_date'));

alter table dispatcher.social_leads_restricted add column candidate_primary_urls jsonb not null default '[]';

alter table dispatcher.publish_jobs add column send_authorized_at timestamptz;
alter table dispatcher.publish_jobs add column observed_x_post_id text;

create function dispatcher.event_evidence_current(p_event_id bigint, p_version integer)
returns boolean language sql stable security invoker
set search_path = dispatcher, pg_catalog as $$
  select exists (
    select from dispatcher.news_events ne
    where ne.id = p_event_id and ne.version = p_version
      and not ne.is_fixture
      and ne.verification_status in ('confirmed','credible_report')
      and ne.rights_status in ('permitted_primary','licensed_reuse')
      and ne.evidence_rights_tier in ('public_factual_primary','public_factual_secondary')
      and case when jsonb_typeof(ne.claims) = 'array' then jsonb_array_length(ne.claims) > 0 else false end
      and not exists (
        select from jsonb_array_elements(ne.claims) claim
        where nullif(claim ->> 'id','') is null or nullif(claim ->> 'text','') is null
          or case when jsonb_typeof(claim -> 'evidence_ids') = 'array'
               then jsonb_array_length(claim -> 'evidence_ids') = 0 else true end
          or exists (
            select from jsonb_array_elements_text(claim -> 'evidence_ids') ref
            where not exists (
              select from dispatcher.evidence ev
              where ev.event_id = ne.id and ev.event_version = ne.version
                and ev.evidence_ref = ref and ev.supported_claim_ids ? (claim ->> 'id')
                and ev.published_at is not null and ev.verified_at is not null
                and ev.retention_until > now() and not ev.is_fixture
                and ev.authorized_source_ref ~ '^https://[^/@]+/'
                and lower(ev.authorized_source_ref) !~ '^https://([^/]+\.)?(x\.com|twitter\.com|t\.co)/'
                and ev.rights_class in ('permitted_primary','licensed_reuse')
                and not exists (
                  select from dispatcher.source_items si
                  where si.canonical_url = ev.authorized_source_ref
                    and (si.status in ('INSUFFICIENT_EVIDENCE','INVALID_MAPPING','UNASSESSED')
                         or length(coalesce(si.summary_excerpt, '')) < 100)
                )
            )
          )
      )
  );
$$;

create function dispatcher.clear_supervised_x_write(
  p_job_id bigint, p_hash text, p_identity text, p_handle text, p_reservation_id bigint
)
returns table (job_id bigint, payload_text text) language sql volatile security invoker
set search_path = dispatcher, pg_catalog as $$
  with cfg as (
    select jsonb_object_agg(key, value) as c from dispatcher.runtime_config
  )
  update dispatcher.publish_jobs pj
  set send_authorized_at = clock_timestamp()
  from cfg, dispatcher.draft_versions dv, dispatcher.drafts d, dispatcher.approvals a,
       dispatcher.budget_reservations br
  where pj.id = p_job_id and (cfg.c ->> 'm51_supervised_job_id') = pj.id::text
    and cfg.c -> 'dry_run' = 'false' and cfg.c -> 'publishing_enabled' = 'true'
    and cfg.c ->> 'publish_mode' = 'single_long'
    and cfg.c ->> 'environment' = pj.environment
    and cfg.c ->> 'x_expected_user_id' = p_identity and p_identity ~ '^[0-9]+$'
    and lower(cfg.c ->> 'x_account_handle') = lower(p_handle)
    and lower(pj.account_id) = lower(p_handle)
    and pj.mode = 'single_long' and pj.state = 'CLAIMED' and pj.attempt_count = 1
    and pj.lease_until > clock_timestamp() + interval '65 seconds' and pj.send_authorized_at is null
    and pj.payload_hash = p_hash and pj.payload ->> 'mode' = pj.mode
    and nullif(pj.payload ->> 'text','') is not null
    and (cfg.c -> 'allow_links_in_body' = 'true' or pj.payload ->> 'text' !~* 'https?://')
    and pj.draft_id = d.id and d.status = 'PUBLISHING' and not d.is_fixture
    and d.created_at >= (cfg.c ->> 'm51_new_drafts_after')::timestamptz
    and pj.draft_version_id = dv.id and dv.draft_id = d.id and dv.version = d.current_version
    and dv.qa_passed and not dv.is_fixture and dv.payload_hash = p_hash and dv.payload = pj.payload
    and a.id = pj.approval_id and a.draft_id = d.id and a.draft_version_id = dv.id
    and a.decision = 'APPROVED' and a.payload_hash = p_hash and a.publish_mode = pj.mode
    and lower(a.destination_account) = lower(p_handle) and a.expires_at > clock_timestamp()
    and br.id = p_reservation_id and br.provider = 'x' and br.workflow_name = '04 - Safe Publisher'
    and br.state = 'ACTIVE' and br.expires_at > clock_timestamp()
    and jsonb_array_length(dv.included_events) > 0
    and not exists (
      select from jsonb_array_elements(dv.included_events) inc
      left join dispatcher.news_events ne on ne.event_key = inc ->> 'event_id' and ne.environment = d.environment
      where ne.id is null or ne.version::text is distinct from inc ->> 'version'
        or not dispatcher.event_evidence_current(ne.id, ne.version)
    )
    and jsonb_array_length(dv.claim_map) > 0
    and not exists (
      select from jsonb_array_elements(dv.claim_map) mapped
      where coalesce(jsonb_array_length(mapped -> 'claim_ids'), 0) = 0
        or coalesce(jsonb_array_length(mapped -> 'evidence_ids'), 0) = 0
        or exists (
          select from jsonb_array_elements_text(mapped -> 'claim_ids') cid
          where not exists (
            select from jsonb_array_elements(dv.included_events) inc
            join dispatcher.news_events ne on ne.event_key = inc ->> 'event_id' and ne.environment = d.environment
            cross join lateral jsonb_array_elements(ne.claims) fact
            where fact ->> 'id' = cid and (fact -> 'evidence_ids') ?| array(
              select jsonb_array_elements_text(mapped -> 'evidence_ids')
            )
          )
        )
    )
    and not exists (
      select from dispatcher.published_posts pp where pp.draft_id = d.id and pp.mode <> 'dry_run'
    )
  returning pj.id, pj.payload ->> 'text';
$$;

revoke all on function dispatcher.event_evidence_current(bigint, integer) from public;
revoke all on function dispatcher.clear_supervised_x_write(bigint,text,text,text,bigint) from public;
grant execute on function dispatcher.event_evidence_current(bigint, integer) to dispatcher_app;
grant execute on function dispatcher.clear_supervised_x_write(bigint,text,text,text,bigint) to dispatcher_app;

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
  perform pg_advisory_xact_lock(hashtext('dispatcher_budget:aggregate'));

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
  elsif p_provider in ('anthropic', 'gemini') then
    select (value #>> '{}')::numeric into v_provider_cap
    from dispatcher.runtime_config where key = p_provider || '_monthly_budget_usd';
  end if;

  if p_provider = 'xai' and exists (
    select 1 from dispatcher.grok_attempts where state = 'unknown'
  ) then
    return query select false, null::bigint, 'unresolved_xai_billing', 0::numeric, v_provider_cap, 0::numeric, v_total_cap;
    return;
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
create or replace function dispatcher.claim_intended_publish_job(
  p_environment text,
  p_expected_account text,
  p_publishing_enabled boolean,
  p_lease_seconds integer,
  p_job_id bigint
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
    and (pj.id = p_job_id or (p_job_id = 0 and pj.mode = 'dry_run'))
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
        and d.created_at >= (select (value #>> '{}')::timestamptz from dispatcher.runtime_config where key = 'm51_new_drafts_after')
        and d.is_fixture = false
        and dv.is_fixture = false
      )
      or (
        pj.mode in ('single_long', 'thread')
        and p_job_id > 0
        and pj.id::text = (select value #>> '{}' from dispatcher.runtime_config where key = 'm51_supervised_job_id')
        and d.created_at >= (select (value #>> '{}')::timestamptz from dispatcher.runtime_config where key = 'm51_new_drafts_after')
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
revoke all on function dispatcher.claim_intended_publish_job(text,text,boolean,integer,bigint) from public;
grant execute on function dispatcher.claim_intended_publish_job(text,text,boolean,integer,bigint) to dispatcher_app;
revoke execute on function dispatcher.claim_publish_job(text,text,boolean,integer) from dispatcher_app;

commit;
