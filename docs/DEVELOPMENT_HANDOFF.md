# The AI Dispatcher — Technical Handoff & Development Agent Transition

**Handoff Date:** 2026-12-03 (`America/New_York`)  
**Repository:** `https://github.com/chase-sinclair/ai-dispatcher.git` (`c:\Users\chase\Documents\ai-dispatcher`, branch `main`)  
**Transition Context:** Temporary (and potentially permanent) transition of development responsibilities from Google Antigravity / Gemini to OpenAI Codex while weekly Gemini quota resets.  
**Runtime Safety Posture (Verified 2026-12-03):**
- **Live X Publishing:** **DISABLED** (`dry_run = true`, `publishing_enabled = false`, `publish_mode = "dry_run"`)
- **Automated Editorial Scheduling:** **PAUSED** (`scheduling_enabled = false`, `schedule_general_enabled = false`, `schedule_battle_labs_enabled = false`)
- **Owner Hold on First Live Post:** **DO NOT PUBLISH** pending Draft `#24` (or any existing draft). The owner is intentionally holding off on automated live publishing while establishing `@TheAIDispatcher` through manual posts and quote-posts. A fresh research pass will be run when ready.

> **For the Incoming Agent:** This document was compiled directly from live inspection of the repository, Docker stack, active n8n workflows, Supabase Postgres database, and test suite on 2026-12-03. It does not rely on prior chat history and makes no assumption that you have Antigravity-specific plugins or MCP integrations.

---

## 1. Product Overview & Objectives

### 1.1 Vision, Audience & Value Proposition
**The AI Dispatcher** is an independent, local-first, human-supervised AI news and commentary media account on X (`@TheAIDispatcher`).

- **Core Promise:** *Keep up with the AI industry in two minutes, without spending all day on X.*
- **Target Audience:** Smart, time-strapped developers, practitioners, and AI-curious readers who want sharp, credible signal without wading through hype threads, press releases, or noisy timelines.
- **What It Is Not:** Not a corporate press-release wire, generic AI newsletter, rumor mill, investment advisor, autonomous engagement bot (no auto-replies, auto-likes, auto-follows, or DMs), or web dashboard/frontend product.

### 1.2 Recurring Editorial Series
1. **In Case You Missed AI (`general`):**
   - **Cadence:** Every 2 local calendar days at `08:30 America/New_York` (48h core window + 12h late-discovery lookback; 47h/49h across DST).
   - **Scope:** Broad AI industry catch-up covering model releases, independent benchmarks, open-weights drops, developer tools, pricing/limit changes, research, policy/privacy, and substantiated industry drama.
   - **Editorial Target:** 4–8 genuinely significant stories (hard max 10), ~800–2,000 weighted X characters (hard cap 2,500).
2. **AI Battle Labs (`battle_labs`):**
   - **Cadence:** Every Monday at `09:00 America/New_York`, covering the half-open prior week `[previous Mon 00:00 ET, current Mon 00:00 ET)`.
   - **Scope:** Competitive weekly analysis answering *"How did the competitive picture actually shift this week?"* across the core 3 frontier labs (`OpenAI`, `Anthropic`, `Google/Gemini`), including `Meta` and `xAI/Grok` only when verified, meaningful developments exist.
   - **Editorial Target:** Comparative synthesis and grounded industry commentary (not a company-by-company announcement list or SDK changelog), ~800–2,100 weighted X characters (hard cap 2,500).

### 1.3 Editorial Personality & Style Guide v3.0 Decisions
The permanent editorial standard lives in [`config/editorial-style-guide.md`](../config/editorial-style-guide.md) (`v3.0`, upgraded during M5 pre-launch refinement from the earlier NBA-recap emoji-bullet style in `PROJECT_HANDOFF.md` and `v2.0`):

- **Voice:** Casual, knowledgeable, conversational, observant, and credible—sounding like an informed independent AI media editor, never an LLM newsletter or PR wire.
- **Emoji-Free Public Formatting:** Emojis, decorative symbols (`⚔️`, `🚨`, `🔥`), unnecessary hashtags, and excessive ALL-CAPS were explicitly removed from default public-facing X posts based on empirical credibility and mobile-scannability research (SAGE Social Media + Society 2023, X Business, Buffer 2026, Nielsen Norman Group). Emojis remain permitted in internal Telegram operational headers and inline buttons.
- **Inverted-Pyramid & Mobile Structure:** Lead immediately after the clean series opener (`In case you missed AI over the last 48 hours:` or dynamic multi-day equivalent; `AI Battle Labs | Weekly recap`) with the single most noteworthy development. Use clean blank lines between short 1–3 sentence paragraphs and occasional `- ` supporting bullets only when concrete specs or contrasts genuinely benefit.
- **Selective Specs & No Generic Closers:** Include benchmarks, speeds, or pricing only when they add real context (skip raw spec dumps and CLI patch versions). End cleanly on the final story—no default `"What did I miss?"` or `"Who won this week?"` engagement bait.
- **Non-Negotiable Factual Grounding:** Evidence-only claims; zero outside industry extrapolation, unstated competitive motives, or implied causality; natural attribution separating official announcements (`OpenAI says...`), independent evaluations (`Artificial Analysis clocked...`), and secondary journalism (`reportedly`, `TechCrunch reports...`); zero URLs in the main X post body by default (ADR-005).

### 1.4 Human-in-the-Loop Telegram Control Plane
Telegram is the sole private editorial UI—no web frontend exists or is planned. Every publication requires explicit human review and a version-bound inline button tap on the exact canonical payload. Through private chat with the bot, the owner can:
- Trigger research (`/research`, `/research social`, `/research full`) and drafts (`/digest`, `/battle`).
- Inspect full source provenance via `View sources` (grouped by bullet with authorized URLs, credibility tiers, and a physically separated private Restricted Social Radar footer).
- Request surgical multi-turn revisions via reply-to-message, recover QA-failed revisions via `Retry feedback` or `Restore vN`, or `Reject` a draft.
- Manage scheduling (`/pause`, `/resume`), inspect spend/status (`/status`, `/spend`, `/pending`), verify X account entitlements (`/xstatus`), and reconcile ambiguous publishes (`/reconcile`).

### 1.5 X Publishing Strategy & Account Status
- **Account:** `@TheAIDispatcher` (verified numeric X user ID `2122420274880466944`).
- **Subscription:** Upgraded to **X Plus (\$8/month)** during M5. Live read-only `GET /2/users/me` verified `subscription_type: "Premium"` and `verified_type: "blue"`, unlocking **25,000-character single long-form API posts** (`single_long` mode). **X Premium (\$30/month)** is intentionally deferred until the account demonstrates organic traction.
- **X API Credits & Link Policy:** **\$10 prepaid X API v2 credits** (\$5 funded + \$5 bonus). URLs are omitted from main post bodies by default (ADR-005), keeping write pricing at ~\$0.015/post instead of ~\$0.20/post (<\$1/month at ~20 posts/month).
- **Current Owner Launch Posture:** Automated live publishing is intentionally held while the owner warms up and establishes `@TheAIDispatcher` manually.

### 1.6 Local-First Approach, Budget & Portfolio Objectives
- **Local-First MVP:** Runs on local Docker Desktop (`ai-dispatcher-n8n` on `127.0.0.1:5679`) + local Telegram `getUpdates` bridge (`scripts/telegram-poller.mjs`) + Supabase free tier (`$0` infra cost) until M6 pilot sign-off justifies M7 VPS deployment.
- **Operating Budget Envelope:** **\$15–\$30/month** total target (hard API stop at \$30/month, daily-throttled warning at \$15/month, Grok sub-cap at \$10/month, X sub-cap at \$10/month). Projected steady-state total is ~\$17.50–\$20.50/month including the \$8 X Plus subscription (~\$9.50–\$12.50/month API-only), subject to Grok post-fetch variance documented in Section 4 & Section 10.
- **Portfolio Objectives:** Beyond running the media account, the project serves as an engineering portfolio piece demonstrating deterministic state machines around LLMs, Postgres transactional invariants, terms-of-service compliance firewalls, controlled multi-model empirical benchmarking, cost governance, and reproducible operations.

---

## 2. Current Project Status & Milestone History

### 2.1 Milestone Completion Log

| Milestone | Status | Key Accomplishments & Decisions | Validation & Measured Cost |
|---|---|---|---|
| **M0 — Project Foundation** | **Completed** (`8f9b3d0`) | Audited local Docker (`signalpulse-n8n` on `5678` untouched); initialized Git + `.gitignore`; authored living docs (`BUILD_PLAN`, `BUILD_STATUS`, `DECISIONS`, `ARCHITECTURE`, `SETUP`); audited Gemini, xAI, and X terms—identifying Gemini Search Grounding and raw X persistence compliance gates (ADR-004, ADR-005). | Zero live writes; compliance firewall established before any API ingestion. Cost: `$0.00`. |
| **M1 — Infrastructure & DB Foundation** | **Completed** (`8f9b3d0`) | Deployed isolated `ai-dispatcher-n8n` pinned to `docker.n8n.io/n8nio/n8n:3.4.1` on `127.0.0.1:5679` with `N8N_BLOCK_ENV_ACCESS_IN_NODE=true` & zero execution retention (ADR-006); created private Supabase `dispatcher` schema (`001_init.sql`, `002_fix_approve_rpc_aliasing.sql`) with RLS, immutability triggers, and 6 transactional `SECURITY INVOKER` RPCs (ADR-001); built pure-JS deterministic helpers (`x-text`, `payload`, `url-canon`, `qa-validator`, `schedule`), secret scanner, and unit test suite. | Container healthy across restart; 0 Supabase Security Advisor lints; all DB RPC invariants & Node unit tests passed. Cost: `$0.00`. |
| **M2 — Dry-Run Editorial Pipeline** | **Completed** (`64dfcd6`, `6c67073`) | Added `dispatcher.runtime_config` (`003_runtime_config.sql`, ADR-008); built vertical-slice workflows `02`, `03`, `04`, `05` (ADR-002); built local Telegram long-poller bridge (`scripts/telegram-poller.mjs`, ADR-003) avoiding tunnels; seeded synthetic `fixture_only` events (`001_dev_fixtures.sql`); started editorial drafting on Gemini 3.8 Flash (ADR-007). | End-to-end phone test passed: `/digest` → revision → stale v1 approve rejected → v2 approved → `DRY_RUN_COMPLETE` receipt with zero X calls. Cost: `~$0.03`. |
| **M3 — Official Research Engine** | **Completed** (`4b450bd`) | Built `01 - Research Engine` + `004_source_items.sql` + `002_verified_sources.sql` + `scripts/verify-feeds.mjs`; verified and enabled 15 official RSS/Atom/GitHub feeds with ETag/Last-Modified 304 caching, SSRF checks, URL canonicalization, 30-day dedup, freshness checks, and non-grounded Gemini Flash claim extraction/scoring. | Initial real-source ingestion upserted 10 verified events (`$0.0194`); subsequent 304 no-change rerun skipped Gemini (`$0.0000`); synthetic 404 feed reported coverage gap without halting healthy sources; real Telegram drafts generated. |
| **M3B — Grok Social Intelligence (3B.1–3B.4)** | **Completed** (`62fa6ea`) | Evaluated Grok `x_search` reasoning vs. non-reasoning + selective `web_search` via `scripts/grok-eval-3b2.mjs` & `src/grok-research-utils.mjs`; built isolated `01b - Grok Social Intelligence` (Pass A curated 20-handle watchlist + Pass B exploratory community pulse + batched non-X `web_search` + independent HTTP fetch + Gemini non-X verifier); applied `005_social_intelligence_and_budget.sql` (physical `social_leads_restricted` firewall, orthogonal classifications, `story_cluster_key`, advisory-locked `budget_reservations`, ADR-009); added `NODE_OPTIONS=--dns-result-order=ipv4first` fixing `aws-ml-blog` IPv6 failure; disabled manual execution retention globally; added `/research social`, `/research full`, Evidence Packet + Restricted Social Radar. | Live `01b` runs (`#17` 48h `$0.357`, `#18` 168h `$0.456`) surfaced high-signal stories missed by RSS (Anthropic delay, OpenAI billing bug, Amazon Ergo & ByteDance Seed TTS 3.0 benchmarks, Hugging Face report) with zero restricted leakage into drafts; 11 new Grok unit tests added. |
| **M4.1 — Seven-Model Editorial Evaluation** | **Completed** (`dbdfd8f`) | Built offline isolated benchmark (`scripts/m41-editorial-eval.mjs`, `scripts/m41-generate-docs.mjs`) evaluating 7 models across 4 frozen verified non-X datasets (`G1`, `G2`, `B1`, `B2` = 28 drafts) and ran independent blind judging across ChatGPT, Claude, and Gemini. | **28/28 (100%)** first-pass QA pass, 0 retries, `$1.4688` spend. Consolidated blind ranking: **Claude Opus 5.5 #1 (30 pts)**, **Claude Sonnet 5.5 #2 (20 pts)**, GPT-6.2 Sol #3 (10 pts), Gemini 4 Neon/Carbon/Argon (3–5 pts), Gemini 3.8 Flash (0 pts). |
| **M4.2 — Editorial Optimization & Option B Routing** | **Completed** (`ffa1e73`) | Upgraded style guide (`v2.0`) & prompts (`v3.0.1`/`v2.0.1`); validated Opus 5.5 vs. Sonnet 5.5 on 4 initial drafts + 5-case revision suite (`scripts/m42-editorial-validation.mjs`); adopted **Option B** (ADR-010: Opus 5.5 initial drafts + Sonnet 5.5 Telegram revisions at `effort: "low"` via `006_m42_editorial_routing_config.sql`); added programmatic character-limit enforcement (`parseRequestedCharLimit()`) and live Anthropic billing in `02`. | Offline validation **14/14 QA pass** (`$1.5137` incl. fresh research); live Telegram E2E (`$0.5285`) verified Opus→Sonnet handoff, strict `<1,350` char fail-closed + pass, unsupported fact refusal (`unresolved_issues` + `needs_additional_research`), stale approval block, and dry-run publish. Total M4.2 spend: `$2.0422 / $5.00`. |
| **M4.3 — Automated Scheduling & Operational Reliability** | **Completed** (`8fc1ad9`) | Built `06 - Editorial Scheduler` (`America/New_York` DST-safe 15m tick, 6h idle feed poll, 90m research overlap reuse + Monday overlap optimization, single-slot downtime catch-up, atomic leases & differentiated backoff); applied `007_m43_scheduling_and_recovery.sql` (4 RPCs incl. `restore_last_valid_draft_version` & `recover_stale_runtime_state`); added pre-call Anthropic budget reservation, quiet/duplicate skips (`$0`), 1 bounded QA corrective retry, fail-closed recovery buttons (`Retry feedback`, `Restore vN`), Telegram `/pause`, `/resume`, `/spend`, and `05` hourly stale-state recovery + daily-throttled budget warnings (ADR-011). | Full live operational regression (`S1–S5`, `R1–R2`, `T1–T4`, `M1`) verified both series, 100% Monday overlap research reuse, self-healing retry (`#18 v2`, `v3`), budget-blocked retry recovery (`#18 v4→v5`), atomic restore (`#13 v3`), and maintenance recovery (`exec #171`). Spend: `$1.0359 / $5.00`. |
| **M5 — Safe X Publishing** | **In Progress — Pre-Live Complete; Owner Hold** *(committed in handoff checkpoint)* | Completed M5 preflight (window-aware research reuse in `06` + `scripts/lib/schedule.mjs`, 240h Grok max clamp in `01b`, temporary schedule pause); configured least-privilege `X Dispatcher OAuth2` (PKCE); verified `@TheAIDispatcher` X Plus (`$8/mo`, `25,000`-char `single_long` unlocked) via read-only `/2/users/me`; applied `008_m5_safe_publishing_and_metadata.sql` (mode/account hash binding, kill-switch & restricted-event DB enforcement, X monthly budget cap, launch analytics metadata snapshot in `published_posts`); upgraded `04 - Safe Publisher` with live `single_long`, `manual`, `/2/users/me` check, `PUBLISH_UNKNOWN` reconciliation (`scripts/lib/x-publish-utils.mjs`); added `/xstatus` & `/reconcile` to `03`; upgraded `config/editorial-style-guide.md` (`v3.0`) & prompts (`v3.1.0`/`v2.1.0` emoji-free); passed negative-path live-gate tests (`N1–N8`). | Read-only X checks (`$0.006`), `23/23` unit tests pass, secret scan clean, negative gates verified (including 280-char block prior to X Plus upgrade and `PUBLISH_UNKNOWN` reconciliation on jobs `#7` & `#8`). **0 live X posts published.** Remaining: first live post after owner warmup + readback + ADR-012 + acceptance doc. |

### 2.2 Capability Status Matrix

| Capability | State | Notes |
|---|---|---|
| Local isolated n8n 3.4.1 + Supabase 17-table `dispatcher` schema + RLS | **Completed & Verified** | Live healthy; `dispatcher_n8n` least-privilege login role still pending (see §6 & §9). |
| Official RSS/Atom/GitHub research (`01`) + 304 caching + Gemini verifier | **Completed & Verified** | 15/15 official feeds healthy; `$0` on zero new items. |
| Isolated Grok social intelligence (`01b`) + ADR-004 firewall | **Completed (Needs Hardening)** | Live-verified, but 2 of 4 live runs hit a JSON parse error on one pass and 168h run `#26` hit `$0.7233` (see §4.3 & §9). |
| Option B Anthropic drafting/revision (`02`) + Style Guide v3.0 + bounded retry + restore | **Completed & Verified** | Live-verified via Telegram (`#24 v1→v3` used `3.1.0`/`2.1.0` emoji-free prompts). |
| Telegram editorial assistant (`03`) + local poller (`scripts/telegram-poller.mjs`) | **Completed & Verified** | All commands/callbacks live; minor stale-callback error logging issue noted in §9. |
| DST-safe scheduler (`06`) + window-aware reuse + hourly maintenance (`05`) | **Completed & Verified** | Currently **PAUSED** via `runtime_config` per owner instruction. |
| Safe X Publisher (`04`): `dry_run`, `manual`, `/xstatus`, `/reconcile`, negative gates `N1–N8` | **Completed & Pre-Live Verified** | Live `POST /2/tweets` path + readback implemented and unit-tested, **not yet executed against live X** (intentionally held). |
| `thread` publishing mode | **Not Implemented (Deferred)** | X Plus 25,000-char entitlement makes `single_long` sufficient; `04` refuses auto-splitting. |
| Production deployment (VPS, HTTPS webhook, backups) & Post-launch analytics | **Planned (M7–M8)** | Not started. |

### 2.3 Remaining Roadmap
1. **M5 — Remaining Completion Gates (After Owner Manual Warmup):**
   - Conduct a fresh research pass (`01` + `01b`) when the owner signals readiness; do **not** publish Draft `#24`.
   - Perform the explicit owner-authorized first live publication to `@TheAIDispatcher` (`dry_run=false`, `publishing_enabled=true`, `publish_mode="single_long"`), verify real `x_post_id` + launch `editorial_metadata` retention in `published_posts`, and verify live X body readback matches the approved payload verbatim.
   - Record ADR-012 (X Plus entitlement, live-publishing safeguards, Style Guide v3.0) in `docs/DECISIONS.md` and archive sanitized M5 acceptance results.
2. **M6 — Local Pilot & Cost Audit (Planned):**
   - Run >=2 real General digests and >=1 real AI Battle Labs weekly cycle with scheduling resumed.
   - Audit measured `dispatcher.usage_ledger` spend against the \$15–\$30/month envelope.
   - Author `docs/OPERATIONS.md` and `docs/ACCEPTANCE_RESULTS.md`.
   - Address logged research quality backlog items (Section 4.3 & Section 9), especially primary-source resolution for secondary-surfaced essays/reports and `01b` JSON/cost hardening.
3. **M7 — Production Migration & Deployment (Planned):**
   - Provision owner-approved VPS/host, configure HTTPS reverse proxy, create least-privilege `dispatcher_n8n` Postgres login role, swap Telegram from `getUpdates` polling to authenticated HTTPS webhook (`X-Telegram-Bot-Api-Secret-Token`), run DB backup & restore drill, disable local `06 - Editorial Scheduler` prior to cutover, and dry-run verify on production before enabling live publishing.
4. **M8 — Audience Growth, Engagement & Editorial Intelligence (Planned, Post-Launch):**
   - **M8.1–M8.5:** Organic X growth research, content format evaluation, n8n + Supabase X analytics pipeline (subject to verified API pricing), post-level telemetry/attribution leveraging M5 `published_posts.editorial_metadata`, weekly Telegram growth intelligence reports, and human-approved editorial feedback loops.
   - **M8.6 (Exploratory — Not Core Dependency):** Evaluate **Grok Bot** (prioritized) for X trend monitoring/competitor analysis/content ideas, **Meta Muse** for broader research/creative ideation, and a lightweight **permission-restricted MCP interface** (read published history/analytics + submit candidate leads only; external agents must **never** bypass the research firewall or human-approved publishing pipeline).

---

## 3. Technical Architecture

### 3.1 System Architecture Diagram

```mermaid
flowchart TD
    subgraph LocalHost["Local Windows Host (Dev)"]
        POLLER["scripts/telegram-poller.mjs\ngetUpdates long-poll (no tunnel)"]
    end

    subgraph N8N["Isolated Docker: ai-dispatcher-n8n (127.0.0.1:5679, n8n 3.4.1)"]
        W06["06 - Editorial Scheduler\n15m ET/DST tick | 6h idle feeds\nWindow-aware reuse & leases"]
        W01["01 - Research Engine\n15 RSS/Atom/GitHub feeds\n304 cache + Gemini Flash verifier"]
        W01B["01b - Grok Social Intelligence\nPass A (20 handles) + Pass B (pulse)\nSelective non-X web_search + HTTP fetch\nGemini non-X verifier"]
        W02["02 - Draft Pipeline\nAnthropic Option B (Opus drafts / Sonnet revisions)\nDeterministic QA + 1 bounded retry + SHA-256"]
        W03["03 - Telegram Editorial Assistant\nWebhook /webhook/telegram-inbound\nOwner auth + dedup + commands/callbacks"]
        W04["04 - Safe Publisher\nSKIP LOCKED claim | dry_run / manual / single_long\n/2/users/me verify | PUBLISH_UNKNOWN reconcile"]
        W05["05 - Errors & Maintenance\nErrorTrigger redacted alerts\nHourly TTL expiry + stale recovery + budget warn"]
    end

    subgraph Supabase["Supabase Postgres 17 (okuxqewwbkgdavswfwea, private schema: dispatcher)"]
        CFG[("runtime_config &\nseries_schedules")]
        EVDB[("sources, source_items,\nnews_events, evidence")]
        FIREWALL[("social_leads_restricted\n24h TTL Physical Firewall")]
        DRAFTDB[("drafts, draft_versions*,\ntelegram_action_tokens, approvals*")]
        PUBDB[("publish_jobs, published_posts*")]
        OPSDB[("workflow_runs, usage_ledger,\nbudget_reservations, telegram_updates")]
    end

    subgraph External["External APIs & Channels"]
        FEEDS["15 Official RSS/GitHub Feeds"]
        XAI["xAI Responses API\n/v1/responses (store=false)"]
        WEB["Public Non-X Web Pages"]
        GEM["Gemini API\ngemini-3.8-flash (builtInTools={})"]
        ANTH["Anthropic Messages API\nclaude-opus-5-5 / claude-sonnet-5-5"]
        TG["Telegram Bot API\nPrivate Owner Chat"]
        XAPI["X API v2 (OAuth2 PKCE)\n/2/users/me | /2/tweets | /2/users/:id/tweets"]
    end

    TG <--> POLLER
    POLLER -->|POST loopback| W03
    W03 <-->|Send previews/replies| TG
    W03 --> W01
    W03 --> W01B
    W03 --> W02
    W03 --> W04

    W06 --> CFG
    W06 --> W01
    W06 --> W01B
    W06 --> W02

    W01 --> FEEDS
    W01 --> GEM
    W01 --> EVDB

    W01B --> XAI
    W01B --> WEB
    W01B --> GEM
    W01B --> EVDB
    W01B -.->|Corroborated X-only only| FIREWALL
    W01B --> OPSDB

    EVDB -->|Verified non-X events ONLY\nNEVER reads social_leads_restricted| W02
    W02 --> ANTH
    W02 --> DRAFTDB
    W02 --> OPSDB
    W02 -->|Draft preview + opaque nonces| TG

    FIREWALL -.->|Private View Sources footer only| W03
    W03 -->|approve/reject/restore RPCs| DRAFTDB
    DRAFTDB --> PUBDB
    PUBDB -->|claim_publish_job RPC| W04
    W04 -->|DRY_RUN=false & live gates OK| XAPI
    W04 --> PUBDB
    W04 -->|Receipt / reconcile alert| TG

    W05 --> OPSDB
    W05 --> DRAFTDB
    W05 --> FIREWALL
    W05 -->|Redacted alerts| TG
```

*\*Immutable tables protected by `dispatcher.prevent_mutation()` `BEFORE UPDATE OR DELETE` triggers (`draft_versions`, `approvals`, `published_posts`).*

### 3.2 Repository, Runtime & Infrastructure Configuration
- **Repository:** `c:\Users\chase\Documents\ai-dispatcher` (`origin`: `https://github.com/chase-sinclair/ai-dispatcher.git`, branch `main`).
- **Node Runtime:** ESM (`"type": "module"`), `engines.node >= 22.0.0`, **zero external npm dependencies** (uses native Node `fetch`, `node:crypto`, `node:test`, `node:dns/promises`, `node:net`).
- **Docker / n8n Stack (`docker-compose.yml`):**
  - Compose project `ai-dispatcher`, container `ai-dispatcher-n8n`, image `docker.n8n.io/n8nio/n8n:3.4.1`, volume `ai-dispatcher-n8n-data`.
  - Bound strictly to `127.0.0.1:5679:5678` (completely isolated from existing unrelated container `signalpulse-n8n` on `5678`, which must **never** be modified or stopped).
  - Hardened flags: `TZ=America/New_York`, `GENERIC_TIMEZONE=America/New_York`, `N8N_BLOCK_ENV_ACCESS_IN_NODE=true`, `N8N_BINARY_DATA_MODE=filesystem`, `EXECUTIONS_DATA_SAVE_ON_SUCCESS=none`, `EXECUTIONS_DATA_SAVE_ON_ERROR=none`, `EXECUTIONS_DATA_SAVE_MANUAL_EXECUTIONS=false`, `NODE_OPTIONS=--dns-result-order=ipv4first` (fixes Docker Desktop IPv6 `ENETUNREACH` on `aws-ml-blog`).
  - **Critical Runtime Detail:** The repository folder is **not** volume-mounted into `ai-dispatcher-n8n`. Prompt files (`prompts/*.md`) and JS helper modules (`scripts/lib/*.mjs`, `src/grok-research-utils.mjs`) are mirrored inline inside n8n Code nodes (see §8.6).

### 3.3 Supabase / Postgres Architecture
- **Project:** `ai-dispatcher`, project ref `okuxqewwbkgdavswfwea`, region `us-west-2`, Postgres 17.
- **Schema & Security:** Private `dispatcher` schema (revoked from `public`, `anon`, and `authenticated`; not exposed via PostgREST). All **17 tables** have Row-Level Security enabled with policy `dispatcher_app_access` scoped to non-login role `dispatcher_app`. Supabase Security Advisor currently reports **0 lints**.
- **Migrations (`database/migrations/`):**
  1. `001_init.sql` — 13 core tables, immutability triggers, RLS, 6 core transactional RPCs.
  2. `002_fix_approve_rpc_aliasing.sql` — Fixes column/variable ambiguity in `approve_draft_version`.
  3. `003_runtime_config.sql` — Non-secret `dispatcher.runtime_config` table & safe kill-switch defaults.
  4. `004_source_items.sql` — `dispatcher.source_items` 30-day URL deduplication & ingestion status ledger.
  5. `005_social_intelligence_and_budget.sql` — Orthogonal classification columns (`source_credibility`, `discovery_provider`, `evidence_rights_tier`, `story_cluster_key`), physical firewall table `social_leads_restricted`, `budget_reservations`, `reserve_provider_budget` & `reconcile_provider_budget` RPCs, Grok `runtime_config` keys.
  6. `006_m42_editorial_routing_config.sql` — Option B Anthropic routing keys in `runtime_config`. *(Applied live via SQL; not recorded in `supabase_migrations.schema_migrations` — see §7.3.)*
  7. `007_m43_scheduling_and_recovery.sql` — `'restore'` token action, `series_schedules` lease/status columns, scheduling config keys, 4 RPCs (`claim_series_schedule_lease`, `complete_series_schedule_run`, `restore_last_valid_draft_version`, `recover_stale_runtime_state`). *(Applied live via SQL; not recorded in `schema_migrations` — see §7.3.)*
  8. `008_m5_safe_publishing_and_metadata.sql` — `published_posts` launch metadata (`draft_version_id`, `x_account_id`, `editorial_metadata`), X entitlement & budget keys, `x` sub-cap in `reserve_provider_budget`, hardened `approve_draft_version` (mode/account/kill-switch/restricted-event checks), hardened `claim_publish_job` (triple hash match, live kill switches, duplicate live post block, restricted-event block), upgraded `complete_publish_job` (automatic analytics metadata snapshot).
- **17 Live Tables in `dispatcher`:** `sources`, `source_items`, `news_events`, `evidence`, `social_leads_restricted`, `drafts`, `draft_versions`, `approvals`, `publish_jobs`, `published_posts`, `telegram_updates`, `telegram_action_tokens`, `series_schedules`, `workflow_runs`, `usage_ledger`, `budget_reservations`, `runtime_config`.
- **11 Transactional `SECURITY INVOKER` RPCs (+ 2 trigger functions):** `create_draft_version`, `approve_draft_version`, `reject_draft_version`, `restore_last_valid_draft_version`, `claim_publish_job`, `complete_publish_job`, `expire_stale_records`, `recover_stale_runtime_state`, `reserve_provider_budget`, `reconcile_provider_budget`, `claim_series_schedule_lease`, `complete_series_schedule_run` *(plus `set_updated_at` and `prevent_mutation`)*.

### 3.4 All Seven n8n Workflows

| Workflow | Live n8n ID | Export File | Nodes | Triggers | Dependencies & Credentials | Inputs → Outputs & Role |
|---|---|---|---:|---|---|---|
| **01 - Research Engine** | `JaTcfgibr1DbEqUj` | [`01-research-engine.json`](../workflows/01-research-engine.json) | 15 | `Execute Workflow` (`window_hours`, `force_refresh`), `Manual` | Postgres, Gemini (`Gemini Dispatcher API`) | Loads 15 enabled `public_primary` feeds → conditional HTTP GET (ETag/Last-Modified) → XML parse & dedup → non-grounded Gemini Flash verification/scoring → upserts `source_items`, `news_events`, `evidence`, `usage_ledger`, `workflow_runs`. |
| **01b - Grok Social Intelligence** | `IHYo3JGz8RuC5oOt` | [`01b-grok-social-intelligence.json`](../workflows/01b-grok-social-intelligence.json) | 19 | `Execute Workflow` (`window_hours`, `run_web_discovery`, `trigger_source`), `Manual` | Postgres, xAI (`xAi Grok Dispatcher API`), Gemini | Reserves `$0.60` xAI budget atomically → Pass A (`grok-4.20-0309-non-reasoning`, 20 handles) & Pass B (`grok-4.20-0309-reasoning`, broad pulse) → Snowflake window & annotation audit → selective batched `web_search` (<=5 leads, no X text) → SSRF-safe non-X HTTP fetch (<=15 URLs) → Gemini non-X verifier → upserts verified events to `news_events`/`evidence`, corroborated X-only leads to `social_leads_restricted`, logs exact `cost_in_usd_ticks` & reconciles budget. |
| **02 - Draft Pipeline** | `6j8cPRyRH0bdslpQ` | [`02-draft-pipeline.json`](../workflows/02-draft-pipeline.json) | 25 | `Execute Workflow` (`action`, `series`, `draft_id`, `feedback`, `use_fixtures`, `chat_id`, `window_start/end`, `late_discovery_start`, `trigger_source`, `uncovered_gap_note`, etc.) | Postgres, Anthropic (`Anthropic Dispatcher API`), Telegram (`Telegram Dispatcher Bot`) | Loads eligible non-X events & reserves Anthropic budget → skips duplicate windows or quiet cycles (`$0`) → routes Opus 5.5 (`general`/`battle_labs`) or Sonnet 5.5 (`revise`) → runs deterministic QA + char-limit gate → optional 1 bounded corrective retry (budget-checked) → SHA-256 canonical payload hash → `create_draft_version` → sends Telegram preview with dynamic mode badge & opaque inline buttons (or fail-closed recovery buttons). |
| **03 - Telegram Editorial Assistant** | `o07X772lwyniN6U3` | [`03-telegram-editorial-assistant.json`](../workflows/03-telegram-editorial-assistant.json) | 52 | `Webhook` (`POST /webhook/telegram-inbound`, `responseMode: onReceived`) | Postgres, Telegram, executes `01`, `01b`, `02`, `04` | Single inbound router. Authenticates numeric `user_id` & `chat_id` against `runtime_config`; deduplicates `update_id` in `telegram_updates`; dispatches 15 routes: `/digest`, `/battle`, `/research [social\|full]`, `/status`, `/spend`, `/pending`, `/help`, `/pause`, `/resume`, `/xstatus`, `/reconcile`, reply-to-revision, and callbacks `a:` (approve), `r:` (revise), `s:` (sources), `x:` (reject), `u:` (restore). |
| **04 - Safe Publisher** | `n9vSyGMDbR2iXbUX` | [`04-publisher.json`](../workflows/04-publisher.json) | 36 | `Execute Workflow` (`trigger_source`, `action`, `job_id`, `resolution`, `manual_x_post_id`), `Manual` | Postgres, X OAuth2 (`X Dispatcher OAuth2`), Telegram | Supports 3 actions: `verify_account` (read-only `/2/users/me` entitlement check), `reconcile_unknown` (read-only `/2/users/:id/tweets` exact `note_tweet` match or operator `fail` / `manual <id>`), and default publish (`claim_publish_job` `SKIP LOCKED` → routes `dry_run`, `manual`, or fail-closed `single_long` with re-hashing, X budget reservation, live `/2/users/me` identity/entitlement check, `POST /2/tweets`, outcome classification `PUBLISHED`/`FAILED`/`PUBLISH_UNKNOWN`, `complete_publish_job`, Telegram receipt). |
| **05 - Errors and Maintenance** | `FzKLSLtWgubsRPU3` | [`05-errors-maintenance.json`](../workflows/05-errors-maintenance.json) | 8 | `Error Trigger`, `Schedule Trigger` (every 1h) | Postgres, Telegram | Error branch logs secret-redacted failure to `workflow_runs` & alerts owner. Hourly branch runs `expire_stale_records`, `recover_stale_runtime_state(30)`, expires stale `budget_reservations`, purges expired `social_leads_restricted`, checks `PUBLISH_UNKNOWN` jobs, and sends daily-throttled `budget_warn_usd` Telegram notices. |
| **06 - Editorial Scheduler** | `GXgNBwxeOikBdcGa` | [`06-editorial-scheduler.json`](../workflows/06-editorial-scheduler.json) | 19 | `Schedule Trigger` (every 15m), `Execute Workflow` (deterministic test inputs) | Postgres, executes `01`, `01b`, `02` | Evaluates `America/New_York` DST-safe due windows & downtime catch-up → claims atomic series lease → checks window-aware research freshness (90m TTL + `[requiredStart, requiredEnd]` ±15m, Monday overlap 178h) → runs only missing `01`/`01b` → triggers `02` → completes lease with differentiated backoff (`5m` concurrent, `60m` provider error, `360m` budget cap). When idle & `scheduling_enabled=true`, runs 6h official feed refresh. |

**Typical Execution Order (Scheduled Cycle):** `06` (15m tick) → claims schedule lease → checks research freshness → runs `01` (if stale/uncovered) → runs `01b` (if enabled & stale/uncovered) → calls `02` → persists immutable `draft_versions` + sends Telegram preview → owner interacts via `POLLER` → `03` (optional `s:` sources, `r:` revise → `02`, `u:` restore) → owner taps `a:` approve → `03` calls `approve_draft_version` RPC → invokes `04` → claims job via `SKIP LOCKED` → publishes (`dry_run` / `manual` / `single_long`) → `complete_publish_job` → Telegram receipt.

### 3.5 Authoritative Component-to-File Map

| Component | Authoritative Repo Files | Runtime Truth |
|---|---|---|
| Local n8n stack | [`docker-compose.yml`](../docker-compose.yml), [`.env.example`](../.env.example) | Running container `ai-dispatcher-n8n` + gitignored `.env` |
| Database schema & RPCs | [`database/migrations/001_init.sql`](../database/migrations/001_init.sql) through [`008_m5_safe_publishing_and_metadata.sql`](../database/migrations/008_m5_safe_publishing_and_metadata.sql) | Live Supabase `dispatcher` schema (`okuxqewwbkgdavswfwea`) |
| Runtime flags & kill switches | Seeded in migrations `003`, `005`, `006`, `007`, `008` | Live `dispatcher.runtime_config` & `dispatcher.series_schedules` |
| Official sources & Grok config | [`config/sources.json`](../config/sources.json), [`config/grok-research.json`](../config/grok-research.json) | Live `dispatcher.sources` & `dispatcher.runtime_config` (`grok_*` keys) |
| Editorial style & prompts | [`config/editorial-style-guide.md`](../config/editorial-style-guide.md), [`prompts/*.md`](../prompts/) | Mirrored inline inside `02 - Draft Pipeline` (`Build Editorial Prompt`) |
| Deterministic invariants & helpers | [`scripts/lib/x-text.mjs`](../scripts/lib/x-text.mjs), [`payload.mjs`](../scripts/lib/payload.mjs), [`url-canon.mjs`](../scripts/lib/url-canon.mjs), [`qa-validator.mjs`](../scripts/lib/qa-validator.mjs), [`schedule.mjs`](../scripts/lib/schedule.mjs), [`x-publish-utils.mjs`](../scripts/lib/x-publish-utils.mjs), [`src/grok-research-utils.mjs`](../src/grok-research-utils.mjs) | Tested via `npm test`; mirrored inline in n8n Code nodes (`01`, `01b`, `02`, `04`, `06`) |
| Telegram local bridge | [`scripts/telegram-poller.mjs`](../scripts/telegram-poller.mjs) | Local Node process forwarding `getUpdates` to `127.0.0.1:5679` |
| Workflows | [`workflows/01-research-engine.json`](../workflows/01-research-engine.json) through [`06-editorial-scheduler.json`](../workflows/06-editorial-scheduler.json) | Live published versions in `ai-dispatcher-n8n` |

---

## 4. Research Engine — Detailed Technical Handoff

> **Independent Review Focus:** The research engine (`01` + `01b`) is a priority area for upcoming independent review by Codex. Every parameter, threshold, prompt, and failure mode below was verified directly from the live workflow JSONs and Supabase execution telemetry.

### 4.1 Official Research Workflow (`01 - Research Engine`)

#### Configured Sources (`config/sources.json` & live `dispatcher.sources`)
`01` queries `dispatcher.sources WHERE enabled = true AND rights_policy = 'public_primary' AND source_type IN ('rss', 'atom', 'github_releases', 'arxiv')`.

| Source ID | Type | Companies | Trust Tier | Repo Config | Live DB | Last Verified Status |
|---|---|---|---|---|---|---|
| `openai-news` | `rss` | OpenAI | `official` | Enabled | Enabled | 200/304 healthy |
| `openai-codex-releases` | `github_releases` | OpenAI | `official` | Enabled | Enabled | 200/304 healthy |
| `anthropic-claude-code-releases` | `github_releases` | Anthropic | `official` | Enabled | Enabled | 200/304 healthy |
| `anthropic-sdk-python-releases` | `github_releases` | Anthropic | `official` | Enabled | Enabled | 200/304 healthy |
| `google-ai-blog` | `rss` | Gemini | `official` | Enabled | Enabled | 200/304 healthy |
| `deepmind-blog` | `rss` | Gemini | `official` | Enabled | Enabled | 200/304 healthy |
| `meta-eng-ml` | `rss` | Meta | `official` | Enabled | Enabled | 200/304 healthy |
| `meta-newsroom` | `rss` | Meta | `official` | Enabled | Enabled | 200/304 healthy |
| `xai-sdk-python-releases` | `github_releases` | Grok | `official` | Enabled | Enabled | 200/304 healthy |
| `huggingface-blog` | `rss` | Ecosystem | `primary_research` | Enabled | Enabled | 200/304 healthy |
| `microsoft-foundry-blog` | `rss` | Ecosystem | `official` | Enabled | Enabled | 200/304 healthy |
| `aws-ml-blog` | `rss` | Ecosystem | `official` | Enabled | Enabled | Healthy since IPv4-first fix |
| `ollama-releases` | `github_releases` | Ecosystem | `official` | Enabled | Enabled | 200/304 healthy |
| `vllm-releases` | `github_releases` | Ecosystem | `official` | Enabled | Enabled | 200/304 healthy |
| `pytorch-blog` | `rss` | Ecosystem | `primary_research` | Enabled | Enabled | 200/304 healthy |
| `google-dev-blog` | `rss` | Gemini | `official` | Disabled | Disabled | Intentionally disabled (noise) |
| `arxiv-cs-ai` | `arxiv` | Ecosystem | `primary_research` | Disabled | Disabled | Intentionally disabled (high volume) |
| `grok-x-search` | `x_search` | All | `social_signal` | Disabled* | Enabled (`01b`) | Ignored by `01`; used by `01b` |
| `grok-web-discovery` | `web_search` | All | `reputable_media` | *Not in file* | Enabled (`01b`) | Seeded by migration `005`; used by `01b` |
| `_test-404-gap` | `rss` | Ecosystem | `official` | *Not in file* | Disabled | Leftover M3 negative-test row |

#### Execution Mechanics in `01`
1. **Frequency & Windows:** Polled every `6 hours` when `06` is idle (`official_feed_poll_hours = 6`), plus pre-draft if no recent `SUCCESS`/`PARTIAL` run satisfies the 90m TTL and window coverage. Default `window_hours = 168` (clamped `>= 6`, up to `336h` during `06` downtime catch-up).
2. **Budget Gate:** Checks `mtd_cost_usd < monthly_budget_usd` (`$30`) before fetching; skips cleanly if exceeded.
3. **Conditional Caching & SSRF:** `Prepare Source Requests` validates every source URL against private IPv4/IPv6/local-host SSRF rules and sends `If-None-Match` (stored `etag`) and `If-Modified-Since` (stored `last_modified`) unless `force_refresh = true`. `Fetch Primary Feed` uses 15s timeout and `neverError: true`.
4. **Normalization & Deduplication (`Aggregate & Dedup Feed Items`):**
   - HTTP `304` preserves existing cursors and skips XML parsing. HTTP failures record `last_error` without advancing cursors and append a `coverage_warnings` gap entry.
   - Canonicalizes item URLs (strips `utm_*`, `mc_*`, `hsa_*`, `fbclid`, `gclid`, `ref`, etc.; sorts meaningful query params; strips fragments & trailing slashes; enforces SSRF safety).
   - Filters items strictly to `[window_start, now + 36h]` (freshness guard).
   - Deduplicates against `dispatcher.source_items` (last 30 days) and within the current batch.
   - If `items_new == 0`, finishes cleanly (`Finish Run (No New Items)`) with **\$0.00 LLM spend**.
5. **Gemini Flash's Exact Role (`Verify & Rank Events with Gemini`):**
   - Uses `@n8n/n8n-nodes-langchain.googleGemini` (`models/gemini-3.8-flash`, `builtInTools: {}`, `jsonOutput: true`, `temperature: 0.2`, `thinkingBudget: 1024`, `maxOutputTokens: 8192`).
   - Receives **only** the newly ingested feed items + 14-day `existing_events` list inside `<UNTRUSTED_FEED_ITEMS>`.
   - Filters out non-AI corporate posts and trivial patch-only SDK/CLI bumps (`skipped_items`), clusters multi-item releases, reuses matching `event_key`s from `existing_events`, extracts atomic verifiable claims tied to exact `source_item_ids`, assigns `verification_status: "confirmed"`, and scores `general_score` and `battle_score` (0–100) using the rubrics in `config/scoring-rubrics.json`.
   - Deterministic `Validate & Normalize Events` enforces valid company/status enums, strips any claim lacking a valid `source_item_id`, builds `ev-<slug>-<n>` evidence refs, and calculates Gemini token cost (`$0.75/$3.75` per 1M tokens — note introductory rate doubles to `$1.50/$7.50` on Jan 1, 2027).

#### Known Official Source Coverage Limitations
- **Major Labs Without Native Newsroom RSS:** Anthropic News/Research, Meta AI Blog, and xAI News do not publish native official RSS feeds; `01` only sees their GitHub SDK/CLI releases (Anthropic, xAI) or general corporate/engineering feeds (Meta Newsroom / Meta Eng ML).
- **Executive / First-Party Personal Essays Missing:** First-party executive essays hosted outside corporate blogs (e.g., `darioamodei.com`) are not polled.
- **Org-Scoped Sub-Blog Gaps:** `huggingface-blog` (`https://huggingface.co/blog/feed.xml`) did not surface the org-scoped report `https://huggingface.co/blog/huggingface/state-of-os-hf-fall-2026` during the M5 window.
- **No Benchmarks / Pricing / Outage Feeds:** Independent benchmarks (`artificialanalysis.ai`, `lmarena.ai`, `metr.org`, `epoch.ai`), billing/limit bugs, and developer controversies are invisible to official RSS.

---

### 4.2 Grok Social Intelligence Workflow (`01b - Grok Social Intelligence`)

`01b` is an isolated provider workflow designed specifically to close `01`'s coverage blind spots while enforcing strict xAI/X/Gemini data-rights boundaries (ADR-004, ADR-009).

#### Models & Exact xAI API Configuration
All xAI calls hit `POST https://api.x.ai/v1/responses` (credential: `xAi Grok Dispatcher API`, 120s HTTP timeout, 300s workflow timeout) with **`store: false`**, **`enable_image_understanding: false`**, and **`enable_video_understanding: false`**:

| Stage | Runtime Config Key | Current Model | Temp | `max_turns` | Tool Configuration |
|---|---|---|---:|---:|---|
| **Pass A — Curated Watchlist** | `grok_pass_a_model` / `grok_pass_a_max_turns` | `grok-4.20-0309-non-reasoning` | `0.2` | `2` | `x_search` with `from_date`, `to_date` (UTC `YYYY-MM-DD`), `allowed_x_handles` (20 handles) |
| **Pass B — Exploratory Pulse** | `grok_pass_b_model` / `grok_pass_b_max_turns` | `grok-4.20-0309-reasoning` | `0.2` | `3` | `x_search` across **all of X** (`from_date`, `to_date`, no handle filter, no engagement threshold) |
| **Selective Web Discovery** | `grok_web_discovery_model` / `grok_web_discovery_max_turns` | `grok-4.20-0309-non-reasoning` | `0.1` | `4` | `web_search` with `excluded_domains: ["x.com", "twitter.com"]` |

#### Pass A Curated 20-Handle Watchlist (`grok_watchlist` in `runtime_config` & `config/grok-research.json`)
- **Official Labs (7):** `OpenAI`, `OpenAIDevs`, `AnthropicAI`, `claudeai`, `GoogleDeepMind`, `AIatMeta`, `xai`
- **Executives / Product Leads (3):** `sama`, `demishassabis`, `OfficialLoganK`
- **Researchers & Builders (4):** `karpathy`, `simonw`, `emollick`, `swyx`
- **Independent Benchmarkers (4):** `ArtificialAnlys`, `lmarena_ai`, `METR_Evals`, `EpochAIResearch`
- **Ecosystem Tooling (2):** `HuggingFace`, `cline`

#### Prompts, Focus Areas & Noise Exclusions
- **Version-Agnostic Aliases (`grok_model_aliases`):** Prompts inject family/product aliases (`OpenAI/ChatGPT/GPT/Codex/Sora`, `Anthropic/Claude/Opus/Sonnet/Haiku`, `Gemini/DeepMind/Gemma/Veo/NotebookLM`, `Meta/Llama/FAIR`, `xAI/Grok`, `DeepSeek/Qwen/Mistral/Kimi/GLM/Amazon Nova/Hugging Face/vLLM/Ollama/Cursor/Cline/Windsurf/MCP`) and explicitly forbid stale hardcoded version assumptions.
- **Pass B 8 Focus Areas (`grok_pass_b_focus_areas`):** (1) model releases/open-weights/capability improvements, (2) independent benchmarks/evals, (3) regressions/stealth quality shifts/reliability bugs, (4) pricing/token spikes/rate limits, (5) developer frustrations/migrations/positive reactions, (6) industry drama/leadership/safety/legal disputes, (7) substantive open-source tools/demos, (8) emerging research & major follow-ups.
- **5 Noise Exclusions (`grok_noise_exclusions`):** Self-promo/SaaS wrapper ads/waitlists; low-value cinematic demos without technical substance; unsubstantiated hype without artifacts/benchmarks; repetitive hot-takes/quote-tweets echoing one viral post without new facts; posts outside the exact rolling UTC window.
- **Anti-Verbatim & Corroboration Instructions:** Prompts forbid verbatim tweet copying, prohibit inventing URLs, and require setting `are_x_refs_independent: true` **only** when `>= 2` distinct accounts report independent testing/observation (otherwise `false` + naming `origin_claim_handle`).

#### Cost Controls & Real-World Caveats
- **Pre-Call Reservation:** `Check Config & Reserve Budget` calls `dispatcher.reserve_provider_budget('xai', ..., 0.60, 10)` using Postgres `pg_advisory_xact_lock`, enforcing single-flight concurrency, the `$10/mo` `grok_monthly_budget_usd` sub-cap, and the `$30/mo` overall `monthly_budget_usd` cap before calling xAI.
- **Exact Tick Accounting:** `Normalize & Reconcile Results` extracts exact `usage.cost_in_usd_ticks / 1e10` for each of Pass A, Pass B, and Web Discovery (`is_estimated: false`, `rate_version: 'xai-ticks-exact'`) and reconciles the reservation (`RELEASED` only if `FAILED` and `$0` spent; otherwise `RECONCILED`).
- **Important Cost Caveat (Verified Live):** xAI's `max_turns` caps agentic tool turns, **not** parallel tool calls or retrieved X posts within a turn. In live 168h run `#26`, Pass A executed `14 x_search_calls` and fetched `85 x_posts_fetched` in 2 turns, costing `$0.4738` for Pass A alone and `$0.7233` total—exceeding both the `$0.15–$0.25` target and the `$0.60` conservative reserve!

#### Lead Auditing, Primary-Source Discovery, Verification & Isolation Pipeline
1. **Deterministic X Audit (`Audit X Leads & Plan Web Discovery`):**
   - Verifies every cited `x_refs` status ID exists in xAI API `citations`/`annotations` (rejects ungrounded hallucinations).
   - Decodes the X Snowflake status ID (`Number((BigInt(id) >> 22n) + 1288834974657n)`) into exact UTC milliseconds and enforces `[window_start, window_end + 5m]` (eliminating `from_date`/`to_date` day-boundary spillover).
   - Classifies each lead's X credibility: `rejected_ungrounded`, `rejected_out_of_window`, `corroborated_social` (`>=2` distinct in-window handles + `are_x_refs_independent = true`), `single_origin_amplified` (`>=2` handles, not independent), or `single_source_social`.
   - Merges overlapping Pass A + Pass B leads (shared status ID, shared candidate URL, or Jaccard headline/product token similarity `>= 0.45`).
   - Checks overlap against existing `dispatcher.news_events` (URL match or Jaccard `>= 0.55`) to avoid redundant `web_search` spend—**except** for follow-up signal types (`independent_benchmark`, `regression_or_bug`, `pricing_or_limits`, `controversy_drama`) so evolving stories are not suppressed.
2. **Selective Non-X Web Discovery (`Call Selective Web Discovery`):**
   - Selects up to `grok_web_discovery_max_leads` (`5`) uncovered leads lacking a non-X `primary_urls` link, prioritized by Pass A presence (+3), `corroborated_social` (+3), and follow-up signal type (+2).
   - Sends **only clean entity/topic metadata** (`lead_id`, `topic`, `companies`, `product`, `signal_type`, `keywords` — **zero raw X text**) to `grok-4.20-0309-non-reasoning` with `web_search` (`excluded_domains: ["x.com", "twitter.com"]`).
3. **Independent Non-X HTTP Retrieval (`Prepare Candidate URL Fetches` → `Fetch Candidate Web Page`):**
   - Canonicalizes and SSRF-checks up to `15` unique non-X candidate URLs (rejects `x.com`, `twitter.com`, `t.co`, private IPs, internal hostnames).
   - Independently fetches each page via HTTP GET (no credentials), extracts `<title>`/`og:title`, meta description, published timestamp (`article:published_time` / `<time datetime>` / `"datePublished"`), and strips HTML from the first 80KB down to a **2,800-character** plain-text excerpt.
   - Rejects non-2xx responses, bot walls/login gates (`Just a moment`, `Attention Required`, `403 Forbidden`, `Robot or human`, empty pages).
   - Classifies domain credibility deterministically (`BENCH_HOSTS` → `independent_benchmark`, `OFFICIAL_HOSTS` → `official_primary`, `RESEARCH_HOSTS` → `independent_research`, everything else → `credible_secondary_journalism`) and flags generic paths (`/`, `/models`, `/model-api`, `/pricing`, `/blog`, `/news`, etc.) via `is_generic_landing_page: true`.
4. **Physical Data-Rights Firewall (`social_leads_restricted`):**
   - Leads that lack a verified non-X fetched page (and aren't already covered by official RSS) are handled strictly by corroboration tier:
     - `corroborated_social` (`>=2` distinct handles): written **only** to `dispatcher.social_leads_restricted` with a strict `24h` TTL, topic label, handle count, caveats, and up to 4 X ref URLs (no verbatim tweet bodies). Surfaced **only** in the clearly labeled private Telegram `View sources` radar footer. **Never queried by Gemini or `02 - Draft Pipeline`; human approval cannot promote it.**
     - `single_origin_amplified`, `single_source_social`, `rejected_out_of_window`, `rejected_ungrounded`: **quarantined** (counted in `coverage_summary.quarantined`, never persisted to `news_events` or `social_leads_restricted`).
5. **Independent Verification & Editorial Promotion (`Verify Claims & Rank (Gemini)`):**
   - Passes **only** independently fetched non-X web page excerpts (`UNTRUSTED_FETCHED_WEB_PAGES`) + `existing_events` to non-grounded `gemini-3.8-flash` (`builtInTools: {}`, `temperature: 0.2`, `thinkingBudget: 1024`).
   - Verified events (`confirmed` or `credible_report`, `rights_status = 'permitted_primary'`) are upserted into `dispatcher.news_events` (setting `discovery_provider = 'grok_social'`, or `'combined'` when enriching an existing official event) and `dispatcher.evidence`, making them eligible for `02 - Draft Pipeline`.
6. **Overlap Reuse & Scheduling Behavior (`06`):**
   - `06 - Editorial Scheduler` checks `isResearchRunReusable`: a prior `SUCCESS` or `PARTIAL` run is reused only if finished within `research_reuse_ttl_minutes` (`90m`) **AND** its `[window_start, window_end]` actually covers `[requiredStart, requiredEnd]` (±15m tolerance).
   - When Monday `08:30 ET` General runs within 2h of Monday `09:00 ET` Battle Labs, `computeRequiredResearchCoverage` upgrades that single Grok lookback to **`178h`** (not naive `168h`, which missed the first 8.5h of previous Monday `00:00–08:30 ET`), enabling 100% reuse by Battle Labs 30 minutes later. Downtime catch-up can expand Grok up to `240h` (`01b` clamp raised to `240h` in M5 preflight) and Official up to `336h`.

---

### 4.3 Verification Architecture, Experiments & Measured Metrics

#### Why Gemini Search Grounding Is Disabled (ADR-004)
Gemini Developer API Additional Terms (effective March 23, 2026) restrict Grounding with Google Search outputs to direct display to the submitting end user alongside Search Suggestions, prohibiting automated caching, database storage, extraction of grounded links as crawling seeds, or syndication into rewritten X posts. Therefore `GEMINI_SEARCH_AUTOMATION_ENABLED=false` and every Gemini node explicitly sets `builtInTools: {}`. Gemini Flash **verifies, deduplicates, clusters, and scores** independently retrieved non-X content; it **discovers zero external web pages**.

#### Evidence Hierarchy & Orthogonal Classifications (Migration `005`)
Every event in `dispatcher.news_events` separates four independent dimensions:
1. **`verification_status`:** `confirmed` (official primary, independent benchmark, independent research, verified direct statement), `credible_report` (credible secondary journalism), `attributed_anecdote`, `unverified`, `disputed`, `retracted`. *(Live editorial drafting & publishing accept only `confirmed` and `credible_report`.)*
2. **`source_credibility`:** `official_primary`, `independent_research`, `independent_benchmark`, `credible_secondary_journalism`, `direct_public_statement`, `independent_social_observation`, `repeated_amplified_claim`, `unverified_rumor`.
3. **`rights_status` / `evidence_rights_tier`:** `permitted_primary` / `public_factual_primary`, `public_factual_secondary`, `licensed_reuse`, `x_derived_restricted` (blocked from drafting/live publish), `fixture_only` (blocked from non-dry-run), `blocked`.
4. **Editorial Scores & Clustering:** `general_score` (0–100), `battle_score` (0–100), `score_reasons` JSONB, and `story_cluster_key` (merges identical announcements under the same `event_key` while keeping genuinely new follow-up developments—like an independent benchmark or regression report—as distinct `event_key`s sharing one `story_cluster_key`).

#### Previous Research Experiments (`M3B.2`)
`scripts/grok-eval-3b2.mjs` ran an isolated offline evaluation comparing `grok-4.20-0309-reasoning` vs. `grok-4.20-0309-non-reasoning` across Pass A and Pass B plus experimental batched `web_search` on unverified leads. Key outcome: pairing `non-reasoning` for Pass A (structured 20-handle scan) and `web_search` with `reasoning` for Pass B (broader exploratory filtering) gave the best cost/discovery trade-off, while revealing that HTTP-200 + lexical overlap alone is insufficient (e.g., generic `/model-api` page mentioning `GLM-5.3` falsely looked valid for a `GLM-5.4` claim), leading directly to the generic landing-page guard and Gemini claim-substantiation layer in `01b`.

#### Representative Measured Research Runs (Verified from `dispatcher.workflow_runs`)

| Run ID | Workflow | Status | Window | Latency | Fetched / Calls | Verified Outcomes | Quarantined / Skipped | Measured Cost |
|---:|---|---|---|---:|---|---|---|---|
| `#8` | `01` Official | `SUCCESS` | 168h | 30.3s | 15/15 `200`, 259 scanned, 35 new | **10 events**, 12 evidence | 16 low-signal skipped | `$0.0194` (Gemini) |
| `#11` | `01` Official | `SUCCESS` | 168h | 1.8s | 3 `200`, 12 `304`, 0 new | 0 events | 0 (LLM skipped) | **`$0.0000`** |
| `#15` | `01` Official | `SUCCESS` | 168h | 7.2s | 6 `200`, 9 `304`, 8 new | 0 events | 8 low-signal skipped | `$0.0035` |
| `#22` | `01` Official | `SUCCESS` | 168h | 6.3s | 5 `200`, 10 `304`, 5 new | 0 events | 5 low-signal skipped | `$0.0029` |
| `#25` | `01` Official | `SUCCESS` | 168h | 21.0s | 7 `200`, 8 `304`, 10 new | **6 events**, 6 evidence | 4 low-signal skipped | `$0.0103` |
| `#17` | `01b` Grok | `SUCCESS` | 48h | 74.5s | PA: 3 calls/22 posts; PB: 2/18; Web: 8 calls; 9 pages OK / 6 failed | **4 events**, 4 evidence | 7 single-source; 5 pages skipped by verifier | `$0.3570` (`$0.3396` xAI + `$0.0175` Gem) |
| `#18` | `01b` Grok | `SUCCESS` | 168h | 83.4s | PA: 7 calls/38 posts; PB: 5/22; Web: 9 calls; 11 pages OK / 2 failed | **3 events**, 4 evidence | 6 single-source; 7 pages skipped by verifier | `$0.4564` (`$0.4399` xAI + `$0.0165` Gem) |
| `#23` | `01b` Grok | `PARTIAL` | 48h | 76.8s | PA: 8 calls/42 posts (OK); **PB: 4/28 (JSON FAIL)**; Web: 0; 4 pages OK / 2 failed | **1 event**, 1 evidence | 2 single-source; 3 pages skipped | `$0.4366` (`$0.4288` xAI + `$0.0078` Gem) |
| `#26` | `01b` Grok | `PARTIAL` | 168h | 137.1s | **PA: 14 calls/85 posts (JSON FAIL!)**; PB: 3/23 (OK); Web: 8 calls; 10 pages OK / 2 failed | **3 events**, 5 evidence | 1 single-source; 5 pages skipped | `$0.7233` (`$0.7062` xAI + `$0.0171` Gem) |

**Current Corpus Provenance (`dispatcher.news_events`, 25 real non-fixture events):**
- `official_feeds` (`confirmed` / `official_primary`): **16 events** (64%)
- `grok_social` (`confirmed` / `independent_benchmark` or `official_primary`): **4 events** (16%)
- `grok_social` (`credible_report` / `credible_secondary_journalism`): **2 events** (8%)
- `combined` (`confirmed` / `official_primary` — enriched across providers/primary resolution): **3 events** (12%)
- Synthetic fixtures (`is_fixture = true`, `fixture_only`): **5 events** (strictly isolated from live mode)

#### Concrete Discovery Failure Examples (Logged for Independent Review)
During M5 pre-launch editorial review on 2026-12-02, two flagship stories revealed a concrete **secondary-before-primary discovery limitation**:
1. **`anthropic-delays-next-model-pretraining`:** Surfaced by `01b` (`grok-web-discovery`) via secondary journalism (`https://techcrunch.com/2026/11/30/anthropic-delays-its-next-ai-model-as-amodei-calls-for-laws-to-slow-the-frontier`, `credible_secondary_journalism`), even though Dario Amodei's canonical first-party essay existed at `https://darioamodei.com/post/we-must-pace-the-frontier-part-2`. Root causes: `darioamodei.com` is not in `config/sources.json`, Pass A/B did not extract the direct essay link, and `web_search` returned TechCrunch first without primary-source link-following from the article.
2. **`hugging-face-fall-2026-state-of-open-source-report`:** Surfaced by `01b` (`grok-web-discovery`) via a minor secondary site (`https://aiholics.com/hugging-face-state-of-open-source-fall-2026`), even though the canonical primary report existed at `https://huggingface.co/blog/huggingface/state-of-os-hf-fall-2026` **and** `huggingface-blog` (`https://huggingface.co/blog/feed.xml`) was enabled in `01`. Root causes: Hugging Face's org-scoped `/blog/huggingface/...` article did not appear in the RSS items ingested by `01`, and `grok-web-discovery` returned an aggregator/secondary blog instead of prioritizing canonical `huggingface.co` domain search or following outbound links in the secondary article.

*(In the live DB, both canonical primary URLs were manually verified and attached during M5 review, upgrading both events to `discovery_provider = 'combined'` / `confirmed` / `official_primary`—but the automated pipeline does not yet perform outbound primary-source link-following or domain-targeted primary lookup.)*

#### Known Discovery & Verification Failure Modes (Verified vs. Assumptions)

| Category | Verified Findings (Observed in Live Telemetry / Code) | Unverified Assumptions / Open Questions for Review |
|---|---|---|
| **Grok JSON Output Reliability** | **Verified Bug:** In 2 of 4 live `01b` runs (`#23` Pass B, `#26` Pass A), `JSON.parse()` failed with `Unexpected non-whitespace character after JSON` because `cleaned.slice(firstBrace, lastBrace + 1)` breaks if Grok emits trailing prose containing `}` or two JSON blocks—silently dropping that pass's leads after paying `$0.19–$0.47`. | Whether xAI `/v1/responses` supports strict `text.format` JSON Schema alongside `x_search` without degrading tool use, or whether a balanced-brace JSON extractor + repair parser fully eliminates failures. |
| **Grok Cost Variance** | **Verified Risk:** `max_turns` does not cap parallel `x_search_calls` or `x_posts_fetched`. Run `#26` (168h) cost `$0.7233` (85 posts in Pass A alone), exceeding the `$0.60` reserve and far above the `$0.15–$0.25` target. | Steady-state average cost over a full 30-day pilot once Pass A/B prompts or lookback caps are tuned; whether `$10/mo` Grok sub-cap is tight if 168h runs average `$0.50–$0.70`. |
| **Primary-Source Resolution** | **Verified Gap:** Secondary coverage (`techcrunch.com`, `aiholics.com`) beat canonical primary pages (`darioamodei.com`, `huggingface.co/blog/huggingface/...`). Also `classifyUrl()` defaults **any unknown non-X domain** to `credible_secondary_journalism` (no domain allowlist/reputation blocklist for low-quality scraper blogs!). | How much precision/recall improves by adding (a) outbound primary-link extraction from fetched secondary HTML, (b) `site:` primary-domain search hints in `web_search`, and (c) an explicit credible-media allowlist / low-quality domain blocklist. |
| **Fetch Failures & Truncation** | **Verified:** 2–6 candidate web URLs fail per `01b` run (HTTP errors, bot walls, JS-only pages). HTML stripping reads first 80KB and truncates to `2,800` chars—potentially clipping benchmarks or dates lower in long posts. | Whether selective headless-free alternatives (e.g., arXiv API, GitHub API, RSS/Atom autodiscovery, or larger 6–8KB cleaned excerpts) materially reduce missed verifications. |
| **Lab Coverage Balance** | **Verified:** Zero verified Meta or Grok events entered `news_events` during Nov 25–Dec 2, 2026 (`01` + `01b`). | Unverified whether Meta/xAI simply had a quiet news week or whether watchlist/feed coverage under-samples them. |
| **Verification Accuracy** | **Verified:** Gemini verifier caught stale/irrelevant pages (skipping 3–7 fetched pages per `01b` run) and preserved orthogonal credibility labels. | Recall/false-negative rate of Gemini's verifier skips has not been systematically audited across multiple weeks. |

---

## 5. Editorial Models & Evaluation History

Full raw outputs and detailed rubrics live in the existing authoritative evaluation reports:
- Blind Evaluation Packet (28 drafts, rubric): [`docs/evaluations/M4.1_EDITORIAL_BLIND_EVALUATION.md`](evaluations/M4.1_EDITORIAL_BLIND_EVALUATION.md)
- M4.1 Unmasked Mapping & Technical Metrics: [`docs/evaluations/M4.1_MODEL_RESULTS.md`](evaluations/M4.1_MODEL_RESULTS.md)
- M4.2 Focused Opus vs. Sonnet Optimization & Live Telegram Validation: [`docs/evaluations/M4.2_EDITORIAL_VALIDATION.md`](evaluations/M4.2_EDITORIAL_VALIDATION.md)
- Frozen Datasets & Raw JSON Artifacts: [`tests/evaluations/README.md`](../tests/evaluations/README.md), [`tests/evaluations/m4.1/`](../tests/evaluations/m4.1/), [`tests/evaluations/m4.2/`](../tests/evaluations/m4.2/)

### 5.1 M4.1 Seven-Model Blind Evaluation Summary
- **Methodology:** Offline isolated runner (`scripts/m41-editorial-eval.mjs`), zero production impact, identical frozen prompts (`general-writer-m4.1`, `battle-writer-m4.1`), zero search tools, strict JSON Schema, `max_tokens = 8192`, matched low-effort reasoning settings across 4 frozen verified non-X datasets (`G1`, `G2`, `B1`, `B2` = 28 drafts total; `$1.4688` total spend). Independently blind-judged across ChatGPT, Claude, and Gemini using a 6-criterion weighted rubric (Voice 25%, Interest 20%, Selection 20%, Readability 15%, Format 10%, Insight 10%) gated by mandatory factual-accuracy pass/fail.
- **Limitations:** Single-week real corpus (16 events across Nov 25–Dec 2, 2026), zero Meta/Grok events, initial drafts only (revisions evaluated in M4.2), and unavoidable provider inference differences (Claude 5.5, Gemini 4, and GPT-6.2 Sol reject/omit `temperature`).

| Blind ID | Model (`API ID`) | Pricing (In/Out per 1M) | QA 1st-Pass | Avg Latency | Avg Cost / Draft | Consolidated Blind Score | Key Takeaway |
|---|---|---|---:|---:|---:|---:|---|
| **Model B** | **Claude Opus 5.5** (`claude-opus-5-5`) | \$4.00 / \$20.00 | 4/4 | 14.4s | \$0.0847 | **30 pts (#1)** | Best human X voice, narrative flow, sharp hooks/closers, 4/4 proactive `coverage_warnings`. Dominated General (17–6). |
| **Model F** | **Claude Sonnet 5.5** (`claude-sonnet-5-5`) | \$2.00 / \$10.00 | 4/4 | **9.9s** | \$0.0408 | **20 pts (#2)** | Fastest, half the cost of Opus, tightest epistemic restraint (4/4 `coverage_warnings`), edged Battle Labs (14–13). |
| **Model G** | **GPT-6.2 Sol** (`gpt-6.2-sol`) | \$2.00 / \$10.00 | 4/4 | 17.0s | \$0.0242 | 10 pts (#3) | Natural anti-slop prose; overly literal `"last 48 hours"` filtering dropped `G2`'s top story; eliminated to avoid 3rd editorial provider. |
| **Model C** | Gemini 4 Neon (`gemini-4-neon`) | \$3.00 / \$15.00 | 4/4 | 28.8s | \$0.0796 | 5 pts (#4) | Good voice/grounding, slowest (1.9K–3.3K thinking tokens at `LOW`), 0/4 `coverage_warnings`. |
| **Model A** | Gemini 4 Carbon (`gemini-4-carbon`) | \$4.00 / \$20.00 | 4/4 | 22.1s | \$0.0627 | 4 pts (#5) | Readable, but light causal overreach on `B2`, omitted `"ByteDance"`, 0/4 `coverage_warnings`. |
| **Model E** | Gemini 4 Argon (`gemini-4-argon`) | \$4.00 / \$20.00 | 4/4 | 22.7s | \$0.0648 | 3 pts (#6) | Longest outputs (1,539 avg chars), included minor CLI/infra noise, 0/4 `coverage_warnings`. |
| **Model D** | Gemini 3.8 Flash (`gemini-3.8-flash`) | \$0.75 / \$3.75 | 4/4 | 20.5s | \$0.0105 | 0 pts (#7) | Leaked banned AI-slop phrases, dropped `"reportedly"` on TechCrunch leak. Replaced as writer; retained as cheap research verifier. |

### 5.2 Why Option B Was Selected (ADR-010)
In M4.2, upgraded style rules (`v2.0`) and prompts (`v3.0`/`v2.0`) eliminated M4.1's light AWS extrapolation and spec-dump openings (**14/14 first-pass QA PASS** on Opus vs. Sonnet across 4 drafts + 5 revision cases `R1–R5`):
- **Claude Opus 5.5 for Initial Drafts (`general` & `battle_labs`):** Delivered the strongest publication-facing hooks, cross-story weaving (connecting Amazon Ergo and StepFun Step 5 into one arc), and independent media voice (~16s, ~\$0.10/draft).
- **Claude Sonnet 5.5 for Telegram Interactive Revisions:** Delivered **1.85× faster** chat replies (`8.8s` vs. `16.3s`), **56% lower revision cost** (`$0.047` vs. `$0.107`), **10/10** revision checks (hitting `<1,050` char cap cleanly at `907` chars where Opus overshot to `1,179`), 100% verbatim preservation of untouched stories, and 100% refusal on fabricated facts (`R4`), all under a **single Anthropic credential/billing surface**.
- **Cross-Model Handoff Validated Live:** Verified on Telegram (`#15 v1 Opus → v2 Sonnet → v3 Sonnet` and `#24 v1 Opus → v2/v3 Sonnet`): Sonnet preserved Opus's voice, untouched stories, and grounding cleanly across multi-turn edits.

### 5.3 Current Production Inference Settings, Routing Keys & Prompts
- **API Endpoint:** `POST https://api.anthropic.com/v1/messages` (`anthropic-version: 2023-06-01`, `max_tokens: 8192`, `thinking: { type: "adaptive" }`, `output_config: { effort: "low", format: { type: "json_schema", schema: ... } }`, no `temperature` parameter).
- **Live `dispatcher.runtime_config` Keys (Zero-Deploy Reconfiguration):**
  - `editor_provider`: `"anthropic"`
  - `editorial_model_general`: `"claude-opus-5-5"`
  - `editorial_model_battle_labs`: `"claude-opus-5-5"`
  - `editorial_model_revision`: `"claude-sonnet-5-5"`
  - `editorial_effort`: `"low"` (`low` | `medium` | `high`)
  - `editorial_prompt_profile`: `"v3_anthropic"`
- **Active Prompt Versions (Style Guide v3.0 — Emoji-Free, Mirrored in `02`):**
  - [`prompts/general-writer.md`](../prompts/general-writer.md) (`general-writer:3.1.0`)
  - [`prompts/battle-writer.md`](../prompts/battle-writer.md) (`battle-writer:3.1.0`)
  - [`prompts/revision.md`](../prompts/revision.md) (`revision:2.1.0`)

### 5.4 Programmatic QA, Bounded Corrective Retry & Fail-Closed Recovery
Implemented in `02 - Draft Pipeline` and unit-tested in [`scripts/lib/qa-validator.mjs`](../scripts/lib/qa-validator.mjs):
1. **Deterministic QA Gate:** Verifies schema, valid window, `>=1` event/claim, every `event_id` in eligible set, every `claim_id` mapped to supplied permitted `evidence_ids`, zero URLs in body (unless `allow_links_in_body=true`), zero fixture/restricted events in non-fixture mode, zero prompt-injection residue, `<= 2,500` weighted X chars, and **programmatic editor character-limit enforcement** (`parseRequestedCharLimit()` parses `"under 1,050 chars"` → `<= 1049`, `"max 1,200 chars"` → `<= 1200`, injects exact `current_weighted_chars` + required reduction delta into the prompt, and fails QA on overshoot).
2. **1 Bounded QA Corrective Retry:** On retry-eligible QA failure (and only if remaining monthly budget permits), `02` sends Attempt 1's exact QA errors and weighted-character overshoot back to Claude for **at most 1 retry** (`Attempt 2 of 2`), logging both attempts to `usage_ledger` and reconciling combined cost. Live-verified self-healing on `#18 v2` and `#18 v3`.
3. **Fail-Closed Failed-Revision Recovery:** If QA still fails (or budget blocks retry), `02` persists the immutable failed `draft_versions` row (`qa_passed = false`, `drafts.status = 'DRAFT'`), invalidates all stale tokens, issues **ZERO `approve` token**, and sends recovery buttons: `✏️ Retry feedback` (always revises from the latest `qa_passed = true` version, never broken text), `♻️ Restore vN` (calls `dispatcher.restore_last_valid_draft_version` creating a brand-new immutable version requiring fresh human approval), and `❌ Reject draft`.

---

## 6. Security, Governance & Publishing Safeguards

| Safeguard | Mechanism & Enforcement Layer | Current Status & Caveats |
|---|---|---|
| **Credential Storage & Env Isolation** | Secrets stored in n8n's encrypted Credential Store (`N8N_ENCRYPTION_KEY` in gitignored `.env`). `N8N_BLOCK_ENV_ACCESS_IN_NODE=true` prevents Code/expression nodes from reading host env vars. `scripts/secret-scan.mjs` scans all tracked/unignored files for 9 secret patterns. | **Active.** 6 n8n credentials configured (`Supabase Dispatcher Postgres`, `Anthropic Dispatcher API`, `xAi Grok Dispatcher API`, `Telegram Dispatcher Bot`, `X Dispatcher OAuth2`, `Gemini Dispatcher API`). Owner must keep `N8N_ENCRYPTION_KEY` backed up separately. |
| **Least-Privilege DB & RLS** | Private `dispatcher` schema revoked from `public`/`anon`/`authenticated`; RLS enabled on **17/17** tables (`dispatcher_app_access`); `SECURITY INVOKER` RPCs; append-only grants on immutable audit tables; 0 Supabase Security Advisor lints. | **Partial Gap (Pre-Prod Blocker):** `dispatcher_app` role exists, but dedicated login role `dispatcher_n8n` (Option A in `docs/SETUP.md`) has **not** yet been created—n8n currently connects via fallback `postgres` pooler user. Create `dispatcher_n8n` before M7 production. |
| **SSRF Protection** | `http`/`https` only; blocks `localhost`, `.local`, `.internal`, cloud metadata (`169.254.169.254`, `metadata.google.internal`), RFC1918, CGNAT, numeric IP literals, IPv6 loopback/ULA/link-local, and `x.com`/`twitter.com`/`t.co` for non-X evidence. | **Active (Caveat):** `src/grok-research-utils.mjs` resolves DNS and validates every redirect hop manually, whereas n8n's `HTTP Request` node in `01`/`01b` validates the initial URL string only (`followRedirects: true`) and does not guard against DNS rebinding or private-IP redirect hops (see §9). |
| **Research Data-Rights Firewall** | Physical table `dispatcher.social_leads_restricted` (24h strict TTL, hourly purge in `05`, no verbatim X bodies). Never queried by `02` or Gemini. `approve_draft_version` and `claim_publish_job` block any live draft referencing `x_derived_restricted`, `fixture_only`, `blocked`, or non-`confirmed`/`credible_report` events. | **Active & DB-Enforced.** `0` rows currently in `social_leads_restricted`. |
| **Provider Retention Restrictions** | Gemini `builtInTools: {}` (`GEMINI_SEARCH_AUTOMATION_ENABLED=false`); xAI `store: false` on every call; n8n `EXECUTIONS_DATA_SAVE_ON_SUCCESS=none`, `EXECUTIONS_DATA_SAVE_ON_ERROR=none`, `EXECUTIONS_DATA_SAVE_MANUAL_EXECUTIONS=false`, and per-workflow `saveManualExecutions: false` / `saveExecutionProgress: false`. | **Active.** Trade-off: n8n UI execution history shows metadata/no payload history; rely on `dispatcher.workflow_runs` & `usage_ledger` for diagnostics. |
| **Factual Grounding & Prompt Injection** | External text wrapped in `<UNTRUSTED_*>` tags; deterministic QA enforces `claim_map` referential integrity against supplied permitted evidence, blocks body URLs, and rejects prompt-injection patterns. | **Active.** |
| **Immutable Audit Trail & Payload Hashing** | `dispatcher.prevent_mutation()` triggers block `UPDATE`/`DELETE` on `draft_versions`, `approvals`, and `published_posts`. Canonical recursive key-sorted JSON (`series`, `mode`, `destination_account`, `text`, `parts`, `links`) SHA-256 hashed in `02`, stored on version/approval/job, verified across all 3 tables in `claim_publish_job`, and re-hashed pre-send in `04`. | **Active & DB-Enforced.** |
| **Version-Specific Approval Tokens & Auth** | `03` authenticates strict numeric `user_id` AND `chat_id` from `runtime_config` (never trusts usernames). Callback buttons use 24-char opaque hex nonces (`telegram_action_tokens`, <64B), single-use (`consumed_at`), 24h TTL, invalidated atomically whenever a new draft version is created. | **Active.** |
| **Human Approval & Mode/Account Isolation** | LLMs hold zero X credentials or publish tools. `approve_draft_version` (migration `008`) requires `p_publish_mode = payload->>'mode'` and `destination_account` match—so a draft generated/previewed in `dry_run` mode can **never** be approved into a live publish. | **Active & DB-Enforced.** |
| **Independent Kill Switches** | `dry_run = true`, `publishing_enabled = false`, `publish_mode = "dry_run"` stored in `dispatcher.runtime_config` and checked inside BOTH Postgres RPCs (`approve_draft_version`, `claim_publish_job`) and `04 - Safe Publisher`. | **Active (Live Publishing DISABLED).** |
| **Duplicate Publication Prevention** | Partial unique indexes `drafts_active_window_uidx`, `publish_jobs_one_active_per_draft_uidx`, `published_posts_real_x_post_id_uidx`; unique `idempotency_key`; `FOR UPDATE SKIP LOCKED` in `claim_publish_job`; `NOT EXISTS` check against non-dry-run `published_posts`. | **Active & DB-Enforced.** |
| **`PUBLISH_UNKNOWN` Reconciliation** | `04` classifies `200`/`201` + valid Snowflake ID → `PUBLISHED`; definitive `400/401/402/403/404/422/429` → `FAILED` (releases budget); `5xx`/timeout/network error/missing ID → `PUBLISH_UNKNOWN` (**never blind auto-retried**). `05` converts expired live `CLAIMED` leases to `PUBLISH_UNKNOWN` and alerts hourly. Owner reconciles via `/reconcile <job_id>` (read-only `GET /2/users/:id/tweets` matching exact `note_tweet.text`), `/reconcile <job_id> fail`, or `/reconcile <job_id> manual <x_post_id>`. | **Active & Unit/Pre-Live Tested** (verified on job `#7`). |
| **Budget Controls & Concurrency Locks** | Advisory-locked `reserve_provider_budget` enforces single-flight per provider (`xai`, `anthropic`, `x`), `monthly_budget_usd` (`$30`), `grok_monthly_budget_usd` (`$10`), and `x_monthly_budget_usd` (`$10` live; `008` default `$5`). `05` sends daily-throttled `budget_warn_usd` (`$15`) alerts. | **Active.** |

---

## 7. Current Runtime State — Critical (Verified 2026-12-03 ~11:35 ET / 16:35 UTC)

### 7.1 Local Infrastructure Health
- **Docker Container `ai-dispatcher-n8n`:** `docker.n8n.io/n8nio/n8n:3.4.1`, **Up 30 hours (healthy)** on `127.0.0.1:5679->5678/tcp`.
- **Unrelated Container `signalpulse-n8n`:** Up 30 hours on `5678` — **untouched**.
- **Local Telegram Poller:** `node scripts/telegram-poller.mjs` is currently **running** (`PID 20808`, parent `cmd.exe` `PID 20812`), forwarding `@TheAIDispatcher` bot updates to `http://127.0.0.1:5679/webhook/telegram-inbound`.

### 7.2 Active n8n Workflows & Live Published Versions

| Workflow | Live ID | Active | Latest Published Version ID | Last Updated (UTC) | Latest Version Note |
|---|---|---:|---|---|---|
| `01 - Research Engine` | `JaTcfgibr1DbEqUj` | `true` | `d241cc3c-0a0e-4d20-a0ec-273d2a26a975` | `2026-12-02T04:45:25Z` | 01 Retention Hardening |
| `01b - Grok Social Intelligence` | `IHYo3JGz8RuC5oOt` | `true` | `00d8578a-4e9c-40b8-b885-1a30d59fb696` | `2026-12-02T17:06:54Z` | M5 Preflight: 240h max window |
| `02 - Draft Pipeline` | `6j8cPRyRH0bdslpQ` | `true` | `81433920-a1ac-476b-b616-ad3c0dadaed1` | `2026-12-02T18:23:04Z` | Editorial style v3.0 prompts (`3.1.0`/`2.1.0`) |
| `03 - Telegram Editorial Assistant` | `o07X772lwyniN6U3` | `true` | `366e2436-4279-4f55-b50c-4339a3e4efd9` | `2026-12-02T17:36:19Z` | M5 `/xstatus` & `/reconcile` |
| `04 - Safe Publisher` | `n9vSyGMDbR2iXbUX` | `true` | `c50aca38-3bf6-4909-ba9f-9e6eedeabed9` | `2026-12-02T17:41:23Z` | M5 Safe Publisher v3 (reconcile audit log) |
| `05 - Errors and Maintenance` | `FzKLSLtWgubsRPU3` | `true` | `512a20b0-5f2e-4fd5-b437-9c017c1e6d2a` | `2026-12-02T16:09:39Z` | M4.3 maintenance recovery & alerts |
| `06 - Editorial Scheduler` | `GXgNBwxeOikBdcGa` | `true` | `3b748eb6-d6f4-4baf-8c5b-972969c37a5f` | `2026-12-02T17:07:02Z` | M5 Preflight: window-aware reuse |
| `My workflow` *(scratch)* | `bk3TJzbOABysj7Uz` | `false` | — | `2026-12-02T17:23:44Z` | Unused UI scratch workflow (safe to delete) |

### 7.3 Database State, Migrations & Configuration
- **Live Objects:** 17 tables (all RLS enabled), 0 Supabase Security Advisor lints, 0 active `budget_reservations`, 0 rows in `social_leads_restricted`, 30 `news_events` (25 real + 5 fixtures), 40 `evidence`, 83 `source_items`, 20 `drafts`, 31 `draft_versions`, 6 `approvals`, 6 `publish_jobs`, 4 `published_posts` (all `dry_run`, **0 live X posts**).
- **Migration Tracking Discrepancy (Non-Breaking):** All 8 SQL migrations (`001`–`008`) are applied live in Postgres (verified via columns, config keys, and RPCs), but `supabase_migrations.schema_migrations` lists only 6 versions (`001`, `002`, `003`, `004`, `005`, `008`) because `006` and `007` were executed directly via SQL rather than `apply_migration`. Do **not** blindly re-run `006`/`007` without checking idempotency (`006` upserts `runtime_config`; `007` uses `IF NOT EXISTS` / `CREATE OR REPLACE`).
- **Stale Function Overload (Minor):** `dispatcher.complete_series_schedule_run` has both an older 6-argument overload and the current 7-argument overload (`p_backoff_minutes`). Safe to drop the 6-arg overload in a cleanup migration.
- **Key `dispatcher.runtime_config` Values Verified Live:**
  - `environment = "development"`
  - `dry_run = true`, `publishing_enabled = false`, `publish_mode = "dry_run"`, `allow_links_in_body = false`
  - `scheduling_enabled = false`, `schedule_general_enabled = false`, `schedule_battle_labs_enabled = false`
  - `editor_provider = "anthropic"`, `editorial_model_general = "claude-opus-5-5"`, `editorial_model_battle_labs = "claude-opus-5-5"`, `editorial_model_revision = "claude-sonnet-5-5"`, `editorial_effort = "low"`, `editorial_prompt_profile = "v3_anthropic"`
  - `gemini_model = "gemini-3.8-flash"`, `grok_research_enabled = true`, `grok_web_discovery_enabled = true`
  - `monthly_budget_usd = 30`, `budget_warn_usd = 15`, `grok_monthly_budget_usd = 10`, `x_monthly_budget_usd = 10` *(note: `008` seeded `5.00`, later updated live to `10` to match the \$10 prepaid credit balance)*
  - `telegram_allowed_user_id` & `telegram_chat_id`: `<configured>`
  - `x_account_handle = "@TheAIDispatcher"`, `x_expected_user_id = "2122420274880466944"`, `x_account_subscription_type = "Premium"`, `x_verified_type = "blue"`, `x_long_form_verified = true`, `x_max_post_chars = 25000`

### 7.4 Scheduling Status & Next Windows
- **Global & Per-Series Scheduling:** **PAUSED** via `runtime_config` (`scheduling_enabled=false`, `schedule_general_enabled=false`, `schedule_battle_labs_enabled=false`). Note that `dispatcher.series_schedules.enabled` remains `true` for both rows; `06 - Editorial Scheduler` evaluates `scheduling_enabled` first and skips all scheduled drafting and idle feed polling while `false`.
- **Next Recorded Due Slots in `dispatcher.series_schedules` (Inactive While Paused):**
  - `general` (*In Case You Missed AI*): `2026-12-04T13:30:00Z` (**Fri 2026-12-04 08:30 EST**; `coverage_watermark`: `2026-12-01T13:30:00Z`)
  - `battle_labs` (*AI Battle Labs*): `2026-12-07T14:00:00Z` (**Mon 2026-12-07 09:00 EST**; `coverage_watermark`: `2026-11-30T05:00:00Z`)
  - *(Note: If scheduling stays paused past Fri Dec 4, resuming later will trigger single-window catch-up unless `next_due_at` is intentionally advanced first.)*

### 7.5 Pending Drafts & Eligibility Audit

| Draft ID | Series | Version & Status | Model / Prompt | Payload Mode | Tokens / Expiry (UTC) | Live Publish Eligible? | Disposition |
|---:|---|---|---|---|---|---|---|
| **`#24`** | `general` | `v3` `AWAITING_REVIEW` | `claude-sonnet-5-5` (`revision:2.1.0`), 8 stories, 1,396 chars | **`dry_run`** | 4 open; expires `2026-12-03T19:03:11Z` (14:03 ET) | **NO** (`dry_run` payload binding + kill switches) | **OWNER HOLD: DO NOT PUBLISH.** Let expire or reject; run fresh research when ready. |
| **`#18`** | `battle_labs` | `v5` `AWAITING_REVIEW` | `claude-sonnet-5-5` (`revision:2.0.1`), 5 stories, 576 chars | **`dry_run`** | 4 open; expires `2026-12-03T16:40:47Z` (11:40 ET) | **NO** | M4.3 regression artifact; expiring imminently. |
| **`#17`** | `general` | `v1` `AWAITING_REVIEW` | `claude-opus-5-5` (`general-writer:3.0.1`), 11 stories, 1,954 chars | **`dry_run`** | 0 open (expired `16:26:42Z`) | **NO** | M4.3 test artifact; `05` hourly sweep will mark `EXPIRED`. |

### 7.6 Safety Verification & Git Synchronization Verdict
- **Owner Hold Requirements Verified:** Live publishing is **DISABLED**, scheduled generation is **PAUSED**, Draft `#24` is cryptographically bound to `dry_run` mode and cannot be live-published, and **0** live X posts exist. **Zero safety discrepancies found.**
- **Uncommitted Work Synchronized:** Prior to this handoff, 13 modified files (`BUILD_PLAN.md`, `BUILD_STATUS.md`, `config/editorial-style-guide.md`, `prompts/*.md`, `scripts/lib/schedule.mjs`, `tests/unit/core-invariants.test.mjs`, `workflows/01b,02,03,04,06`) and 2 untracked M5 files (`database/migrations/008_m5_safe_publishing_and_metadata.sql`, `scripts/lib/x-publish-utils.mjs`) were uncommitted in the working tree. All M5 pre-live work plus this handoff document are committed and pushed cleanly to `origin/main` in the handoff checkpoint.

---

## 8. Developer Setup & Operational Runbook (Agent-Agnostic / Codex-Ready)

### 8.1 Environment & Local Stack Commands (Windows PowerShell)
Working directory: `c:\Users\chase\Documents\ai-dispatcher` (requires Node `>=22.0.0`, Docker Desktop).

```powershell
# Inspect Git status & sync with origin/main
git status
git log -n 10 --oneline

# Check container health (NEVER stop or modify signalpulse-n8n on port 5678, NEVER run docker system prune!)
docker ps --filter "name=n8n"

# Start or restart ONLY the ai-dispatcher n8n stack
docker compose -p ai-dispatcher config --quiet
docker compose -p ai-dispatcher up -d
docker compose -p ai-dispatcher restart n8n
docker logs --tail 50 ai-dispatcher-n8n

# Check or start the local Telegram long-poller (must run for phone Telegram commands/buttons)
Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*telegram-poller*' } | Select-Object ProcessId, CommandLine
npm run dev:telegram-poll
```

### 8.2 Accessing n8n & Supabase Without Antigravity Plugins
Antigravity used built-in `n8n-skills_n8n-mcp` and `supabase_mcp` servers. An incoming Codex agent has clean, standard alternatives:

1. **n8n Access (`http://localhost:5679`):**
   - **MCP (if Codex supports HTTP MCP):** Connect to `http://localhost:5679/mcp-server/http` (Instance-level MCP is already enabled; all 7 AI Dispatcher workflows have `availableInMCP: true`).
   - **n8n Public REST API:** Generate a personal API key in n8n UI (**Settings → n8n API**), store it in local gitignored `.env` as `N8N_API_KEY=...` (currently empty), and call `GET/PUT/POST http://localhost:5679/api/v1/workflows/...` with header `X-N8N-API-KEY`.
   - **Docker CLI Export/Import:**
     ```powershell
     docker exec ai-dispatcher-n8n n8n export:workflow --id=6j8cPRyRH0bdslpQ --output=/tmp/02.json
     docker cp ai-dispatcher-n8n:/tmp/02.json ./tmp-02.json
     ```
     *(Always sanitize credential IDs, webhook IDs, live workflow IDs, and set `"active": false` before copying into `workflows/*.json`, and delete temporary files.)*
   - **n8n Web UI:** Direct browser inspection/editing at `http://localhost:5679`.

2. **Supabase Postgres Access (`okuxqewwbkgdavswfwea`, `us-west-2`):**
   - **MCP (if Codex supports remote MCP):** `https://mcp.supabase.com/mcp` (OAuth 2.1 or scoped `SUPABASE_ACCESS_TOKEN`).
   - **Direct `psql` / Node `pg` / Supabase CLI:** Populate `DATABASE_URL` in gitignored `.env` using the **Supavisor Session Pooler** (IPv4-safe on Windows, port `5432`, `sslmode=require` — see `docs/SETUP.md`).
   - **Supabase Dashboard SQL Editor:** Direct web access for migrations and read-only queries.

### 8.3 Testing, Secret Scanning & Read-Only Provider Checks (Zero Generation Cost)

```powershell
# Run all deterministic unit tests (currently 23 tests across core-invariants & grok-research-utils)
npm test

# Scan all tracked/unignored files for leaked API keys, tokens, JWTs, or DB passwords
npm run scan:secrets

# Zero-cost read-only provider & feed health checks (reads keys from gitignored .env)
npm run check:telegram    # Verifies getMe, no webhook conflict, owner IDs
npm run check:gemini      # Lists live Gemini model IDs via GET /v1beta/models
npm run check:xai         # Verifies xAI API connectivity & model list
npm run feeds:verify      # Checks all enabled RSS/Atom/GitHub feeds in config/sources.json
```

### 8.4 Applying Database Migrations Safely
1. Take a snapshot/backup or verify rollback safety in Supabase before DDL changes.
2. Author incremental SQL under `database/migrations/009_<descriptive_name>.sql` (use `IF NOT EXISTS`, `CREATE OR REPLACE`, explicit `SET search_path = dispatcher, pg_catalog`, `SECURITY INVOKER`, RLS enabled on every new table, grants restricted strictly to `dispatcher_app`).
3. Apply via Supabase CLI (`supabase db push`), Supabase MCP `apply_migration`, or SQL Editor (if using SQL Editor, also record or track parity with `supabase_migrations.schema_migrations`).
4. Verify zero security lints (`supabase db advisors` or Supabase Dashboard → Advisors → Security).

### 8.5 Inspecting Logs, Usage & Triggering Safe Dry Runs
Because n8n execution payloads are intentionally not retained (`EXECUTIONS_DATA_SAVE_ON_SUCCESS=none`, `EXECUTIONS_DATA_SAVE_ON_ERROR=none`, `EXECUTIONS_DATA_SAVE_MANUAL_EXECUTIONS=false`), use Postgres for operational visibility:

```sql
-- Recent workflow runs & errors
SELECT id, workflow_name, series, status, started_at, finished_at, coverage_summary, sanitized_error
FROM dispatcher.workflow_runs ORDER BY id DESC LIMIT 20;

-- Month-to-date spend by provider & model
SELECT provider, model_or_tool, operation, count(*) AS calls, round(sum(cost_usd)::numeric, 6) AS usd
FROM dispatcher.usage_ledger
WHERE created_at >= date_trunc('month', now())
GROUP BY 1,2,3 ORDER BY 1,2,3;

-- Active kill switches & scheduling flags
SELECT key, value FROM dispatcher.runtime_config
WHERE key IN ('dry_run','publishing_enabled','publish_mode','scheduling_enabled','schedule_general_enabled','schedule_battle_labs_enabled')
ORDER BY key;
```

**Safe Dry-Run Triggers (While `dry_run=true` & `publishing_enabled=false`):**
- Telegram chat: `/status`, `/spend`, `/pending`, `/xstatus` (read-only `$0.001`), `/research` (official feeds only, `$0.00–$0.02`), `/research social` (`$0.35–$0.72`), `/digest` (`~$0.10`), `/battle` (`~$0.10`).
- Scheduler dry check: Trigger `06 - Editorial Scheduler` (`On Schedule Test Request`) with `{"dry_check_only": true}` to verify ET/DST slot math without invoking research or drafting.

### 8.6 Modifying Workflows & Synchronizing Repository Exports
- **CRITICAL SYNC RULE (No Runtime File Imports):** Because `ai-dispatcher-n8n` does not mount the repo, edits to [`prompts/*.md`](../prompts/), [`config/editorial-style-guide.md`](../config/editorial-style-guide.md), [`config/grok-research.json`](../config/grok-research.json), [`config/sources.json`](../config/sources.json), or [`scripts/lib/*.mjs`](../scripts/lib/) do **not** automatically change live n8n behavior! You must also update the corresponding inline Code node / `dispatcher.runtime_config` / `dispatcher.sources` row, publish the workflow in n8n, and export the sanitized JSON back into `workflows/*.json`.
- **Sanitization Checklist Before Committing `workflows/*.json`:** Set `"active": false`; remove instance-specific credential IDs (keep logical credential names), live workflow IDs in `errorWorkflow` / `executeWorkflow` references (use workflow names or placeholders), webhook IDs, and pinned test data.
- **Milestone Git Hygiene Checklist:** Run `npm test` → run `npm run scan:secrets` → inspect `git status` & `git diff --staged` (ensure zero `.env`, zero restricted leads, zero credentials) → commit clean checkpoint → `git push origin main` → verify `git rev-parse HEAD` equals `git rev-parse origin/main`.

### 8.7 Troubleshooting Common Failures

| Symptom | Root Cause | Fix |
|---|---|---|
| `aws-ml-blog` `ENETUNREACH` on IPv6 | Docker Desktop Windows IPv6 routing | Ensure `NODE_OPTIONS=--dns-result-order=ipv4first` stays set in `docker-compose.yml`. |
| `process.env` undefined in n8n Code node | `N8N_BLOCK_ENV_ACCESS_IN_NODE=true` (intentional security control) | Read non-secret settings from `dispatcher.runtime_config` and secrets strictly from n8n Credentials. |
| `01b` Pass A or Pass B `PARTIAL` with `Unexpected non-whitespace character after JSON` | Grok emitted trailing prose with `}` or multiple JSON objects; `indexOf('{')..lastIndexOf('}')` over-captured | Replace naive brace slice in `01b` (`Audit X Leads & Plan Web Discovery`) with balanced-brace JSON extraction or xAI structured output schema. |
| `invalid input syntax for type timestamp with time zone: ""` | Empty string passed to `$n::timestamptz` in Postgres node | Wrap optional timestamp parameters with `nullif($n, '')::timestamptz`. |
| Telegram poller refuses to start (`active webhook`) or HTTP 409 | Another poller instance is running or a webhook is registered | Check running Node processes (`telegram-poller.mjs`); ensure only one poller runs locally. |
| `Answer Stale Approve/Restore` HTTP 400 in `03` | Telegram `callback_query_id` expired or empty/malformed response params | Verify `callback_query_id` expression and add `continueRegularOutput` / error tolerance on stale callback answers. |
| `approve_draft_version` throws `Publish mode mismatch` | Trying to live-approve a draft generated while `publish_mode = dry_run` | Expected safety invariant (migration `008`). Switch `runtime_config` to target mode and generate a fresh draft before approving. |

---

## 9. Known Limitations, Technical Debt & Backlog

| Item | Severity | Urgency | Blocker? | Details & Recommended Fix |
|---|---|---|---|---|
| **1. `01b` Grok JSON Parse Failures (`#23`, `#26`)** | **High** | Immediate | **Research Review Priority** | 2 of 4 live runs dropped an entire pass (`$0.19` and `$0.47` spent) due to `Unexpected non-whitespace character after JSON` in `Audit X Leads & Plan Web Discovery`. Implement balanced-brace JSON extraction (and test xAI strict `text.format` JSON schema compatibility with `x_search`). |
| **2. Primary-Source Resolution for Secondary Stories** | **High** | High | **M6 Research Quality** | `anthropic-delays-next-model-pretraining` (`darioamodei.com`) and `hugging-face-fall-2026-state-of-open-source-report` (`huggingface.co/blog/huggingface/...`) were discovered via `techcrunch.com` and `aiholics.com`. Add outbound primary-link extraction from fetched secondary HTML, canonical domain search hints in `web_search`, expanded primary feeds, and a credible-media allowlist / scraper-blog blocklist (currently `classifyUrl()` labels *any* unknown domain `credible_secondary_journalism`). |
| **3. Grok `max_turns` Cost Spikes** | **Medium-High** | High | **M6 Cost Audit** | 168h run `#26` executed 14 `x_search_calls` / 85 posts in 2 turns (`$0.7233` total > `$0.60` reserve). Tighter search-call instructions, splitting/capping Pass A lookback to 72–96h when overlapping, or adjusting `grok_reserve_per_run_usd` & `grok_monthly_budget_usd` needs evaluation during M6 pilot. |
| **4. Least-Privilege `dispatcher_n8n` Login Role Not Yet Created** | **High** | Before M7 | **M7 Production Blocker** | `dispatcher_app` role and RLS exist, but `dispatcher_n8n` login role has not been provisioned; n8n currently connects using fallback `postgres` pooler user (which bypasses RLS). Create `dispatcher_n8n`, `GRANT dispatcher_app TO dispatcher_n8n`, and rebind `Supabase Dispatcher Postgres` credential before M7. |
| **5. First Live X Publication & Readback Unverified** | **High** | When Owner Ready | **M5 Completion Gate** | `POST /2/tweets` live path & live body readback in `04` are implemented and unit/negative-path tested, but intentionally not executed live yet while owner warms up `@TheAIDispatcher` manually. |
| **6. Inline Code/Prompt Duplication in n8n Workflows** | **Medium** | Medium | Non-Blocker (Tech Debt) | `prompts/*.md` and `scripts/lib/*.mjs` are duplicated inline in n8n Code nodes (`01`, `01b`, `02`, `04`, `06`), risking drift between unit-tested files and live workflows. Add a build/sync verification script or mount read-only config volume in M7. |
| **7. `01`/`01b` n8n HTTP Request SSRF Redirect/DNS-Rebinding Gap** | **Medium** | Before M7 | **M7 Hardening** | Unlike `src/grok-research-utils.mjs` (which does `dns.lookup` + manual per-hop redirect validation), n8n's `HTTP Request` node validates only the pre-fetch URL string with `followRedirects: true`. Harden before multi-tenant or untrusted URL forwarding (V1.1). |
| **8. `schema_migrations` Missing `006` & `007` + Stale 6-Arg RPC Overload** | **Low-Medium** | Medium | Non-Blocker | Migrations `006` and `007` are live in Postgres but absent from `supabase_migrations.schema_migrations`; old 6-arg `complete_series_schedule_run` overload remains alongside 7-arg version. Reconcile migration table and drop old 6-arg overload cleanly. |
| **9. `03` Stale Callback Answer HTTP 400 (`#37`–`#39`)** | **Low-Medium** | Medium | Non-Blocker | `Answer Stale Approve` and `Answer Stale Restore` logged Telegram `Bad request` during M4.3 replay tests (expired callback query IDs triggering `05` error alerts). Inspect parameters and tolerate expired callback answers gracefully. |
| **10. Zero Meta/Grok Events Observed in Test Corpus** | **Medium** | M6 Pilot | Non-Blocker | Nov 25–Dec 2 corpus had 0 verified Meta/Grok events; validate across a multi-week M6 pilot whether feeds/watchlist adequately capture Meta AI and xAI news. |
| **11. Cleanup Hygiene (`My workflow`, `_test-404-gap`, `02` `errorWorkflow` ID)** | **Low** | Low | Non-Blocker | Delete unused inactive `My workflow` (`bk3TJzbOABysj7Uz`) in n8n; remove disabled `_test-404-gap` row from `dispatcher.sources`; replace raw ID `"FzKLSLtWgubsRPU3"` in `workflows/02-draft-pipeline.json` `settings.errorWorkflow` with `"05 - Errors and Maintenance"`. |
| **12. `thread` Publish Mode & Deferred V1.1/M8 Scope** | **Low** | Post-Launch | Optional | `thread` mode unimplemented (unneeded under X Plus 25k `single_long`); Telegram URL forwarding, automated corrections workflow, `post_metrics` analytics, Grok Bot, Meta Muse, and restricted MCP intentionally deferred to V1.1/M8. |

---

## 10. Costs & Portfolio Evidence

### 10.1 Measured Spend vs. Projected Monthly Operating Budget

#### Actual Measured Spend to Date (Through 2026-12-03)
*Strictly separating live database ledger spend from isolated offline benchmark scripts:*

| Source | Provider / Scope | Calls | Measured Spend (USD) | Billing Basis |
|---|---|---:|---:|---|
| **Live DB (`dispatcher.usage_ledger`)** | `xai` (`01b` Pass A: `$1.0516`, Pass B: `$0.6157`, Web: `$0.2472`) | 11 | **\$1.9145** | Exact (`cost_in_usd_ticks`) |
| **Live DB (`dispatcher.usage_ledger`)** | `anthropic` (Opus 5.5: 7 calls `$0.6513`; Sonnet 5.5: 12 calls `$0.4495`) | 19 | **\$1.1008** | Exact verified Anthropic rates |
| **Live DB (`dispatcher.usage_ledger`)** | `gemini` (M2/M3 drafting + `01`/`01b` verification: `$0.0984` verify, `$0.1023` old M2/M3 drafts) | 21 | **\$0.2007** | Estimated (`$0.75/$3.75` per 1M) |
| **Live DB (`dispatcher.usage_ledger`)** | `x` (read-only `/2/users/me` & reconcile checks; **0 writes**) | 5 | **\$0.0060** | Exact (`$0.001`/read) |
| **Subtotal — Live Pipeline Ledger** | All live workflows (`01`, `01b`, `02`, `04`) | **56** | **\$3.2220** | Audited in Supabase |
| **Offline Eval — M4.1 (`m41-editorial-eval.mjs`)** | 7 models × 4 frozen datasets (28 drafts) | 28 | **\$1.4688** | Measured token billing |
| **Offline Eval — M4.2 (`m42-editorial-validation.mjs`)** | Opus vs. Sonnet (4 drafts + 10 revisions) | 14 | **\$1.0742** | Measured token billing |
| **Offline Eval — M3B.2 (`grok-eval-3b2.mjs`)** | Grok reasoning vs. non-reasoning + selective web eval | ~5 | **<\$1.75** *(hard-capped)* | Exact `cost_in_usd_ticks` (outside DB) |
| **Fixed Account Funding / Subscription** | X Plus (`$8/mo` active) + X API prepaid (`$5` funded + `$5` bonus = `$10` credit) | — | **\$13.00 out-of-pocket** | Owner account receipts |

#### Projected Steady-State Monthly Operating Budget (Planning Envelope: \$15–\$30/month)
*Projection based on ~15 General digests + ~4.3 Battle Labs drafts + ~15–25 Telegram revisions + Monday overlap reuse:*

| Category | Projected Monthly Range | Basis & Caveats |
|---|---|---|
| Local n8n + Supabase Free Tier + Telegram Bot | \$0.00 | Local-first MVP (M7 VPS will add hosting cost when approved). |
| Official Feeds (`01`) + Gemini Flash Verifier (`01`/`01b`) | \$0.30–\$0.60 | 304 caching skips LLM on quiet polls; note Gemini 3.8 Flash doubles from `$0.75/$3.75` to `$1.50/$7.50` on Jan 1, 2027 (still <\$1/mo). |
| Grok Social Intelligence (`01b`) | \$6.00–\$10.00 | **Sensitivity Note:** `BUILD_PLAN.md` estimates `$6–$8/mo`, assuming `~$0.35–$0.45/run` across ~15–17 runs/mo (Monday overlap eliminates 4 runs/mo). However, if 168h runs average `$0.50–$0.72` (as in `#26`), spend will approach the `$10/mo` hard sub-cap unless Pass A post-fetch volume is tightened. |
| Anthropic Editorial Option B (Opus 5.5 + Sonnet 5.5) | \$2.60–\$3.50 | Measured `~$0.097–$0.108`/initial Opus draft (`×19 ≈ $2.00`) + `~$0.045–$0.055`/Sonnet revision (`×15–25 ≈ $0.70–$1.35`). |
| X API v2 (link-free `POST /2/tweets` + `/2/users/me`) | ~\$0.35–\$0.50 | `$0.015`/write + `$0.001`/read × ~20 posts/mo. |
| X Plus Subscription | \$8.00 | Active fixed monthly cost unlocking 25,000-char single long-form posts. |
| **Projected Steady-State Total** | **\$17.25–\$22.60/mo** | Comfortably inside `$15–$30/mo` envelope (`$9.25–$14.60/mo` API-only). **Must be validated empirically in M6 pilot.** |

### 10.2 Portfolio-Ready Evidence & Engineering Trade-Offs
- **Key Architectural Trade-Offs Demonstrated:**
  1. *Deterministic State Machines in Postgres vs. Fragile Workflow Branching (ADR-001):* Moved all concurrency, staleness, immutability, fixture isolation, and budget locks into `SECURITY INVOKER` Postgres RPCs rather than n8n `IF` nodes.
  2. *Compliance-First Research Firewall (ADR-004, ADR-009):* Chose to disable Gemini Search Grounding and physically segregate X-only social leads (`social_leads_restricted`, 24h TTL) rather than cutting corners on provider terms.
  3. *Empirical Multi-Model Selection over Hype (ADR-010):* Benchmarked 7 models blind across 3 independent judge families (`$1.47` total) before spending engineering time integrating Anthropic, proving Option B (Opus drafts + Sonnet revisions) cuts interactive chat latency by 1.85× and revision cost by 56% without losing voice quality.
  4. *Loopback Long-Poll Bridge vs. Local Tunnels (ADR-003):* Zero-tunnel dev loop with 100% identical prod webhook workflow topology.
  5. *Exact Window-Coverage Reuse vs. Naive TTL (M5 Preflight):* Caught and unit-tested the subtle bug where a 168h Monday 08:30 ET run missed 8.5 hours of Battle Labs' `[prev Mon 00:00 ET, Mon 00:00 ET)` window, upgrading overlap lookback to `178h`.
- **Existing Portfolio Artifacts:** `README.md`, `docs/DECISIONS.md` (ADR-001 through ADR-011), `docs/evaluations/M4.1_EDITORIAL_BLIND_EVALUATION.md`, `docs/evaluations/M4.1_MODEL_RESULTS.md`, `docs/evaluations/M4.2_EDITORIAL_VALIDATION.md`, `config/editorial-style-guide.md`, `database/migrations/001–008`, `tests/unit/*.test.mjs` (23 invariant tests).

---

## 11. Repository & Documentation Map

### 11.1 Navigable File Reference

| Path | Role & Authority |
|---|---|
| [`docs/DEVELOPMENT_HANDOFF.md`](DEVELOPMENT_HANDOFF.md) | **Authoritative current snapshot & Codex onboarding guide** (this file; verified 2026-12-03). |
| [`BUILD_STATUS.md`](../BUILD_STATUS.md) | **Authoritative running status log** (updated at handoff to reflect owner hold on Draft `#24` & `23/23` tests). |
| [`BUILD_PLAN.md`](../BUILD_PLAN.md) | **Authoritative phased roadmap** (M0–M8, budget envelope, M8 exploratory scope, research backlog). |
| [`docs/DECISIONS.md`](DECISIONS.md) | **Authoritative ADR log** (ADR-001 through ADR-011; ADR-012 planned for M5 completion). |
| [`README.md`](../README.md) | High-level project overview, quickstart, and safety invariants. |
| [`PROJECT_HANDOFF.md`](../PROJECT_HANDOFF.md) | **Historical** original M0 product requirements spec (superseded in several areas by ADRs & Style Guide v3.0). |
| [`docs/ARCHITECTURE.md`](ARCHITECTURE.md) | System diagram & security boundaries *(partially stale — see §11.2)*. |
| [`docs/SETUP.md`](SETUP.md) | Local credential, n8n, Supabase, and Telegram onboarding guide. |
| [`config/editorial-style-guide.md`](../config/editorial-style-guide.md) | **Authoritative permanent editorial standard (v3.0, emoji-free).** |
| [`config/sources.json`](../config/sources.json) | Primary feed registry *(minor drift vs. live `dispatcher.sources` — see §11.2)*. |
| [`config/grok-research.json`](../config/grok-research.json) | Approved Grok hybrid model, watchlist, alias, focus-area, and cost-control config. |
| [`config/scoring-rubrics.json`](../config/scoring-rubrics.json) | General & Battle Labs 0–100 scoring rubric weights. |
| [`prompts/`](../prompts/) | Versioned prompt specs (`general-writer.md` `3.1.0`, `battle-writer.md` `3.1.0`, `revision.md` `2.1.0`, `verifier-ranker.md` `2.0.0`, `research.md` `1.0.0`). |
| [`docs/evaluations/`](evaluations/) & [`tests/evaluations/`](../tests/evaluations/) | M4.1 7-model blind evaluation & M4.2 Opus/Sonnet optimization reports, frozen datasets, and raw outputs. |
| [`workflows/`](../workflows/) & [`workflows/README.md`](../workflows/README.md) | Sanitized inactive n8n exports for all 7 workflows (`01`, `01b`, `02`, `03`, `04`, `05`, `06`). |
| [`database/migrations/`](../database/migrations/) & [`database/seeds/`](../database/seeds/) | Reproducible SQL migrations `001`–`008`, dev fixtures `001`, and verified sources seed `002`. |
| [`scripts/`](../scripts/) & [`src/grok-research-utils.mjs`](../src/grok-research-utils.mjs) | Deterministic helper libraries (`scripts/lib/`), local Telegram poller, secret scanner, read-only provider checks, and offline eval runners. |
| [`tests/unit/`](../tests/unit/) | 23 Node unit tests (`core-invariants.test.mjs`, `grok-research-utils.test.mjs`) + synthetic fixtures. |

### 11.2 Material Documentation Inconsistencies Flagged & Reconciled

| Document | Stale / Inconsistent Statement | Actual Verified Truth (2026-12-03) |
|---|---|---|
| [`docs/ARCHITECTURE.md`](ARCHITECTURE.md) | Mermaid diagram shows `02 Draft Pipeline` using `Gemini without Search Grounding` and omits `06 - Editorial Scheduler`. | `02` uses **Anthropic Option B** (Opus 5.5 drafts / Sonnet 5.5 revisions); `06` orchestrates scheduling & overlap reuse (see §3.1 diagram above). |
| [`docs/DECISIONS.md`](DECISIONS.md) (ADR-005) | Describes `@TheAIDispatcher` as non-Premium (280-char limit) with `$5` funded. | Upgraded in M5 to **X Plus (`$8/mo`)** unlocking `25,000`-char single long-form API posts, with **`$10` prepaid X API credits** (`$5` funded + `$5` bonus). Supersede in ADR-012 upon M5 close. |
| [`workflows/README.md`](../workflows/README.md) | Describes `04-publisher.json` as "fail-closed live X gate until M5" and omits `/xstatus` and `/reconcile` on `03`. | `04` now includes full M5 live `single_long` publishing, `manual` fallback, `/2/users/me` verification, and `PUBLISH_UNKNOWN` reconciliation (with kill switches disabled); `03` includes `/xstatus` and `/reconcile`. |
| [`config/sources.json`](../config/sources.json) | Lists `grok-x-search` as `enabled: false` and omits `grok-web-discovery`. | Live `dispatcher.sources` (via migration `005`) has both `grok-x-search` and `grok-web-discovery` enabled for `01b`, plus an unused disabled `_test-404-gap` row. |
| [`database/migrations/008_m5_safe_publishing_and_metadata.sql`](../database/migrations/008_m5_safe_publishing_and_metadata.sql) | Seeds `x_monthly_budget_usd` at `5.00`. | Live `dispatcher.runtime_config` was updated on `2026-12-02 18:06 UTC` to `10` to match the \$10 prepaid X API credit balance. |
| [`PROJECT_HANDOFF.md`](../PROJECT_HANDOFF.md) | Specifies emoji-tagged NBA bullets, `What did I miss?`, `AI BATTLE LABS ⚔️`, 17 tables, and 7 separate draft workflows. | Superseded by ADR-001 (normalized schema + RPCs), ADR-002/009/011 (7 operational workflows), ADR-010 (Option B Anthropic), and Style Guide `v3.0` (emoji-free public formatting, no default closers). |
| [`BUILD_STATUS.md`](../BUILD_STATUS.md) | Previously reported M5 as "Awaiting Final First-Post Approval" and M4.3's `20/20` unit test count. | Updated alongside this handoff to reflect the **owner's intentional hold during manual warmup** (do not publish Draft `#24`) and current **`23/23` unit tests**. |

---

## 12. Immediate Priorities for Incoming Agent (Codex)

1. **Preserve Safety Invariants:** Keep `dry_run = true`, `publishing_enabled = false`, `publish_mode = "dry_run"`, and `scheduling_enabled = false` until the owner explicitly directs live publication. Do **not** publish Draft `#24`. Never touch `signalpulse-n8n` (port `5678`).
2. **Conduct Independent Research Engine Review (`01` & `01b`):**
   - Fix the `01b` JSON parsing defect (`Audit X Leads & Plan Web Discovery`) that caused Pass A/B losses in runs `#23` and `#26`.
   - Design and implement primary-source resolution (outbound primary-link following, domain-targeted canonical search, expanded primary feeds, and secondary-domain reputation filtering) to fix the Anthropic/Hugging Face secondary-first gap.
   - Audit and tighten Grok `x_search` post-fetch volume / cost predictability so 168h runs stay safely inside the `$0.60` reserve and `$10/mo` sub-cap.
3. **Complete M5 When Owner Signals Readiness:** Run a fresh research pass (`01` + `01b`), switch to `single_long` with owner sign-off, publish the first live post, verify live X body readback + `published_posts.editorial_metadata`, author ADR-012, and sync docs/exports.
4. **Execute M6 Pilot & Pre-M7 Security Hardening:** Create `dispatcher_n8n` least-privilege DB login role, reconcile `schema_migrations` (`006`/`007`) and drop the 6-arg `complete_series_schedule_run` overload, audit measured pilot costs, and prepare M7 production deployment.
