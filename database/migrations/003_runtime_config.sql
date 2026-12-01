-- ============================================================================
-- The AI Dispatcher — Migration 003: Non-Secret Runtime Config & Kill Switches
-- Keeps n8n workflows free of hardcoded chat IDs, model IDs, or $env access.
-- NEVER store API keys, bot tokens, or passwords in this table!
-- ============================================================================

create table if not exists dispatcher.runtime_config (
  key text primary key,
  value jsonb not null,
  description text,
  updated_at timestamptz not null default now()
);

create trigger runtime_config_set_updated_at
  before update on dispatcher.runtime_config
  for each row execute function dispatcher.set_updated_at();

alter table dispatcher.runtime_config enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'dispatcher'
      and tablename = 'runtime_config'
      and policyname = 'dispatcher_app_access'
  ) then
    create policy dispatcher_app_access
      on dispatcher.runtime_config
      for all
      to dispatcher_app
      using (true)
      with check (true);
  end if;
end
$$;

grant select, insert, update on dispatcher.runtime_config to dispatcher_app;

-- Default safe operational configuration (LIVE PUBLISHING DISABLED)
insert into dispatcher.runtime_config (key, value, description)
values
  ('environment', '"development"'::jsonb, 'Active runtime partition (development or production)'),
  ('editor_provider', '"gemini"'::jsonb, 'Active editorial LLM provider (ADR-007)'),
  ('gemini_model', '"gemini-3.8-flash"'::jsonb, 'Verified live Gemini model ID for M2 vertical slice'),
  ('x_account_handle', '"@TheAIDispatcher"'::jsonb, 'Destination X brand account handle'),
  ('dry_run', 'true'::jsonb, 'Hard dry-run safety switch; must be false for any live X call'),
  ('publishing_enabled', 'false'::jsonb, 'Hard publish kill switch independent of LLMs'),
  ('publish_mode', '"dry_run"'::jsonb, 'Active publish mode: dry_run, single_long, thread, or manual'),
  ('allow_links_in_body', 'false'::jsonb, 'Omit URLs from main X post body by default (ADR-005)'),
  ('approval_ttl_hours', '24'::jsonb, 'Approval & review TTL in hours'),
  ('monthly_budget_usd', '30'::jsonb, 'Hard monthly spend cap in USD'),
  ('budget_warn_usd', '15'::jsonb, 'Warning spend threshold in USD'),
  ('telegram_allowed_user_id', 'null'::jsonb, 'Owner numeric Telegram user ID (fail-closed while null)'),
  ('telegram_chat_id', 'null'::jsonb, 'Owner private Telegram chat ID (fail-closed while null)')
on conflict (key) do nothing;
