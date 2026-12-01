# Build Status — The AI Dispatcher

**Last Updated:** 2026-12-01  
**Current Phase:** M2 Built & Deployed Locally → Pending Live Phone Round-Trip Sign-Off  
**Live X Publishing:** **DISABLED** (`DRY_RUN=true`, `PUBLISHING_ENABLED=false`)

---

## Completed Milestones

### Milestone 0 & Milestone 1 — Preflight, Local Stack & DB Foundation (Complete)
- Isolated `ai-dispatcher-n8n` (`docker.n8n.io/n8nio/n8n:3.4.1`) running healthy on `127.0.0.1:5679` (`signalpulse-n8n` on `5678` untouched).
- Supabase project `ai-dispatcher` (`okuxqewwbkgdavswfwea`, Postgres 17.12, `us-west-2`): applied `001_init.sql`, `002_fix_approve_rpc_aliasing.sql`, and `003_runtime_config.sql` (14 tables in private `dispatcher` schema, RLS enabled, 0 Security Advisor lints, 9 live transactional invariants passed).
- Seeded 5 synthetic fixture events and 6 fixture evidence records (`database/seeds/001_dev_fixtures.sql`, tagged `is_fixture = true`, `rights_status = 'fixture_only'`).
- Verified all 3 n8n encrypted credentials live (`Supabase Dispatcher Postgres`, `Telegram Dispatcher Bot`, `Gemini Dispatcher API`), Telegram bot `@TheAIDispatcherBot`, and Gemini live model `models/gemini-3.8-flash`.

### Milestone 2 — Dry-Run Vertical Slice (Built; Ready for Phone Test)
Built, validated (`validate_workflow`), connection-verified (`get_workflow_details`), tagged, published locally on `http://localhost:5679`, and exported as sanitized inactive JSONs in `workflows/`:

| Workflow | Live n8n ID | Sanitized Export | Role |
|---|---|---|---|
| `02 - Draft Pipeline` | `6j8cPRyRH0bdslpQ` | `workflows/02-draft-pipeline.json` | Parameterized generate/revise pipeline (Gemini 3.8 Flash, no search grounding, deterministic QA, native Crypto SHA-256, immutable `draft_versions`, 24-char opaque Telegram buttons) |
| `03 - Telegram Editorial Assistant` | `o07X772lwyniN6U3` | `workflows/03-telegram-editorial-assistant.json` | Single inbound webhook router (`/webhook/telegram-inbound`), strict numeric owner/chat auth, `update_id` dedup, `/digest`, `/battle`, `/pending`, `/status`, `/help`, atomic approve/reject RPCs, `View sources`, `ForceReply` revisions |
| `04 - Safe Publisher` | `n9vSyGMDbR2iXbUX` | `workflows/04-publisher.json` | `SKIP LOCKED` atomic job claim, `DRY_RUN_COMPLETE` ledger + receipt, fail-closed live publish guard until M5 |
| `05 - Errors and Maintenance` | `FzKLSLtWgubsRPU3` | `workflows/05-errors-maintenance.json` | Attached as `errorWorkflow` on 02/03/04; redacts secrets, logs `workflow_runs`, hourly `expire_stale_records`, alerts on `PUBLISH_UNKNOWN` |

- Added local zero-tunnel Telegram long-poll bridge (`scripts/telegram-poller.mjs`, `npm run dev:telegram-poll`) forwarding `getUpdates` (`timeout=25s`) to loopback `http://127.0.0.1:5679/webhook/telegram-inbound` (ADR-003).
- Verified fail-closed unauthorized sender smoke test against `POST http://127.0.0.1:5679/webhook/telegram-inbound` → HTTP `200`, `0` DB writes, `0` errors.

---

## Verified vs. Untested Components

| Component | Status | Notes |
|---|---|---|
| `ai-dispatcher-n8n` + MCP on `5679` | **Verified** | Healthy across restart; all 4 M2 workflows deployed and verified |
| Supabase `dispatcher` schema + n8n Postgres cred | **Verified** | 0 security warnings; live n8n Postgres query succeeded in smoke test |
| Gemini API + `models/gemini-3.8-flash` cred | **Verified** | Live model list verified via both `check:gemini` and n8n `explore_node_resources` |
| Telegram bot `@TheAIDispatcherBot` | **Verified** | `getMe` verified, no conflicting webhook; awaiting owner `/start` to bind numeric user/chat IDs |
| End-to-end phone round-trip (`/digest` → revise → stale v1 check → approve v2 → dry-run receipt) | **Next** | Unblocked as soon as owner sends `/start` to `@TheAIDispatcherBot` |
| Live research feeds, Grok `x_search`, Claude/OpenAI bake-off | **Untested** | Deferred to M3 / M4 |
| Live X OAuth 2.0 & `POST /2/tweets` | **Disabled** | Strictly deferred to M5 explicit owner sign-off |

---

## Next Immediate Step
1. Owner opens `https://t.me/TheAIDispatcherBot` on phone/desktop and sends `/start`.
2. Run `npm run check:telegram` to capture owner numeric `TELEGRAM_ALLOWED_USER_ID` and `TELEGRAM_CHAT_ID` and write them to `.env` + `dispatcher.runtime_config`.
3. Start `npm run dev:telegram-poll` and run the full M2 phone acceptance test (`/digest`, `View sources`, `Request changes` → reply → verify stale v1 button rejected → `Approve & post` v2 → verify `DRY_RUN_COMPLETE` receipt and zero X calls).
