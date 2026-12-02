# Build Status — The AI Dispatcher

**Last Updated:** 2026-12-02  
**Current Phase:** Milestone 4.1 (Editorial Model Evaluation) Complete — Pending Independent Blind Judging Before M4.2 Prompt Optimization & Final Model Selection  
**Live X Publishing:** **DISABLED** (`DRY_RUN=true`, `PUBLISHING_ENABLED=false`, `PUBLISH_MODE=dry_run`)  
**Active Production Editorial Model:** **UNCHANGED** (`gemini-3.8-flash` retained pending blind evaluation review)  
**Grok Social Intelligence (`01b`):** **ENABLED (Manual Only, Isolated Provider, \$10/mo Sub-Cap)**

---

## Completed Milestones

### Milestone 0 & Milestone 1 — Preflight, Local Stack & DB Foundation (Complete)
- Isolated `ai-dispatcher-n8n` (`docker.n8n.io/n8nio/n8n:3.4.1`) running healthy on `127.0.0.1:5679` (`signalpulse-n8n` on `5678` untouched).
- Supabase project `ai-dispatcher` (`okuxqewwbkgdavswfwea`, Postgres 17.12, `us-west-2`): private `dispatcher` schema with RLS enabled, 0 Security Advisor warnings, and `SECURITY INVOKER` transactional RPCs.

### Milestone 2 & Milestone 3 — Dry-Run Vertical Slice & Official Primary-Feed Research Engine (Complete)
- 15 live-verified official primary RSS/Atom/GitHub feeds (`config/sources.json`), ETag/Last-Modified conditional caching, SSRF & URL canonicalization, `source_items` dedup, and Gemini claim verification.
- End-to-end Telegram approval loop verified (`@TheAIDispatcherBot` via zero-tunnel `scripts/telegram-poller.mjs`).

### Milestone 3B.1 & 3B.2 — Grok Connectivity, Exploration & Hybrid Research Intelligence (Complete)
- Verified xAI API models, `x_search` limits (20-handle cap, Snowflake UTC decoding), and controlled `reasoning` vs. `non-reasoning` comparison.
- Validated hybrid configuration: Pass A curated 20-handle watchlist (`grok-4.20-0309-non-reasoning`, `max_turns: 2`) + Pass B exploratory community pulse (`grok-4.20-0309-reasoning`, `max_turns: 3`) + selective batched non-X `web_search` (`grok-4.20-0309-non-reasoning`, `max_turns: 4`).

### Combined Milestone 3B.3 & 3B.4 — Social Intelligence Integration & Editorial Validation (Complete & Live-Verified)
- **Database Migration `005_social_intelligence_and_budget.sql` (0 Security Advisor warnings):**
  - Added orthogonal classification & provenance columns on `dispatcher.news_events` and `dispatcher.evidence`: `source_credibility` (8-tier enum), `discovery_provider` (`official_feeds`, `grok_social`, `combined`), `evidence_rights_tier`, `story_cluster_key`, `verification_metadata`.
  - Created physical data-rights firewall table `dispatcher.social_leads_restricted` (strict 24h TTL, hourly purge in `05`, never queried by `02 - Draft Pipeline` or Gemini).
  - Created `dispatcher.budget_reservations` + atomic `SECURITY INVOKER` RPCs (`reserve_provider_budget`, `reconcile_provider_budget`) enforcing single-flight concurrency and \$10/mo Grok sub-cap inside \$30/mo total cap with conservative \$0.60/run holds.
  - Seeded all configurable `grok_*` and `editorial_prompt_profile` keys into `dispatcher.runtime_config` (zero secrets).
- **Retention & Infrastructure Hardening (`docker-compose.yml`):**
  - Added `EXECUTIONS_DATA_SAVE_MANUAL_EXECUTIONS: 'false'` + per-workflow `saveManualExecutions: false` / `saveExecutionProgress: false` across all 6 workflows; purged stale 3B.1 manual execution `#54` and temporary 3B.2 scratch files; verified zero retained Grok executions.
  - Added `NODE_OPTIONS: '--dns-result-order=ipv4first'`, resolving the `aws-ml-blog` IPv6 `ENETUNREACH` error (`15/15` feeds now healthy, `0` failed).
- **All 6 Live-Published & Sanitized n8n Workflows (`workflows/`):**

| Workflow | Live n8n ID | Sanitized Export | Role |
|---|---|---|---|
| `01 - Research Engine` | `JaTcfgibr1DbEqUj` | `workflows/01-research-engine.json` | 15 official primary feeds (15/15 healthy after IPv4 fix), 304 caching, Gemini claim verifier |
| `01b - Grok Social Intelligence` | `IHYo3JGz8RuC5oOt` | `workflows/01b-grok-social-intelligence.json` | Isolated hybrid Pass A + Pass B `x_search`, selective non-X `web_search`, SSRF-safe HTTP fetch, Gemini non-X claim/date/landing-page verifier, ADR-004 firewall, atomic budget reservation & reconciliation |
| `02 - Draft Pipeline` | `6j8cPRyRH0bdslpQ` | `workflows/02-draft-pipeline.json` | Supports `official_only` vs. `combined` source filters and `v1_baseline` vs. `v2_refined` prompts; strict rights/fixture/QA firewall; cross-series overlap allowed |
| `03 - Telegram Editorial Assistant` | `o07X772lwyniN6U3` | `workflows/03-telegram-editorial-assistant.json` | `/research`, `/research social` (`7d`), `/research full`, `/digest`, `/battle`, enhanced `/status`, upgraded Evidence Packet + separated Restricted Social Radar |
| `04 - Safe Publisher` | `n9vSyGMDbR2iXbUX` | `workflows/04-publisher.json` | `SKIP LOCKED` atomic claim, `DRY_RUN_COMPLETE` ledger + receipt, fail-closed live X gate |
| `05 - Errors and Maintenance` | `FzKLSLtWgubsRPU3` | `workflows/05-errors-maintenance.json` | Secret-redacted error logging/alerts + hourly purge of expired drafts, budget reservations, evidence, and 24h restricted leads |

- **Live Verification & Editorial Validation Results (2026-12-02):**
  - `01` Official Research Run `#15`: `SUCCESS` (`15/15` feeds, `0` failed, `aws-ml-blog` fixed, `\$0.0035`).
  - `01b` Kill Switch Run `#16`: `SKIPPED` cleanly with `\$0.0000` spend.
  - `01b` 48h Run `#17`: `SUCCESS` (`73.5s`, `\$0.3396` exact xAI + `\$0.0175` Gemini) → 3 net-new verified stories + CellGemma deduplicated as `combined` + 5 unsubstantiated/landing pages rejected + 7 single-source items quarantined.
  - `01b` 7d Catch-Up Run `#18` (via Telegram `/research social 7d`): `SUCCESS` (`82.4s`, `\$0.4399` exact xAI + `\$0.0165` Gemini, reservation `#3` reconciled atomically) → 2 additional net-new verified stories (OpenAI GPT-6.2 Astra/Sol 40%/25% billing bug, ByteDance Seed TTS 3.0 #1 AA Voice Arena) + Amazon Ergo deduplicated with Wired + AA benchmark.
  - Controlled comparison (`v1_baseline` Drafts `#7`–`#10`) & Refined editorial drafts (`v2_refined` Drafts `#11`–`#12`) delivered to Telegram (`100%` QA pass, `\$0.0687` combined Gemini cost).
  - Evidence Packets (`#11`, `#12`), reply-to revision (`#7 v1 → v2`), atomic stale `v1` approval block, `DRY_RUN_COMPLETE` publish (zero X API calls), and 24h restricted-lead expiry purge all live-verified.
  - Unit tests: **17/17 passing** (`npm test`); secret scan clean (`npm run scan:secrets`).

### Milestone 4.1 — Editorial Model Evaluation (Complete — Awaiting Blind Judging)
- Verified live API connectivity, exact model IDs, current Dec 2026 pricing, and supported inference settings across all 7 target models: `claude-opus-5-5`, `claude-sonnet-5-5`, `gemini-4-argon`, `gemini-4-carbon`, `gemini-4-neon`, `gpt-6.2-sol`, and `gemini-3.8-flash` (baseline).
- Froze improved common editorial prompts (`v3.0.0-m4.1-frozen` in `tests/evaluations/m4.1/prompts/`) using purely synthetic style contrast examples and four verified non-X research datasets (`G1`, `G2`, `B1`, `B2` in `tests/evaluations/m4.1/frozen-datasets.json`; zero restricted X data, zero extra paid research).
- Executed isolated offline evaluation (`scripts/m41-editorial-eval.mjs`, zero impact on `dispatcher.drafts`, Telegram, or X): **28/28 drafts passed structured JSON & deterministic QA on attempt 1** (0 retries, 0 API errors) at **\$1.4688 actual spend** (budget cap: \$5.00).
- Generated standalone deliverables:
  - [docs/evaluations/M4.1_EDITORIAL_BLIND_EVALUATION.md](docs/evaluations/M4.1_EDITORIAL_BLIND_EVALUATION.md) (100% blind, verified zero model/cost/latency leaks; all 28 unedited drafts + evidence packets + scoring rubric/template for human, ChatGPT, and Claude judging).
  - [docs/evaluations/M4.1_MODEL_RESULTS.md](docs/evaluations/M4.1_MODEL_RESULTS.md) (anonymous mapping, token/cost/latency/QA tables, monthly projections, factual grounding audit, preliminary observations).

---

## Next Immediate Step (Pending Independent Blind Judging)
1. Owner shares [docs/evaluations/M4.1_EDITORIAL_BLIND_EVALUATION.md](docs/evaluations/M4.1_EDITORIAL_BLIND_EVALUATION.md) with ChatGPT, Claude, and performs human blind judging, then unmasks against [docs/evaluations/M4.1_MODEL_RESULTS.md](docs/evaluations/M4.1_MODEL_RESULTS.md).
2. Proceed to **Milestone 4.2** (model-specific prompt optimization and final editorial model selection), followed by **Milestone 4.3** (automated scheduling and full 22-case regression suite).
