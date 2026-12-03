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

## ADR-010: Evaluation-Driven Option B Editorial Routing (Anthropic Claude Opus 5.5 + Sonnet 5.5) with Configurable Per-Task Dispatch
- **Context:** While M3B Grok social intelligence dramatically improved story discovery, Gemini 3.8 Flash editorial outputs read like a structured AI newsletter rather than a personality-driven X account. We conducted a two-stage empirical evaluation:
  - **M4.1 Blind 7-Model Evaluation** across 4 frozen verified non-X datasets (28 drafts, 100% first-pass QA pass, independently judged across ChatGPT, Claude, and Gemini): **Claude Opus 5.5** placed 1st overall (**30 pts**; dominated General AI News 17–6), **Claude Sonnet 5.5** placed 2nd (**20 pts**; edged Battle Labs 14–13), **GPT-6.2 Sol** placed 3rd (**10 pts**; natural everyday voice, eliminated to avoid third editorial provider complexity), while Gemini 4 Neon (5), Carbon (4), Argon (3), and Gemini 3.8 Flash (0) lagged substantially on X voice.
  - **M4.2 Focused Opus vs. Sonnet Validation** on fresh verified research (`17` eligible non-X events) using upgraded style guide (`v2.0`) and prompts (`v3.0.0`/`v2.0.0`) across 4 initial drafts + a 5-case interactive revision suite (`R1` tone, `R2` targeted removal, `R3` strict `< 1,050` char trim, `R4` unsupported factual refusal, `R5` multi-turn continuity) at `effort: "low"`: **14/14 first-pass QA PASS**. Opus 5.5 produced the strongest narrative hooks, cross-story weaving, and reader-focused X voice (`~16.0s`, `~\$0.10/draft`), while Sonnet 5.5 delivered **1.85× faster** interactive revisions (`8.8s` vs. `16.3s`), **56% lower revision cost** (`\$0.047` vs. `\$0.107`), 100% surgical preservation & unsupported-fact refusal, and stricter length adherence (`907` vs. `1,179` on `< 1,050` cap).
- **Decision:** Adopt **Option B — Specialized Single-Provider Dual-Model Editorial Routing** via Anthropic Messages API (`POST /v1/messages`, `thinking: { type: "adaptive" }`, `output_config: { effort: "low", format: { type: "json_schema" } }`), using n8n's encrypted `anthropicApi` credential store (`Anthropic Dispatcher API`):
  1. **Task Routing (Configurable via `dispatcher.runtime_config`, migration `006_m42_editorial_routing_config.sql`):**
     - `editorial_model_general = "claude-opus-5-5"` (General AI News initial drafts)
     - `editorial_model_battle_labs = "claude-opus-5-5"` (AI Battle Labs initial drafts)
     - `editorial_model_revision = "claude-sonnet-5-5"` (Telegram interactive revisions)
     - `editorial_effort = "low"` (adaptive thinking; no quality trigger required `medium`)
     - `editorial_prompt_profile = "v3_anthropic"` (`general-writer:3.0.1`, `battle-writer:3.0.1`, `revision:2.0.1`)
  2. **Preserve Research Architecture Untouched:** Retain `gemini-3.8-flash` (non-grounded) for `01` / `01b` claim verification and `grok-4.20-0309` for isolated `01b` social discovery — keeping research cost minimal and failure-isolated from editorial generation.
  3. **Programmatic Character-Limit Enforcement & Cross-Model Handoff Safeguards:**
     - Parse explicit character-limit requests from revision feedback (`parseRequestedCharLimit()` in `scripts/lib/qa-validator.mjs` and mirrored in `02 - Draft Pipeline`), inject exact `current_weighted_chars` + minimum reduction delta into the revision prompt, and **fail closed** in `Validate Draft QA` if the revised draft exceeds the requested cap (live-verified: caught overshoot on Draft `#13 v2` at `1,721 > 1,349` and passed on Draft `#15 v2` at `1,223 < 1,350`).
     - Tighten anti-motive, anti-causality, and clean source-attribution guardrails across prompts and style guide so competitive commentary never implies unsupported motives or places editorial adjectives inside journalist attributions.
     - Surface `unresolved_issues` and `needs_additional_research` directly in Telegram preview headers when unsupported factual edits are refused, and preserve previously included events across multi-turn revision windows in `Load Context & Events`.
  4. **Exact Usage Accounting:** Log verified Anthropic billing (`\$4/\$20` per 1M tokens for Opus 5.5; `\$2/\$10` for Sonnet 5.5) with `provider = 'anthropic'`, `is_estimated = false`, `rate_version = '2026-12-anthropic'` into `dispatcher.usage_ledger`, surfaced alongside Gemini and Grok MTD spend in `/status`.
- **Trade-offs & Consequences:**
  - *Quality vs. Latency/Cost:* Maximizes publication-facing voice quality on initial drafts (Opus 5.5) while cutting Telegram chat wait time nearly in half and halving revision spend (Sonnet 5.5) within a single Anthropic credential/billing surface (~`\$2.60–\$3.10/month` steady-state editorial spend across ~15 General + ~4 Battle Labs drafts + ~15–25 revisions).
  - *Zero-Deploy Flexibility:* Switching any task between Opus, Sonnet, or a future Claude release — or bumping `editorial_effort` to `medium` — requires only a 1-row `dispatcher.runtime_config` update with zero workflow edits.
  - *Cross-Model Voice Risk Mitigated:* Explicitly tested and verified live (`#15 v1 Opus → v2 Sonnet → v3 Sonnet`): Sonnet preserved Opus's casual voice, untouched stories, and grounding 100% across multi-turn revisions.

## ADR-011: Unattended America/New_York DST-Safe Scheduling, Overlap Research Reuse, Bounded Corrective Retry & Fail-Closed Failed-Revision Recovery
- **Context:** With Option B editorial quality validated in M4.2, M4.3 shifts the system to unattended operation and launch readiness while fixing the M4.2 UX gap where QA-failed revisions left a draft in `DRAFT` with no recovery buttons. Fragile day-of-month cron expressions (`*/2`) break at month boundaries and DST transitions; overlapping Monday runs (General 08:30 ET + Battle Labs 09:00 ET) would waste ~\$0.40/week on duplicate Grok searches without overlap reuse; and unattended drafts require pre-call Anthropic budget governance (including retries) plus automated recovery after local downtime or interrupted runs.
- **Decision:**
  1. **Dedicated DST-Safe Orchestrator (`06 - Editorial Scheduler`, `workflows/06-editorial-scheduler.json`):**
     - Runs on a 15-minute `America/New_York` schedule tick reading `dispatcher.series_schedules` and `dispatcher.runtime_config` (plus a typed `executeWorkflowTrigger` for deterministic testing).
     - Enforces exact calendar cadences (`general`: every 2 local calendar days at `08:30 ET` with 47h/49h DST handling + 12h late discovery; `battle_labs`: Mondays at `09:00 ET` covering `[prev Mon 00:00 ET, current Mon 00:00 ET)`), single-slot downtime catch-up with `uncovered_gap` warnings, and 6-hour background cheap official feed refreshes when idle.
     - Prevents duplicate scheduled executions via atomic Postgres leases (`dispatcher.claim_series_schedule_lease` / `complete_series_schedule_run` in `database/migrations/007_m43_scheduling_and_recovery.sql`) with differentiated failure backoff (`5m` concurrent, `60m` provider failure, `360m` monthly budget cap) and DB-enforced unique active window constraint (`drafts_active_window_uidx`).
     - **Research Overlap Reuse:** Reuses fresh `01` and `01b` runs within `research_reuse_ttl_minutes` (default `90m`). When General runs on a Monday within 2h of Battle Labs, it automatically upgrades that single pre-draft `01b` run to `168h` so Battle Labs 30 minutes later achieves 100% research reuse with zero duplicate Grok spend.
  2. **Pre-Call Anthropic Budget Governance & Bounded 1-Attempt QA Corrective Retry (`02 - Draft Pipeline`):**
     - Reserves Anthropic budget atomically via `reserve_provider_budget('anthropic', ...)` before calling Claude (materialized & reconciled on all paths: success, skip, provider error) and checks budget headroom **before** firing a corrective retry so retries can never breach `monthly_budget_usd`.
     - Skips duplicate scheduled windows and quiet/insufficient-news cycles (`editorial_min_events_general = 2`, `editorial_min_events_battle_labs = 1`) before any LLM call (`\$0.0000` spend) with actionable Telegram notices.
     - On retry-eligible deterministic QA failure, executes at most **1 bounded corrective retry** feeding exact Attempt 1 QA errors and weighted character delta back to Claude, logging BOTH attempts to `usage_ledger` and reconciling combined cost.
  3. **Fail-Closed Failed-Revision Recovery (`02`, `03`, Migration `007`):**
     - If QA still fails after the bounded retry (or retry is skipped due to budget/non-retryable gate), persists the immutable failed version (`status = 'DRAFT'`), invalidates all stale tokens, issues **ZERO** `approve` token, and sends Telegram inline recovery controls: `✏️ Retry feedback` (revising from the latest `qa_passed = true` version, never broken text), `♻️ Restore vN` (`u:<nonce>`), and `❌ Reject draft`.
     - `dispatcher.restore_last_valid_draft_version` (`SECURITY INVOKER`) atomically copies the latest QA-passed version into a **brand-new immutable version**, preserves failed/prior versions untouched, invalidates stale tokens, and issues fresh approval tokens requiring fresh human approval.
  4. **Telegram Operational Controls & Maintenance Recovery (`03`, `05`):**
     - Added `/pause [general|battle|grok]`, `/resume [general|battle|grok]`, and `/spend` plus schedule-aware `/status` & `/pending` directly in Telegram (no separate dashboard needed).
     - Upgraded `05 - Errors and Maintenance` hourly maintenance to call `dispatcher.recover_stale_runtime_state(30)` (recovering stuck `RUNNING` runs, expired dry-run publish leases → `FAILED`, expired live publish leases → `PUBLISH_UNKNOWN` never blind-retried, and expired schedule leases) plus daily-throttled `budget_warn_usd` Telegram alerts.
- **Consequences:** Enables safe unattended local scheduling with deterministic DST/sleep catch-up, zero duplicate publications, measurable overlap savings, self-healing QA retries, and 1-tap fail-closed Telegram recovery — completing launch readiness for M5 Safe X Publishing while keeping live X publishing disabled.
## ADR-012 — Separate lead discovery, evidence verification and evidence rights

Grok remains a discovery provider. Unapproved social metadata stays in the restricted radar and expires within 24 hours. Bounded reviewed official retrieval and Flash produce permitted editorial evidence. Candidate URL presence alone does not establish credibility, date, claim support or permission. General web retrieval remains deferred until a reviewed fetch and rights policy can maintain those guarantees. A candidate can be promoted only through independent source verification.

## ADR-013 — Reserve locally, account by provider attempt, authorize a single write

Serialize aggregate budget admissions and record available xAI usage before parsing. Reconcile unresolved billing separately from budget estimates. Pre-launch automated posting requires a single intended job, a fresh immutable payload, current approved evidence, a one-shot authorization and exact X readback. The constrained n8n database role cannot alter publishing controls. A missing or mismatched readback requires reconciliation and never initiates a second write.

See [M5.1 handoff](M5.1_HANDOFF.md) for the operating constraints, validation and quantitative assumptions.
