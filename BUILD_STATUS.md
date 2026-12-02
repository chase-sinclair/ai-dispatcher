# Build Status — The AI Dispatcher

**Last Updated:** 2026-12-02  
**Current Phase:** Milestone 4.2 (Editorial Optimization & Integration) Complete — Ready for Milestone 4.3 (Automated Scheduling & Regression Testing)  
**Live X Publishing:** **DISABLED** (`DRY_RUN=true`, `PUBLISHING_ENABLED=false`, `PUBLISH_MODE=dry_run`)  
**Active Production Editorial Routing (ADR-010 Option B):** Anthropic Claude — General AI News: `claude-opus-5-5` | AI Battle Labs: `claude-opus-5-5` | Telegram Revisions: `claude-sonnet-5-5` (`effort: "low"`, configurable via `dispatcher.runtime_config`)  
**Research Architecture (Preserved):** Official Primary Feeds (`01`) + Isolated Grok Social Intelligence (`01b`, manual only, \$10/mo sub-cap) + Gemini `gemini-3.8-flash` non-grounded claim verification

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
| `02 - Draft Pipeline` | `6j8cPRyRH0bdslpQ` | `workflows/02-draft-pipeline.json` | Configurable Anthropic Claude Option B routing (Opus 5.5 drafts, Sonnet 5.5 revisions, `effort: "low"`), strict JSON schema output, `v3.0.1`/`v2.0.1` prompts, programmatic char-limit QA enforcement, SHA-256 hashing, and `unresolved_issues` preview surfacing |
| `03 - Telegram Editorial Assistant` | `o07X772lwyniN6U3` | `workflows/03-telegram-editorial-assistant.json` | `/research`, `/research social` (`7d`), `/research full`, `/digest`, `/battle`, upgraded `/status` (Option B routing + Anthropic/Gemini/Grok MTD spend), Evidence Packet + separated Restricted Social Radar |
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

### Milestone 4.1 — Editorial Model Evaluation (Complete)
- Verified live API connectivity, exact model IDs, current Dec 2026 pricing, and supported inference settings across all 7 target models: `claude-opus-5-5`, `claude-sonnet-5-5`, `gemini-4-argon`, `gemini-4-carbon`, `gemini-4-neon`, `gpt-6.2-sol`, and `gemini-3.8-flash` (baseline).
- Executed isolated offline evaluation (`scripts/m41-editorial-eval.mjs`, zero impact on `dispatcher.drafts`, Telegram, or X): **28/28 drafts passed structured JSON & deterministic QA on attempt 1** at **\$1.4688 actual spend**.
- Consolidated blind judging across ChatGPT, Claude, and Gemini: **Claude Opus 5.5** won overall (**30 pts**; General News 17–6), **Claude Sonnet 5.5** placed 2nd (**20 pts**; Battle Labs 14–13), **GPT-6.2 Sol** placed 3rd (**10 pts**), Gemini models 0–5 pts.

### Milestone 4.2 — Editorial Optimization & Option B Integration (Complete & Live-Verified)
- **Permanent Style Guide & Refined Prompts:** Upgraded [config/editorial-style-guide.md](config/editorial-style-guide.md) (`v2.0`), [prompts/general-writer.md](prompts/general-writer.md) (`v3.0.1`), [prompts/battle-writer.md](prompts/battle-writer.md) (`v3.0.1`), and [prompts/revision.md](prompts/revision.md) (`v2.0.1`) combining Opus's engaging hooks, Sonnet's factual restraint, and Sol's everyday phrasing, plus strict anti-motive/anti-causality, clean source attribution, dynamic window alignment, and cross-model handoff voice preservation.
- **Focused Model & Revision Validation (`docs/evaluations/M4.2_EDITORIAL_VALIDATION.md`):** Fresh research pass (`01` run `#22` + `01b` run `#23`, `\$0.4395`) yielded 17 eligible verified non-X events. Offline Opus vs. Sonnet comparison (`scripts/m42-editorial-validation.mjs`, 4 drafts + 10 revisions at `effort: "low"`, `\$1.0742`): **14/14 first-pass QA PASS**. Owner approved **Option B** (Opus 5.5 for General & Battle Labs drafts; Sonnet 5.5 for Telegram revisions; `effort: "low"`).
- **Integration & Guardrails (ADR-010):**
  - Configured `Anthropic Dispatcher API` (`anthropicApi`) in `ai-dispatcher-n8n` encrypted Credential Store; zero secrets in workflow JSONs or git.
  - Seeded configurable per-task routing keys in `dispatcher.runtime_config` (`database/migrations/006_m42_editorial_routing_config.sql`).
  - Added programmatic explicit character-limit parsing & enforcement (`parseRequestedCharLimit()` in `scripts/lib/qa-validator.mjs` + mirrored in `02 - Draft Pipeline`) with exact current-draft char delta hints and fail-closed QA rejection.
  - Updated & published `02 - Draft Pipeline` (`6j8cPRyRH0bdslpQ`) and `03 - Telegram Editorial Assistant` (`o07X772lwyniN6U3`) and exported sanitized JSONs to `workflows/`.
  - Preserved `01 - Research Engine` and `01b - Grok Social Intelligence` (Gemini 3.8 Flash verifier + Grok hybrid search) completely untouched.
- **Live End-to-End Telegram Validation Results (`\$0.5285` Anthropic spend; `\$2.0422` total M4.2 spend vs. `\$5.00` cap):**
  - `/status` confirmed Option B routing & Anthropic/Gemini/Grok MTD spend display.
  - Programmatic char-limit QA gate live-verified fail-closed on `#13 v2` (caught `1,721 > 1,349` overshoot, blocked approval tokens, sent Telegram QA failure alert).
  - Full lifecycle live-verified on `#15`: `v1` Opus 5.5 (`1,865` chars, `\$0.0945`) → `v2` Sonnet 5.5 cross-model revision (`1,223 < 1,350` PASS, 2 targeted stories removed, Opus voice & 9 remaining stories preserved, `\$0.0466`) → `v3` Sonnet 5.5 multi-turn revision (`1,197` chars, `\$0.0455`, Meta Llama 5 2T strictly refused with `unresolved_issues` + `needs_additional_research` surfaced in Telegram, closing question updated, zero reversion) → stale `v1` approval **BLOCKED** (`0` approvals) → latest `v3` approval **APPROVED** → `04 - Safe Publisher` completed `DRY_RUN_COMPLETE` (`published_posts #5`, `x_post_id = null`, zero live X calls).
  - Delivered two fresh Opus 5.5 drafts to owner's Telegram for personal review: **AI Battle Labs `#14 v1`** (`tg_msg_id: 66`, `1,659` chars, `\$0.1017`) and **General AI News `#16 v1`** (`tg_msg_id: 78`, `1,843` chars, `\$0.0966`), plus `🔎 View sources` evidence packet verified.
  - Unit tests: **19/19 passing** (`npm test`); secret scan clean (`npm run scan:secrets`).

---

## Next Immediate Step (Milestone 4.3 — Do Not Start Until Authorized)
1. Owner reviews delivered Telegram drafts (`#14 v1` AI Battle Labs and `#16 v1` General AI News).
2. When authorized, proceed to **Milestone 4.3** (automated scheduling with DST/sleep-safe catch-up in `series_schedules` + full regression suite; keep live X publishing disabled until M5).
