-- Milestone 4.2 (ADR-010): Configurable Per-Task Editorial Model Routing (Option B)
-- General AI News & AI Battle Labs initial drafts -> Claude Opus 5.5 (effort: low)
-- Telegram interactive revisions -> Claude Sonnet 5.5 (effort: low)
-- Research verifiers (01 / 01b) retain gemini-3.8-flash; live X publishing remains disabled.

insert into dispatcher.runtime_config (key, value, description)
values
  ('editor_provider', '"anthropic"'::jsonb, 'Active editorial LLM provider (ADR-010: Option B Opus/Sonnet routing)'),
  ('editorial_model_general', '"claude-opus-5-5"'::jsonb, 'Editorial model for General AI News initial drafts'),
  ('editorial_model_battle_labs', '"claude-opus-5-5"'::jsonb, 'Editorial model for AI Battle Labs initial drafts'),
  ('editorial_model_revision', '"claude-sonnet-5-5"'::jsonb, 'Editorial model for Telegram interactive revisions'),
  ('editorial_effort', '"low"'::jsonb, 'Anthropic adaptive thinking effort for editorial tasks (low|medium|high)'),
  ('editorial_prompt_profile', '"v3_anthropic"'::jsonb, 'Active editorial prompt profile: v3_anthropic, v2_refined, or v1_baseline')
on conflict (key) do update
  set value = excluded.value,
      description = excluded.description,
      updated_at = now();
