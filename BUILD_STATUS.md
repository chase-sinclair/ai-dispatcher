# Build Status — The AI Dispatcher

**Last Updated:** 2026-12-03  
**Current Phase:** M5.1 pre-launch hardening checkpoint. The first automated publication remains on owner hold. See the [M5.1 handoff](docs/M5.1_HANDOFF.md) for validation, costs and release gates.
**Agent Handoff Reference:** See [docs/DEVELOPMENT_HANDOFF.md](docs/DEVELOPMENT_HANDOFF.md) for the complete technical handoff, live runtime verification, research engine deep-dive, and operational runbook.  
**Live X Publishing:** **DISABLED** (`DRY_RUN=true`, `PUBLISHING_ENABLED=false`, `PUBLISH_MODE=dry_run`; Draft `#24` held — do **not** publish; run fresh research pass when ready)  
**X Account & Entitlements:** `@TheAIDispatcher` (ID `2122420274880466944`) upgraded to **X Plus (\$8/month)**; **X Premium (\$30/month)** deferred until the account demonstrates sufficient promise. Live `/2/users/me` verified (`subscription_type: "Premium"`, `verified_type: "blue"`, `25,000`-char single long-form API posts unlocked); **\$10** prepaid X API credits (\$5 funded + \$5 bonus).  
**Unattended Scheduling:** **PAUSED DURING M5 HOLD / TRANSITION** (`scheduling_enabled=false`, `schedule_general_enabled=false`, `schedule_battle_labs_enabled=false`; next General slot: `Fri 2026-12-04 08:30 ET`; next Battle Labs slot: `Mon 2026-12-07 09:00 ET`; manual testing & hourly maintenance remain active)  
**Active Production Editorial Routing (ADR-010 Option B + Style Guide v3.0):** Anthropic Claude — General AI News: `claude-opus-5-5` (`general-writer:3.1.0`) | AI Battle Labs: `claude-opus-5-5` (`battle-writer:3.1.0`) | Telegram Revisions: `claude-sonnet-5-5` (`revision:2.1.0`, `effort: "low"`, configurable via `dispatcher.runtime_config`)  
**Verification Suite:** `29/29` deterministic tests plus isolated Postgres and n8n fixtures.
**Runtime:** Migration 009 applied, all seven published graphs match the exports, and the CA-verified `dispatcher_n8n` database credential is bound to all 50 published Postgres nodes.
**Research Architecture:** Bounded official feeds and Hugging Face article retrieval (`01`), non-grounded Flash verification and isolated Grok discovery (`01b`). Grok and independent background research are paused at this checkpoint. Social web-page verification remains contained.

---

## Live Published n8n Workflows (`ai-dispatcher-n8n`, `127.0.0.1:5679`)

| Workflow | Live n8n ID | Sanitized Export | Role |
|---|---|---|---|
| `01 - Research Engine` | `JaTcfgibr1DbEqUj` | `workflows/01-research-engine.json` | Bounded official primary feeds, transactional cursors, Hugging Face excerpt recovery and Flash verification |
| `01b - Grok Social Intelligence` | `IHYo3JGz8RuC5oOt` | `workflows/01b-grok-social-intelligence.json` | Isolated two-pass search and selective primary discovery, structured outputs, per-attempt cost ledger and restricted radar |
| `02 - Draft Pipeline` | `6j8cPRyRH0bdslpQ` | `workflows/02-draft-pipeline.json` | Anthropic Option B routing (Opus drafts, Sonnet revisions), explicit schedule windows, pre-call Anthropic budget reservation, duplicate/insufficient-news skip, provider failure handling, 1 bounded QA corrective retry, SHA-256 hashing, and Telegram previews / fail-closed QA recovery buttons |
| `03 - Telegram Editorial Assistant` | `o07X772lwyniN6U3` | `workflows/03-telegram-editorial-assistant.json` | Owner-authenticated router: `/digest`, `/battle`, `/research [social|full]`, `/status`, `/spend`, `/pending`, `/pause`, `/resume`, `/help`, Evidence Packet + Restricted Social Radar, inline approve/revise/restore/reject |
| `04 - Safe Publisher` | `n9vSyGMDbR2iXbUX` | `workflows/04-publisher.json` | `SKIP LOCKED` atomic job claim, `DRY_RUN_COMPLETE` ledger + receipt, fail-closed live X gate |
| `05 - Errors and Maintenance` | `FzKLSLtWgubsRPU3` | `workflows/05-errors-maintenance.json` | Secret-redacted error logging/alerts + hourly maintenance: TTL expiry, interrupted-run & expired-lease recovery (`recover_stale_runtime_state`), daily-throttled budget warnings, `PUBLISH_UNKNOWN` alerts |
| `06 - Editorial Scheduler` | `GXgNBwxeOikBdcGa` | `workflows/06-editorial-scheduler.json` | 15-minute `America/New_York` DST-safe scheduler (General every 2d 08:30 ET, Battle Labs Mon 09:00 ET, 6h background official feeds), research overlap reuse, atomic schedule leases, single-window downtime catch-up, failure backoff |

---

## Completed Milestones Summary

### Milestones 0, 1, 2, 3 & 3B.1–3B.4 (Complete)
- Isolated `ai-dispatcher-n8n` (`docker.n8n.io/n8nio/n8n:3.4.1`) on `127.0.0.1:5679` (`signalpulse-n8n` on `5678` untouched); Supabase project `okuxqewwbkgdavswfwea` private `dispatcher` schema with RLS and 0 Security Advisor warnings.
- 15 live-verified official feeds (`01`) + isolated Grok social intelligence (`01b`) + ADR-004 physical restricted-lead firewall (`social_leads_restricted`, 24h TTL) + atomic budget reservations (`005_social_intelligence_and_budget.sql`) + zero execution retention (`EXECUTIONS_DATA_SAVE_MANUAL_EXECUTIONS=false`).

### Milestones 4.1 & 4.2 — Editorial Model Evaluation, Prompt Optimization & Option B Integration (Complete)
- **M4.1 (7-Model Blind Benchmark):** 28/28 first-pass QA pass (`\$1.4688` spend). Consolidated blind judging: Claude Opus 5.5 #1 (30 pts), Claude Sonnet 5.5 #2 (20 pts), GPT-6.2 Sol #3 (10 pts), Gemini models 0–5 pts.
- **M4.2 (Optimization & Option B Integration, ADR-010):** Upgraded [config/editorial-style-guide.md](config/editorial-style-guide.md) (`v2.0`) and prompts (`v3.0.1`/`v2.0.1`); validated 14/14 first-pass QA pass offline; integrated configurable Option B routing (`006_m42_editorial_routing_config.sql`), programmatic character-limit QA enforcement, and cross-model Opus→Sonnet Telegram revisions (`\$2.0422 / \$5.00` budget).

### Milestone 4.3 — Automated Scheduling & Operational Reliability (Complete & Live-Verified, ADR-011)
- **Database Migration `007_m43_scheduling_and_recovery.sql` (0 Security Advisor lints):**
  - Extended `dispatcher.telegram_action_tokens` to allow `'restore'` action type; extended `dispatcher.series_schedules` with `enabled`, `last_attempt_at`, `last_status`, `last_error`, `in_progress_until`, and `last_uncovered_gap`.
  - Seeded scheduling, overlap-reuse, minimum-event, and Anthropic budget-reservation config keys into `dispatcher.runtime_config`.
  - Added 4 `SECURITY INVOKER` RPCs: `claim_series_schedule_lease`, `complete_series_schedule_run`, `restore_last_valid_draft_version`, and `recover_stale_runtime_state`.
- **Automated Scheduling (`06 - Editorial Scheduler`):**
  - Exact `America/New_York` DST-safe schedule evaluation (47h spring-forward, 49h fall-back, month & year boundaries, single-slot downtime catch-up with `uncovered_gap` warnings).
  - Atomic single-flight leases with differentiated backoff (`5m` concurrent, `60m` provider failure, `360m` monthly budget cap), 6h idle official feed refresh, and 90m research overlap reuse (including Monday 168h Grok overlap optimization).
- **Operational Reliability, Bounded Retry & Failed-Revision Recovery (`02`, `03`, `05`):**
  - Pre-call Anthropic budget reservation (materialized & reconciled on every path) + monthly budget enforcement before bounded retries; actionable provider-failure alerts releasing reservations cleanly; quiet-cycle (`insufficient_events`) and duplicate-window (`duplicate_window_draft`) skips at `\$0.0000` spend.
  - **1 bounded QA corrective retry** feeding exact Attempt 1 QA errors & weighted character delta back to Claude, with dual-attempt `usage_ledger` accounting.
  - **Fail-closed failed-revision recovery:** persistent QA failure stores immutable `DRAFT` version, invalidates stale tokens, issues **0** `approve` token, and delivers `[✏️ Retry feedback]` (revising from latest `qa_passed = true` version), `[♻️ Restore vN]` (creating a new immutable version requiring fresh approval), and `[❌ Reject draft]`.
  - **Telegram controls:** `/pause [general|battle|grok]`, `/resume [general|battle|grok]`, `/spend`, and upgraded schedule-aware `/status` & `/pending`.
  - **Maintenance recovery (`05`):** hourly `recover_stale_runtime_state(30)` recovers interrupted `RUNNING` runs, expired dry-run leases (`FAILED`), expired live publish leases (`PUBLISH_UNKNOWN`, never blind-retried), and abandoned schedule leases, plus daily-throttled `budget_warn_usd` Telegram notices.
- **Live End-to-End Operational Regression Results (`\$1.0359 / \$5.00` M4.3 incremental spend):**
  - **Unit Tests:** **20/20 passing** (`npm test`, including DST spring-forward/fall-back, year boundaries, and multi-week Battle Labs catch-up); secret scan clean (`npm run scan:secrets`).
  - **Telegram Controls (`T1`–`T4`):** `/status`, `/spend`, `/pause`, `/pause general`, `/resume general`, `/resume` live-verified; unauthorized sender ignored; duplicate `update_id` deduplicated; paused scheduler executed 0 runs (`\$0.0000`).
  - **Scheduled Both Series + Overlap Reuse (`S1`–`S2`):** Single `06` tick executed `01` (`#25`, 168h, `\$0.0103`) + `01b` (`#26`, 168h Monday-overlap, `\$0.7062` xAI + `\$0.0171` Gemini) ONCE → drafted General `#17 v1` (`claude-opus-5-5`, 11 stories, 1,947 chars, `\$0.1084`, next due `Fri Dec 4 08:30 ET`) → Battle Labs `#18 v1` (`claude-opus-5-5`, 2 stories, 900 chars, `\$0.0486`, next due `Mon Dec 7 09:00 ET`) **100% reused `#25` & `#26` (0 duplicate research calls)**! Caught and fixed a Postgres lazy-CTE bug on `reconcile_provider_budget` and an empty-string `timestamptz` cast during testing; verified clean reconciliation (`resv #7`, `#8`, etc.).
  - **Negative Guards (`S3`–`S5`):** Duplicate scheduled window (`#30`, `duplicate_window_draft`), quiet/insufficient news + 2-slot downtime catch-up (`#31`, `insufficient_events` + `uncoveredGap`), and monthly budget cap (`#34`, `total_monthly_budget_exceeded`) all skipped before Anthropic with `\$0.0000` spend.
  - **Bounded Retry & Failed-Revision Recovery (`R1`–`R2`):**
    - Live self-healing retry verified on `#18 v2` (Attempt 1 `106 > 104` chars failed QA → bounded retry 1/1 tightened to `94 < 105 ✓`, both attempts logged to `usage_ledger`, reservation `#8` reconciled at `\$0.054312`) and `#18 v3` (Attempt 1 empty-draft QA fail → self-healed on retry 1/1).
    - Live `♻️ Restore v1` verified on `#13`: preserved immutable `v1` & `v2`, created new immutable `v3` (`restored_from_version: 1`, `AWAITING_REVIEW`, fresh tokens), blocked replay of `u:<nonce>` and stale `v1` approve on `#18`, and approved restored `#13 v3` → `04 - Safe Publisher` completed `DRY_RUN_COMPLETE` (`job #5`, `published_posts #6`, `x_post_id = null`, zero X writes).
    - Live budget-blocked retry + fail-closed recovery + `✏️ Retry feedback` verified on `#18 v4 → v5`: tight monthly cap blocked retry (`retry_skip_reason: budget_cap_blocks_retry`), persisted `v4` (`status = 'DRAFT'`, 0 approve tokens), delivered recovery buttons (`msg 108`), and tapping `✏️ Retry feedback` revised from last valid `v3` cleanly to passing `v5` (`573` chars, `AWAITING_REVIEW`).
  - **Maintenance Recovery (`M1`):** `05` hourly maintenance (`exec #171`) recovered synthetic stuck `RUNNING` run `#42` → `FAILED`, expired stale draft `#19` → `EXPIRED`, and cleared expired `battle_labs` schedule lease.

---

## Upcoming & Post-Launch Roadmap

1. **Active Milestone — M5 (Safe X Publishing — Pre-Live Complete, Awaiting Final Post Approval):**
   - Preflight, least-privilege OAuth 2.0 PKCE (`X Dispatcher OAuth2`), X Plus (\$8/mo) 25k long-form API entitlement verification, `04 - Safe Publisher` live integration (dry-run/live mode isolation, `PUBLISH_UNKNOWN` fail-closed reconciliation, launch metadata retention), Style Guide v3.0 pre-launch refinement, and negative-path `N1–N8` tests are complete.
   - Remaining: explicit owner approval of final first live post, live publication & readback verification, final M5 docs/ADR-012/acceptance results, and GitHub commit/push.
2. **M6 — Local Pilot & Cost Audit (Planned):**
   - >=2 real General digests + >=1 real Battle Labs cycle; measured `usage_ledger` report vs. \$15–\$30/mo envelope; `docs/OPERATIONS.md` & `docs/ACCEPTANCE_RESULTS.md`.
   - **Logged Future Research Quality Improvement (Backlog, not expanding M5):** During M5 pre-launch review (2026-12-02), `anthropic-delays-next-model-pretraining` and `hugging-face-fall-2026-state-of-open-source-report` were initially surfaced via secondary journalism (`techcrunch.com`, `aiholics.com`) even though canonical primary sources existed (`https://darioamodei.com/post/we-must-pace-the-frontier-part-2`, `https://huggingface.co/blog/huggingface/state-of-os-hf-fall-2026`). Track primary-source resolution / expanded first-party blog feeds as a future research quality improvement.
3. **M7 — Production Migration & Deployment (Planned):**
   - Owner-approved VPS/host, HTTPS reverse proxy, Telegram webhook swap, backup/restore drill, disable local `06 - Editorial Scheduler` before cutover, dry-run verify on production before enabling live publishing.
4. **M8 — Audience Growth, Engagement & Editorial Intelligence (Planned, Post-Launch):**
   - Organic growth research, content format evaluation, n8n + Supabase X analytics pipeline (subject to verified API access/cost), post-level telemetry & experiments, weekly Telegram growth intelligence reports, human-approved editorial feedback loop, and exploratory **M8.6** (Grok Bot [prioritized], Meta Muse, and lightweight permission-restricted MCP interface).
