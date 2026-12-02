-- ============================================================================
-- The AI Dispatcher — Migration 005: Social Intelligence, Orthogonal
-- Classifications, Physical Restricted-Lead Firewall & Provider Budget Controls
-- Target: Supabase Postgres 17 (private schema `dispatcher`)
-- ============================================================================

-- 1. Orthogonal source credibility, discovery provenance, story clustering,
--    evidence rights tier, and verification metadata on dispatcher.news_events

alter table dispatcher.news_events
  add column if not exists source_credibility text not null default 'official_primary' check (
    source_credibility in (
      'official_primary',
      'independent_research',
      'independent_benchmark',
      'credible_secondary_journalism',
      'direct_public_statement',
      'independent_social_observation',
      'repeated_amplified_claim',
      'unverified_rumor'
    )
  ),
  add column if not exists discovery_provider text not null default 'official_feeds' check (
    discovery_provider in ('official_feeds', 'grok_social', 'combined')
  ),
  add column if not exists evidence_rights_tier text not null default 'public_factual_primary' check (
    evidence_rights_tier in (
      'public_factual_primary',
      'public_factual_secondary',
      'licensed_reuse',
      'x_derived_restricted',
      'fixture_only',
      'blocked'
    )
  ),
  add column if not exists story_cluster_key text,
  add column if not exists verification_metadata jsonb not null default '{}'::jsonb;

create index if not exists news_events_cluster_idx
  on dispatcher.news_events (environment, story_cluster_key)
  where story_cluster_key is not null;

create index if not exists news_events_env_provider_occurred_idx
  on dispatcher.news_events (environment, discovery_provider, occurred_at desc);

-- 2. Evidence provenance metadata on dispatcher.evidence

alter table dispatcher.evidence
  add column if not exists source_credibility text not null default 'official_primary' check (
    source_credibility in (
      'official_primary',
      'independent_research',
      'independent_benchmark',
      'credible_secondary_journalism',
      'direct_public_statement',
      'independent_social_observation',
      'repeated_amplified_claim',
      'unverified_rumor'
    )
  ),
  add column if not exists discovery_provider text not null default 'official_feeds' check (
    discovery_provider in ('official_feeds', 'grok_social', 'combined')
  ),
  add column if not exists evidence_title text,
  add column if not exists verification_notes text;

-- 3. Physical Data-Rights Firewall Table: dispatcher.social_leads_restricted
--    Stores ONLY corroborated non-verbatim social lead metadata (24h strict TTL)
--    for private editorial awareness in Telegram. NEVER queried by Gemini or
--    automated drafting; human approval cannot promote these rows into drafts.

create table if not exists dispatcher.social_leads_restricted (
  id bigint generated always as identity primary key,
  lead_key text not null unique,
  environment text not null default 'development' check (environment in ('development', 'production')),
  topic_label text not null,
  companies text[] not null default array['Ecosystem'],
  signal_type text not null,
  source_credibility text not null default 'independent_social_observation' check (
    source_credibility in ('independent_social_observation', 'direct_public_statement')
  ),
  rights_status text not null default 'x_derived_restricted' check (
    rights_status = 'x_derived_restricted'
  ),
  distinct_handle_count integer not null default 2 check (distinct_handle_count >= 1),
  x_ref_urls jsonb not null default '[]'::jsonb,
  caveat text not null,
  occurred_at timestamptz not null,
  discovered_at timestamptz not null default now(),
  retention_until timestamptz not null default (now() + interval '24 hours')
);

create index if not exists social_leads_restricted_env_retention_idx
  on dispatcher.social_leads_restricted (environment, retention_until desc);

alter table dispatcher.social_leads_restricted enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'dispatcher'
      and tablename = 'social_leads_restricted'
      and policyname = 'dispatcher_app_access'
  ) then
    create policy dispatcher_app_access on dispatcher.social_leads_restricted
      for all to dispatcher_app using (true) with check (true);
  end if;
end
$$;

grant select, insert, update, delete on dispatcher.social_leads_restricted to dispatcher_app;

-- 4. Provider budget reservations & single-flight concurrency lock table

create table if not exists dispatcher.budget_reservations (
  id bigint generated always as identity primary key,
  provider text not null,
  workflow_name text not null,
  run_id bigint references dispatcher.workflow_runs(id) on delete set null,
  reserved_usd numeric(12,6) not null check (reserved_usd >= 0),
  actual_cost_usd numeric(12,6) check (actual_cost_usd is null or actual_cost_usd >= 0),
  state text not null default 'ACTIVE' check (
    state in ('ACTIVE', 'RECONCILED', 'RELEASED', 'EXPIRED')
  ),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  reconciled_at timestamptz
);

create index if not exists budget_reservations_provider_active_idx
  on dispatcher.budget_reservations (provider, expires_at)
  where state = 'ACTIVE';

create index if not exists budget_reservations_run_id_idx
  on dispatcher.budget_reservations (run_id)
  where run_id is not null;

alter table dispatcher.budget_reservations enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'dispatcher'
      and tablename = 'budget_reservations'
      and policyname = 'dispatcher_app_access'
  ) then
    create policy dispatcher_app_access on dispatcher.budget_reservations
      for all to dispatcher_app using (true) with check (true);
  end if;
end
$$;

grant select, insert, update on dispatcher.budget_reservations to dispatcher_app;
grant usage, select on all sequences in schema dispatcher to dispatcher_app;

-- 5. Atomic pre-execution budget reservation + single-flight concurrency lock RPC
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

-- 6. Post-execution budget reconciliation RPC
create or replace function dispatcher.reconcile_provider_budget(
  p_reservation_id bigint,
  p_actual_cost_usd numeric,
  p_state text default 'RECONCILED'
)
returns dispatcher.budget_reservations
language plpgsql
security invoker
set search_path = dispatcher, pg_catalog
as $$
declare
  v_row dispatcher.budget_reservations%rowtype;
begin
  if p_state not in ('RECONCILED', 'RELEASED') then
    raise exception 'Invalid reconciliation state: %', p_state using errcode = 'invalid_parameter_value';
  end if;

  update dispatcher.budget_reservations
  set state = p_state,
      actual_cost_usd = greatest(coalesce(p_actual_cost_usd, 0), 0),
      reconciled_at = now()
  where id = p_reservation_id
    and state = 'ACTIVE'
  returning * into v_row;

  return v_row;
end;
$$;

-- 7. Restrict new RPC execution strictly to dispatcher_app
revoke all on function dispatcher.reserve_provider_budget(text, text, bigint, numeric, integer) from public;
revoke all on function dispatcher.reconcile_provider_budget(bigint, numeric, text) from public;
grant execute on function dispatcher.reserve_provider_budget(text, text, bigint, numeric, integer) to dispatcher_app;
grant execute on function dispatcher.reconcile_provider_budget(bigint, numeric, text) to dispatcher_app;

-- 8. Register Grok isolated social & web-discovery sources
insert into dispatcher.sources (
  source_id, name, source_type, url, companies, trust_tier, rights_policy,
  allowed_operations, retention_days, fetch_interval_minutes, enabled
) values
  (
    'grok-x-search',
    'xAI Grok X Search (Isolated Lead Discovery)',
    'x_search',
    'https://api.x.ai/v1/responses',
    array['OpenAI', 'Anthropic', 'Gemini', 'Meta', 'Grok', 'Ecosystem'],
    'social_signal',
    'x_signal_isolated',
    array['discover_leads'],
    1,
    360,
    true
  ),
  (
    'grok-web-discovery',
    'xAI Grok Selective Web Discovery (Non-X Evidence Verification)',
    'web_search',
    'https://api.x.ai/v1/responses',
    array['OpenAI', 'Anthropic', 'Gemini', 'Meta', 'Grok', 'Ecosystem'],
    'reputable_media',
    'public_primary',
    array['discover_leads', 'fetch', 'summarize'],
    90,
    360,
    true
  )
on conflict (source_id) do update
set
  name = excluded.name,
  retention_days = excluded.retention_days,
  enabled = excluded.enabled;

-- 9. Seed configurable Grok & editorial runtime_config keys (zero secrets!)
insert into dispatcher.runtime_config (key, value, description)
values
  ('grok_research_enabled', 'true'::jsonb, 'Independent enable/disable switch for 01b Grok Social Intelligence'),
  ('grok_monthly_budget_usd', '10'::jsonb, 'Provider-specific monthly spend cap for xAI Grok API in USD'),
  ('grok_reserve_per_run_usd', '0.60'::jsonb, 'Conservative per-run reservation accounting for variable x_posts_fetched'),
  ('grok_pass_a_model', '"grok-4.20-0309-non-reasoning"'::jsonb, 'Pass A curated 20-handle watchlist model'),
  ('grok_pass_a_max_turns', '2'::jsonb, 'Pass A agentic max_turns soft bound'),
  ('grok_pass_b_model', '"grok-4.20-0309-reasoning"'::jsonb, 'Pass B exploratory community pulse model'),
  ('grok_pass_b_max_turns', '3'::jsonb, 'Pass B agentic max_turns soft bound'),
  ('grok_web_discovery_enabled', 'true'::jsonb, 'Enable selective non-X web_search discovery for promising leads'),
  ('grok_web_discovery_model', '"grok-4.20-0309-non-reasoning"'::jsonb, 'Model used for selective non-X web_search primary-source discovery'),
  ('grok_web_discovery_max_turns', '4'::jsonb, 'Max turns for batched selective web discovery'),
  ('grok_web_discovery_max_leads', '5'::jsonb, 'Max unverified leads batched per selective web discovery call'),
  ('grok_default_window_hours', '48'::jsonb, 'Default rolling UTC lookback hours for Grok social research'),
  ('grok_restricted_ttl_hours', '24'::jsonb, 'Strict retention TTL in hours for x_derived_restricted leads'),
  ('grok_watchlist', '["OpenAI","OpenAIDevs","AnthropicAI","claudeai","GoogleDeepMind","AIatMeta","xai","sama","demishassabis","OfficialLoganK","karpathy","simonw","emollick","swyx","ArtificialAnlys","lmarena_ai","METR_Evals","EpochAIResearch","HuggingFace","cline"]'::jsonb, 'Approved 20-handle curated watchlist for Pass A'),
  ('grok_model_aliases', '{"OpenAI":["OpenAI","ChatGPT","GPT","Codex","OpenAI API","Sora"],"Anthropic":["Anthropic","Claude","Claude Code","Anthropic API","Opus","Sonnet","Haiku"],"Gemini":["Google DeepMind","Gemini","Google AI Studio","Gemma","Veo","NotebookLM"],"Meta":["Meta AI","Llama","FAIR"],"Grok":["xAI","Grok","xAI API"],"OpenWeightsAndEcosystem":["DeepSeek","Qwen","Mistral","Kimi","GLM","Amazon Nova","Hugging Face","vLLM","Ollama","Cursor","Cline","Windsurf","MCP"]}'::jsonb, 'Version-agnostic model and product aliases'),
  ('grok_pass_b_focus_areas', '["Meaningful model releases, open-weights drops, and concrete capability improvements","Independent benchmarks, head-to-head comparisons, and real-world evals","Model performance regressions, stealth quality changes, or notable reliability bugs","Pricing changes, token consumption spikes, rate limits, and usage-limit shifts","Developer frustrations, workflow migrations, and standout positive reactions","Industry drama, leadership moves, policy/safety controversies, and legal/licensing disputes","Substantive independent open-source projects, tools, and technical demonstrations","Emerging AI research breakthroughs and major story follow-ups"]'::jsonb, 'Pass B exploratory discovery focus areas'),
  ('grok_noise_exclusions', '["Generic self-promotion, SaaS wrapper ads, waitlist marketing, or affiliate threads","Low-value demos or cinematic videos lacking clear technical substance or reproducible details","Ambiguous unsubstantiated hype claims without concrete benchmarks, artifacts, or verifiable details","Repetitive hot-takes, quote-tweet reactions, or commentary echoing one single viral post without adding new facts","Posts published outside the exact rolling UTC window"]'::jsonb, 'Noise exclusion filters for Pass A and Pass B'),
  ('editorial_prompt_profile', '"v2_refined"'::jsonb, 'Active editorial prompt profile: v1_baseline or v2_refined')
on conflict (key) do nothing;
