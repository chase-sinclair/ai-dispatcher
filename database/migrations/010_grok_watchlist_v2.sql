begin;

insert into dispatcher.runtime_config (key, value, description)
values
  ('grok_watchlist', '["OpenAI","AnthropicAI","claudeai","GoogleDeepMind","AIatMeta","xai","deepseek_ai","Alibaba_Qwen","MistralAI","ArtificialAnlys","lmarena_ai","EpochAIResearch","sama","OfficialLoganK","simonw","emollick","natolambert","kimmonismus","amir","HuggingFace"]'::jsonb, 'Curated Pass A watchlist v2 for Grok X Search'),
  ('grok_curated_search_enabled', 'false'::jsonb, 'Include curated Pass A by default; optional run_curated input overrides it')
on conflict (key) do update
set value = excluded.value, description = excluded.description;

commit;
