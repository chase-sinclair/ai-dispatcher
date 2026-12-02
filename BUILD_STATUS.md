# Build Status — The AI Dispatcher

**Last Updated:** 2026-12-01  
**Current Phase:** M2 Verified End-to-End (Dry-Run Vertical Slice Complete) → Ready for M3 (Research Engine & Real Sources)  
**Live X Publishing:** **DISABLED** (`DRY_RUN=true`, `PUBLISHING_ENABLED=false`)

---

## Completed Milestones

### Milestone 0 & Milestone 1 — Preflight, Local Stack & DB Foundation (Complete)
- Isolated `ai-dispatcher-n8n` (`docker.n8n.io/n8nio/n8n:3.4.1`) running healthy on `127.0.0.1:5679` (`signalpulse-n8n` on `5678` untouched).
- Supabase project `ai-dispatcher` (`okuxqewwbkgdavswfwea`, Postgres 17.12, `us-west-2`): applied `001_init.sql`, `002_fix_approve_rpc_aliasing.sql`, and `003_runtime_config.sql` (14 tables in private `dispatcher` schema, RLS enabled, 0 Security Advisor lints, 9 live transactional invariants passed).
- Seeded 5 synthetic fixture events and 6 fixture evidence records (`database/seeds/001_dev_fixtures.sql`, tagged `is_fixture = true`, `rights_status = 'fixture_only'`).
- Verified all 3 n8n encrypted credentials live (`Supabase Dispatcher Postgres`, `Telegram Dispatcher Bot`, `Gemini Dispatcher API`), Telegram bot `@TheAIDispatcherBot`, and Gemini live model `models/gemini-3.8-flash`.

### Milestone 2 — Dry-Run Vertical Slice (Complete & Verified on Phone)
Built, validated (`validate_workflow`), connection-verified (`get_workflow_details`), tagged, published locally on `http://localhost:5679`, live-verified on Telegram, and exported as sanitized inactive JSONs in `workflows/`:

| Workflow | Live n8n ID | Sanitized Export | Role |
|---|---|---|---|
| `02 - Draft Pipeline` | `6j8cPRyRH0bdslpQ` | `workflows/02-draft-pipeline.json` | Parameterized generate/revise pipeline (Gemini 3.8 Flash, `maxOutputTokens: 8192`, `thinkingBudget: 1024`, no search grounding, deterministic QA, native Crypto SHA-256, immutable `draft_versions`, 24-char opaque Telegram buttons) |
| `03 - Telegram Editorial Assistant` | `o07X772lwyniN6U3` | `workflows/03-telegram-editorial-assistant.json` | Single inbound webhook router (`/webhook/telegram-inbound`), strict numeric owner/chat auth (`configured via TELEGRAM_ALLOWED_USER_ID`), `update_id` dedup, `/digest`, `/battle`, `/pending`, `/status`, `/help`, atomic approve/reject RPCs, `View sources`, `ForceReply` revisions, HTML-escaped Telegram sends |
| `04 - Safe Publisher` | `n9vSyGMDbR2iXbUX` | `workflows/04-publisher.json` | `SKIP LOCKED` atomic job claim, `DRY_RUN_COMPLETE` ledger + receipt, fail-closed live publish guard until M5 |
| `05 - Errors and Maintenance` | `FzKLSLtWgubsRPU3` | `workflows/05-errors-maintenance.json` | Attached as `errorWorkflow` on 02/03/04; redacts secrets, logs `workflow_runs`, hourly `expire_stale_records`, alerts on `PUBLISH_UNKNOWN` |

- Added local zero-tunnel Telegram long-poll bridge (`scripts/telegram-poller.mjs`, `npm run dev:telegram-poll`) forwarding `getUpdates` (`timeout=25s`) to loopback `http://127.0.0.1:5679/webhook/telegram-inbound` (ADR-003).
- **Live Phone Acceptance Results (2026-12-01):**
  - Unauthorized sender smoke test → HTTP `200`, `0` DB writes.
  - `/status` → live status card (`DRY_RUN: true`, `PUBLISHING_ENABLED: false`, `PUBLISH_UNKNOWN: 0`).
  - QA fail-closed verification → Draft #3 v1 truncated JSON caught before thinking-budget fix; QA blocked approval buttons and alerted owner.
  - `/digest` → Draft #4 v1 generated via Gemini 3.8 Flash (`688` weighted chars, 4 stories, `QA passed`, \$0.0041) with 4 inline buttons.
  - `🔎 View sources` → grouped evidence packet (`fe-1`..`fe-5`, rights class, UTC timestamps).
  - `✏️ Request changes` + reply (`"Lead with the lab C price cut and make it punchier"`) → Draft #4 v2 (`662` weighted chars, `QA passed`, change summary, \$0.0044).
  - Stale approval test on old `v1` → blocked with native Telegram alert (`Approval blocked: stale draft version, expired/reused token, or fixture gate.`).
  - `✅ Approve & post` on `v2` → atomic approval #2 recorded (`payload_hash` `a5db99fb2ae4...`), buttons cleared, job #2 transitioned to `DRY_RUN_COMPLETE`, `published_posts` #3 logged with `mode='dry_run'`, `x_post_id=NULL`, `x_url=NULL`, and Telegram receipt delivered.

---

## Verified vs. Untested Components

| Component | Status | Notes |
|---|---|---|
| `ai-dispatcher-n8n` + MCP on `5679` | **Verified** | Healthy across restart; all 4 M2 workflows deployed, verified, and live-tested |
| Supabase `dispatcher` schema + n8n Postgres cred | **Verified** | 0 security warnings; live end-to-end reads, RPCs, and immutable audit rows verified |
| Gemini API + `models/gemini-3.8-flash` cred | **Verified** | Live draft + revision generation verified (~\$0.004/call with `thinkingBudget: 1024`) |
| Telegram bot `@TheAIDispatcherBot` + poller | **Verified** | Owner ID `configured via TELEGRAM_ALLOWED_USER_ID` bound; commands, inline buttons, ForceReply, alerts, and receipts verified |
| End-to-end phone round-trip (`/digest` → sources → revise → stale v1 block → approve v2 → dry-run receipt) | **Verified** | All M2 invariants passed with zero X API calls |
| Live research feeds, Grok `x_search`, Claude/OpenAI bake-off | **Next (M3/M4)** | `config/sources.json` feeds stay disabled until M3 verification |
| Live X OAuth 2.0 & `POST /2/tweets` | **Disabled** | Strictly deferred to M5 explicit owner sign-off |

---

## Next Immediate Step (Milestone 3 — Research Engine & Real Sources)
1. Audit and verify live official RSS/Atom/GitHub/arXiv feed URLs in `config/sources.json` (enable only verified feeds with conditional ETag/Last-Modified cursors, SSRF/redirect guards, URL canonicalization, and freshness checks).
2. Build `01 - Research Engine` workflow in n8n (source fetch, dedup, claim/evidence extraction, isolated Grok `x_search` lead discovery behind the data firewall if xAI key is configured, and budget gate).
3. Test `01 - Research Engine` against live real-world AI news into `dispatcher.news_events` (`is_fixture = false`) and run a dry-run `/digest` over real sources!
