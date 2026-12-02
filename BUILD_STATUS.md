# Build Status — The AI Dispatcher

**Last Updated:** 2026-12-01  
**Current Phase:** M3 Live Primary-Feed Research Pipeline Built & Verified (Ready for Phone Real-Source Check → M4 Scheduling & Bake-Off)  
**Live X Publishing:** **DISABLED** (`DRY_RUN=true`, `PUBLISHING_ENABLED=false`, `PUBLISH_MODE=dry_run`)  
**Grok `x_search`:** **DISABLED** (primary official feeds flowing first; isolated Grok lead discovery deferred until requested)

---

## Completed Milestones

### Milestone 0 & Milestone 1 — Preflight, Local Stack & DB Foundation (Complete)
- Isolated `ai-dispatcher-n8n` (`docker.n8n.io/n8nio/n8n:3.4.1`) running healthy on `127.0.0.1:5679` (`signalpulse-n8n` on `5678` untouched).
- Supabase project `ai-dispatcher` (`okuxqewwbkgdavswfwea`, Postgres 17.12, `us-west-2`): applied `001_init.sql`, `002_fix_approve_rpc_aliasing.sql`, `003_runtime_config.sql`, and `004_source_items.sql` (15 tables in private `dispatcher` schema, RLS enabled, 0 Security Advisor lints, 9 live transactional invariants passed).
- Verified all 3 n8n encrypted credentials live (`Supabase Dispatcher Postgres`, `Telegram Dispatcher Bot`, `Gemini Dispatcher API`), Telegram bot `@TheAIDispatcherBot`, and Gemini live model `models/gemini-3.8-flash`.

### Milestone 2 — Dry-Run Vertical Slice (Complete & Verified on Phone)
- Built, validated, published locally, and live-verified end-to-end on Telegram (`@TheAIDispatcherBot` via zero-tunnel `scripts/telegram-poller.mjs`):
  - Unauthorized sender block, `/status`, QA fail-closed block, `/digest`, `View sources`, `ForceReply` revisions, stale `v1` approve block, atomic `v2` approval + `DRY_RUN_COMPLETE` receipt with zero X API calls.

### Milestone 3 — Compliant Primary-Feed Research Engine (Complete & Live-Verified)
- **Live Feed Audit (`scripts/verify-feeds.mjs`, `npm run feeds:verify`, `config/sources.json`):**
  - Probed 27 official candidate endpoints; enabled **15 verified official primary feeds** with per-item timestamps (`openai-news`, `openai-codex-releases`, `anthropic-claude-code-releases`, `anthropic-sdk-python-releases`, `google-ai-blog`, `deepmind-blog`, `meta-eng-ml`, `meta-newsroom`, `xai-sdk-python-releases`, `huggingface-blog`, `microsoft-foundry-blog`, `aws-ml-blog`, `ollama-releases`, `vllm-releases`, `pytorch-blog`).
  - Kept `google-dev-blog` (lacks per-item `pubDate`), `arxiv-cs-ai` (high-volume preprint stream), and `grok-x-search` (per owner instruction) disabled (`enabled: false`).
  - Documented honest coverage gap: Anthropic News, Meta AI Blog, and xAI News do not publish native official RSS feeds (official GitHub release / corporate feeds are active now; isolated Grok `x_search` lead discovery can complement them later).
- **Database Migration `004_source_items.sql` & Seed `002_verified_sources.sql`:**
  - Added `dispatcher.source_items` (canonical URL + SHA-256 content hash deduplication, RLS enabled, FK indexes, 90-day retention; 0 Supabase Security Advisor warnings).
  - Synced all 18 registry entries into `dispatcher.sources`.
- **All 5 MVP n8n Workflows Live-Published & Exported Sanitized (`active: false`):**

| Workflow | Live n8n ID | Sanitized Export | Role |
|---|---|---|---|
| `01 - Research Engine` | `JaTcfgibr1DbEqUj` | `workflows/01-research-engine.json` | Polls 15 verified primary feeds with conditional `ETag`/`Last-Modified`, native XML parsing, zero-drift self-identifying XML-to-source matching, SSRF & URL canonicalization, `source_items` dedup, pre-LLM budget cap, and Gemini 3.8 Flash claim verification/scoring (`builtInTools: {}`) |
| `02 - Draft Pipeline` | `6j8cPRyRH0bdslpQ` | `workflows/02-draft-pipeline.json` | Parameterized generate/revise pipeline with M3 real-source 60h/7d freshness windows, permitted primary rights firewall, live duplicate-coverage exclusion, deterministic QA, SHA-256 hashing, and `[DRY-RUN • REAL SOURCES]` preview badge |
| `03 - Telegram Editorial Assistant` | `o07X772lwyniN6U3` | `workflows/03-telegram-editorial-assistant.json` | Added `/research` (`/research force`), switched `/digest` and `/battle` to real verified sources by default (keeping `/digest fixture` and `/battle fixture` for deterministic tests), added live feed/event stats to `/status` |
| `04 - Safe Publisher` | `n9vSyGMDbR2iXbUX` | `workflows/04-publisher.json` | `SKIP LOCKED` atomic claim, `DRY_RUN_COMPLETE` ledger + receipt, fail-closed live guard until M5 |
| `05 - Errors and Maintenance` | `FzKLSLtWgubsRPU3` | `workflows/05-errors-maintenance.json` | Attached as `errorWorkflow` on 01/02/03/04; secret redaction, `workflow_runs` logging, hourly `expire_stale_records`, `PUBLISH_UNKNOWN` alerts |

- **Live M3 Verification Results (2026-12-01):**
  - **Initial 7-day sweep (Run #8, exec #39):** 15/15 feeds HTTP `200`, `259` items scanned → `44` in window → `28` selected → **10 verified real-world AI events** (`is_fixture = false`, `rights_status = 'permitted_primary'`) + **12 canonical official evidence URLs** (including automatic multi-source clustering on PyTorch TorchTLX and Anthropic Claude Code) + `16` low-signal items filtered (`SKIPPED_LOW_SIGNAL`), Gemini cost `\$0.0194`.
  - **Conditional cache + follow-up sweep (Run #10, exec #41):** `12` feeds returned `HTTP 304 Not Modified`, `3` returned `200` (`70` items scanned → `3` remaining in-window items processed → `1` additional verified event, totaling **11 verified real events**: OpenAI 3, Gemini 3, Anthropic 2, Ecosystem 3; Gemini cost `\$0.0034`).
  - **Idempotent zero-cost rerun (Run #11, exec #42):** `12` cached `304`, `3` `200` (`70` scanned, `10` in window, `0` new) → `SUCCESS` in `2.5s`, **\$0.0000 Gemini spend**.
  - **Source-failure coverage-gap resilience test (Run #13, exec #44):** Injected synthetic 404 HTML feed ahead of real feeds → `status = 'PARTIAL'`, `sources_failed = 1`, `coverage_warnings = ["Source unavailable: Test Unreachable Feed (HTTP 404)"]`, all `15` real feeds unaffected (`70` scanned, `0` drift), test source disabled afterward.

---

## Verified vs. Untested Components

| Component | Status | Notes |
|---|---|---|
| `01 - Research Engine` (15 official feeds, 304 caching, dedup, PARTIAL gap reporting) | **Verified** | 11 real verified events + 13 canonical official URLs live in Supabase; 0-cost idempotent reruns verified |
| Real-source `/research`, `/digest`, `/battle` on phone | **Ready to test** | Live-published on `5679` with poller running; ready for user smoke test on Telegram |
| Grok `x_search` isolated lead discovery | **Disabled (Deferred)** | Kept disabled per owner request until primary feeds are flowing and owner decides to add it |
| M4 Scheduling (`08:30 ET` / `Mon 09:00 ET`), Multi-Model Bake-Off & 22-Case Regression | **Next (M4)** | Pending owner phone smoke test of M3 real-source drafts |
| Live X OAuth 2.0 & `POST /2/tweets` | **Disabled** | Strictly deferred to M5 explicit owner sign-off |

---

## Next Immediate Step
1. User smoke test on Telegram (`@TheAIDispatcherBot`): send `/status`, `/research`, `/digest`, and `/battle` (dry-run over real verified primary sources, tapping `🔎 View sources` to verify real clickable primary URLs!).
2. Proceed to **Milestone 4** (automated schedule triggers for `08:30 ET` every 2 days & `Mon 09:00 ET`, optional multi-model bake-off if Claude/OpenAI keys are supplied, and full 22-case regression suite) or wire isolated Grok `x_search` lead discovery if desired.
