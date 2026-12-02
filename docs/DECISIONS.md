# Architecture Decision Records (ADRs)

## ADR-001: 13-Table Private `dispatcher` Schema + Transactional Postgres RPCs
- **Context:** `PROJECT_HANDOFF.md` proposed 17 tables and cautioned that approval/job atomicity must rely on DB constraints and transactions rather than n8n `IF` nodes alone.
- **Decision:** Consolidate into **13 normalized tables** in a private, non-PostgREST-exposed `dispatcher` schema (`sources`, `news_events`, `evidence`, `drafts`, `draft_versions`, `approvals`, `publish_jobs`, `published_posts`, `telegram_updates`, `telegram_action_tokens`, `series_schedules`, `workflow_runs`, `usage_ledger`), deferring `event_versions`, `draft_events`, `editorial_feedback`, `style_guides`, and `post_metrics` until V1.1+. Enforce critical state transitions via 6 `SECURITY INVOKER` Postgres RPCs (`create_draft_version`, `approve_draft_version`, `reject_draft_version`, `claim_publish_job`, `complete_publish_job`, `expire_stale_records`) and immutability triggers on `draft_versions`, `approvals`, and `published_posts`.
- **Consequences:** All race conditions (stale v1 approval after v2, duplicate Telegram callbacks, concurrent publish workers, fixture leakage) are enforced atomically in Postgres rather than fragile multi-node n8n graphs.

## ADR-002: 5 MVP Workflows with Parameterized Draft Pipeline
- **Context:** General digest and Battle Labs share ~85% of drafting, QA, persistence, and Telegram review plumbing.
- **Decision:** Consolidate the 7 proposed workflows into **5 MVP workflows**:
  1. `01-research-engine.json`
  2. `02-draft-pipeline.json` (due-time scheduler + parameterized `general` / `battle_labs` generation)
  3. `03-telegram-editorial-assistant.json`
  4. `04-publisher.json`
  5. `05-errors-maintenance.json`
  Defer `07-engagement-analytics.json` until post-M6 stability.
- **Consequences:** Eliminates duplicated QA/persistence logic while preserving separate series windows, rubrics, prompts, and watermarks.

## ADR-003: Telegram Local Long-Poll Bridge -> Loopback Webhook (Zero Tunnels); HTTPS Webhook in Production
- **Context:** n8n's `Telegram Trigger` requires a public HTTPS webhook endpoint, introducing tunnel fragility across laptop sleep and widening local attack surface. Scheduled n8n polling every 5s also generates 17,000+ idle executions/day and cannot inject `TELEGRAM_BOT_TOKEN` safely into URL paths without weakening credential hygiene.
- **Decision:** Keep `03 - Telegram Editorial Assistant` wired to a standard `Webhook` trigger (`/webhook/telegram-inbound`) from Day 1. In local development, run `npm run dev:telegram-poll` (`scripts/telegram-poller.mjs`), which reads `TELEGRAM_BOT_TOKEN` from gitignored `.env`, long-polls Telegram `getUpdates` (`timeout=25s`), and forwards updates to loopback `http://127.0.0.1:5679/webhook/telegram-inbound`. In production (M7), stop the local poller, enable `headerAuth` (`X-Telegram-Bot-Api-Secret-Token`) on the webhook, and register Telegram's HTTPS webhook with zero downstream workflow changes.
- **Consequences:** Sub-second phone button response time, zero public tunnels, zero idle n8n executions, and 100% identical dev/prod workflow topology.

## ADR-008: Non-Secret `dispatcher.runtime_config` Table for Kill Switches & Operational Config
- **Context:** `N8N_BLOCK_ENV_ACCESS_IN_NODE=true` is enforced in n8n v3.4.1, and exported workflow JSONs must remain portable without hardcoded personal chat IDs or model strings.
- **Decision:** Store non-secret operational flags (`environment`, `gemini_model`, `dry_run`, `publishing_enabled`, `publish_mode`, `allow_links_in_body`, `telegram_allowed_user_id`, `telegram_chat_id`, budget caps) in `dispatcher.runtime_config` (migration `003_runtime_config.sql`). Never store API keys, tokens, or passwords in this table.
- **Consequences:** Kill switches can be toggled atomically without restarting containers or editing workflows; workflows fail closed while owner Telegram IDs are `null`.

## ADR-004: Research Provider Compliance Firewall
- **Context:** Gemini API Additional Terms prohibit caching, storing, syndicating, or reusing Grounding with Google Search outputs outside direct display with Search Suggestions to the submitting end user. X/xAI terms restrict retention and cross-provider redistribution of raw X post bodies.
- **Decision:**
  - Keep `GEMINI_SEARCH_AUTOMATION_ENABLED=false`. Use Gemini **without** search grounding for writing, verification, and QA over independently authorized evidence.
  - Anchor automated ingestion on permitted primary sources (official blogs/RSS/changelogs, GitHub Releases, arXiv).
  - Isolate Grok `x_search` behind a data firewall: never persist raw X post bodies or pass raw X text to Gemini/Claude/OpenAI; use `x_search` only for lead discovery pointing to primary URLs or short-TTL isolated social signal metadata (`rights_class = 'x_derived_restricted'`).
- **Consequences:** Eliminates terms-of-service violation risk while keeping research reliable and auditable.

## ADR-005: X Publishing Format, Non-Premium Status & Link-Free Main Body
- **Context:** X API v2 runs on pay-per-use credits (~\$0.015/post standard vs. ~\$0.20/post with a URL). `@TheAIDispatcher` is currently non-Premium (280-char standard limit) with OAuth 2.0 configured and \$5 funded.
- **Decision:** Omit URLs from the main X post body by default (confirmed by owner). Keep `DRY_RUN=true`, `PUBLISHING_ENABLED=false`, and `PUBLISH_MODE=dry_run` through M1–M4. In M5, explicitly verify entitlement and decide between enabling X Premium for single long-form posts vs. owner-approved numbered threads vs. copy-ready manual fallback. Never auto-downgrade an approved single post into a thread.
- **Consequences:** Keeps X API write costs under \$1/month at ~20 posts/month and ensures zero accidental live posts or unapproved formatting changes.

## ADR-006: Isolated Local n8n Container Pinned to Stable `3.4.1`
- **Context:** Existing `signalpulse-n8n` runs on port `5678` (`n8nio/n8n:latest`) and must remain untouched. OCI digest inspection on 2026-12-01 confirmed `docker.n8n.io/n8nio/n8n:stable` points to `3.4.1`.
- **Decision:** Run `ai-dispatcher-n8n` under dedicated Compose project `ai-dispatcher`, bound strictly to `127.0.0.1:5679`, dedicated volume `ai-dispatcher-n8n-data`, pinned tag `docker.n8n.io/n8nio/n8n:3.4.1`, `N8N_BLOCK_ENV_ACCESS_IN_NODE=true`, `N8N_BINARY_DATA_MODE=filesystem`, and `EXECUTIONS_DATA_SAVE_ON_SUCCESS=none`.
- **Consequences:** Full isolation from SignalPulse, reproducible version pinning, and zero execution payload leakage.

## ADR-007: Gemini First for Vertical Slice; Multi-Model Bake-Off in M4
- **Context:** Owner requested prioritizing a fast, inexpensive working vertical slice before comparing writers.
- **Decision:** Use Gemini (model ID verified live via `npm run check:gemini`) as the initial M2 editorial writer/reviser. Defer the 3-way anonymized evaluation (Gemini vs. Claude vs. OpenAI) to M4.
- **Consequences:** Faster path to end-to-end phone approval loop with minimal setup overhead.

## ADR-009: Isolated Grok Social Intelligence Provider, Physical Restricted-Lead Firewall & Provider Budget Reservations
- **Context:** Official RSS/GitHub feeds miss high-signal AI developments (pretraining delays, billing/usage-limit bugs, independent Artificial Analysis benchmarks, open-source reports, and labs without native RSS). However, raw X content carries strict data-rights/retention constraints, `x_search` `max_turns` does not guarantee a hard post-fetch cap, and X-originated claims require independent substantiation rather than HTTP-200 or keyword overlap checks.
- **Decision:**
  1. Run Grok as an isolated provider workflow (`01b - Grok Social Intelligence`) using the validated two-pass hybrid strategy: Pass A curated 20-handle watchlist (`grok-4.20-0309-non-reasoning`, `max_turns: 2`, `store: false`) + Pass B exploratory community pulse (`grok-4.20-0309-reasoning`, `max_turns: 3`, `store: false`) + selective batched `web_search` (`grok-4.20-0309-non-reasoning`, `max_turns: 4`, `excluded_domains: ["x.com", "twitter.com"]`, `store: false`) using clean entity queries with zero X text.
  2. Independently fetch candidate non-X pages via SSRF-safe HTTP and pass ONLY fetched non-X page text to Gemini (`builtInTools: {}`) for claim substantiation, generic landing-page rejection, underlying development date validation, cross-provider deduplication, story clustering (`story_cluster_key`), and orthogonal classification (`verification_status`, `source_credibility`, `evidence_rights_tier`, editorial scores).
  3. Enforce a physical data-rights firewall via a separate table `dispatcher.social_leads_restricted` (strict 24h TTL, hourly purge in `05`, no verbatim X bodies). `02 - Draft Pipeline` reads ONLY `dispatcher.news_events` (`confirmed` / `credible_report` with permitted non-X evidence); restricted leads can appear only in the clearly separated private Telegram `View sources` radar footer and can never be promoted by human approval.
  4. Enforce provider-specific spending governance via `dispatcher.budget_reservations` + `reserve_provider_budget` / `reconcile_provider_budget` RPCs (advisory-locked single-flight concurrency, \$10/mo Grok sub-cap inside \$30/mo total cap, \$0.60 conservative reservation per run, itemized exact `cost_in_usd_ticks` logging).
  5. Disable n8n manual execution persistence globally (`EXECUTIONS_DATA_SAVE_MANUAL_EXECUTIONS=false`) and per workflow (`saveManualExecutions: false`, `saveExecutionProgress: false`), and add `NODE_OPTIONS=--dns-result-order=ipv4first` to resolve Docker IPv6 `ENETUNREACH` on `aws-ml-blog`.
- **Consequences:** Surfaces high-interest stories missed by official RSS while keeping official ingestion failure-isolated, preserving strict xAI/X/Gemini compliance, preventing concurrent burst overspend, and keeping total monthly projected spend well inside \$15–\$30/month.
