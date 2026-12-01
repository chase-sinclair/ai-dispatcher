-- ============================================================================
-- The AI Dispatcher — Synthetic Fixture Seed (Development Only)
-- Marked is_fixture = true and rights_status = 'fixture_only'.
-- Blocked from non-dry-run publishing by both QA validator and Postgres RPCs.
-- ============================================================================

insert into dispatcher.news_events (
  event_key, environment, is_fixture, company, product, category,
  headline, original_summary, occurred_at, discovered_at,
  verification_status, version, claims, general_score, battle_score,
  score_reasons, rights_status
) values
(
  'fixture:lab-a:coder-v2:release:2026-11-29', 'development', true,
  'Lab A', 'Coder v2', 'model_release',
  'Lab A shipped Coder v2 with repository-level task improvements',
  'Lab A released Coder v2 with higher published scores on multi-file repository tasks; independent third-party evaluations remain early.',
  '2026-11-29T16:00:00Z', '2026-11-29T16:15:00Z',
  'confirmed', 1,
  '[{"id":"fc-1","text":"Lab A announced Coder v2 targeting repository-level coding tasks.","evidence_ids":["fe-1"]},{"id":"fc-2","text":"Lab A published internal evaluation gains, though independent tests are still limited.","evidence_ids":["fe-1"]}]'::jsonb,
  88, 91,
  '{"reader_interest":5,"novelty_surprise":4,"industry_significance":5,"social_momentum":4,"practical_relevance":4}'::jsonb,
  'fixture_only'
),
(
  'fixture:lab-b:usage-limits:controversy:2026-11-29', 'development', true,
  'Lab B', 'Pro Plan', 'policy_sentiment',
  'Lab B tightened peak usage limits, drawing developer pushback',
  'Lab B updated peak-hour rate limits citing capacity management; several power users complained publicly on X, though broader churn is unmeasured.',
  '2026-11-29T18:30:00Z', '2026-11-29T19:00:00Z',
  'confirmed', 1,
  '[{"id":"fc-3","text":"Lab B announced tighter peak usage limits to manage compute capacity.","evidence_ids":["fe-2"]},{"id":"fc-4","text":"Some paying developers pushed back publicly against the tighter limits.","evidence_ids":["fe-3"]}]'::jsonb,
  80, 84,
  '{"reader_interest":4,"novelty_surprise":4,"industry_significance":4,"social_momentum":5,"practical_relevance":4}'::jsonb,
  'fixture_only'
),
(
  'fixture:lab-c:api-price-cut:2026-11-28', 'development', true,
  'Lab C', 'Fast Model API', 'pricing',
  'Lab C cut Fast Model API pricing by 35%',
  'Lab C reduced standard input and output token prices on its Fast Model API by 35% effective immediately.',
  '2026-11-28T17:00:00Z', '2026-11-28T17:20:00Z',
  'confirmed', 1,
  '[{"id":"fc-5","text":"Lab C cut Fast Model API token pricing by 35% according to its updated pricing table.","evidence_ids":["fe-4"]}]'::jsonb,
  76, 79,
  '{"reader_interest":4,"novelty_surprise":3,"industry_significance":4,"social_momentum":3,"practical_relevance":5}'::jsonb,
  'fixture_only'
),
(
  'fixture:open-research:tool-errors:2026-11-29', 'development', true,
  'Open Research Group', 'ToolGuard', 'research',
  'Researchers published a technique cutting agent external-tool errors in half on internal suites',
  'An open research paper introduced schema-constrained verification steps before agent tool calls, reporting lower error rates on synthetic multi-step benchmarks.',
  '2026-11-29T12:00:00Z', '2026-11-29T12:30:00Z',
  'confirmed', 1,
  '[{"id":"fc-6","text":"Researchers published a pre-execution verification method that reduced tool-calling errors in benchmark tests.","evidence_ids":["fe-5"]}]'::jsonb,
  74, 62,
  '{"reader_interest":4,"novelty_surprise":4,"industry_significance":3,"social_momentum":3,"practical_relevance":4}'::jsonb,
  'fixture_only'
),
(
  'fixture:unverified-rumor:model-z:2026-11-29', 'development', true,
  'Lab D', 'Model Z', 'rumor',
  'Anonymous post claims Model Z launches tonight',
  'Unverified anonymous rumor with no primary corroboration. Must be excluded by default.',
  '2026-11-29T22:00:00Z', '2026-11-29T22:05:00Z',
  'unverified', 1,
  '[{"id":"fc-rumor","text":"Anonymous account claimed Model Z launches tonight.","evidence_ids":["fe-rumor"]}]'::jsonb,
  40, 30, '{}'::jsonb, 'fixture_only'
)
on conflict (event_key) do nothing;

insert into dispatcher.evidence (
  evidence_ref, event_id, event_version, authorized_source_ref,
  source_type, published_at, verified_at, supported_claim_ids, rights_class, is_fixture
)
select v.evidence_ref, e.id, 1, v.url, v.stype, v.pub_at::timestamptz, now(), v.claims::jsonb, 'fixture_only', true
from (values
  ('fixture:lab-a:coder-v2:release:2026-11-29', 'fe-1', 'https://example.com/lab-a/coder-v2-release', 'official_blog', '2026-11-29T16:00:00Z', '["fc-1","fc-2"]'),
  ('fixture:lab-b:usage-limits:controversy:2026-11-29', 'fe-2', 'https://example.com/lab-b/capacity-update', 'official_docs', '2026-11-29T18:30:00Z', '["fc-3"]'),
  ('fixture:lab-b:usage-limits:controversy:2026-11-29', 'fe-3', 'fixture:social-signal:lab-b-limits', 'social_signal', '2026-11-29T18:50:00Z', '["fc-4"]'),
  ('fixture:lab-c:api-price-cut:2026-11-28', 'fe-4', 'https://example.com/lab-c/pricing-changelog', 'official_changelog', '2026-11-28T17:00:00Z', '["fc-5"]'),
  ('fixture:open-research:tool-errors:2026-11-29', 'fe-5', 'https://example.com/research/toolguard-paper', 'arxiv', '2026-11-29T12:00:00Z', '["fc-6"]'),
  ('fixture:unverified-rumor:model-z:2026-11-29', 'fe-rumor', 'fixture:unverified:1', 'social_signal', '2026-11-29T22:00:00Z', '["fc-rumor"]')
) as v(event_key, evidence_ref, url, stype, pub_at, claims)
join dispatcher.news_events e on e.event_key = v.event_key
on conflict (event_id, event_version, authorized_source_ref) do nothing;
