# Build Status — The AI Dispatcher

**Last Updated:** 2026-12-01  
**Current Phase:** M0 & M1 Complete → Ready for M2 (Dry-Run Vertical Slice)  
**Live X Publishing:** **DISABLED** (`DRY_RUN=true`, `PUBLISHING_ENABLED=false`)

---

## Completed Milestones

### Milestone 0 — Preflight & Project Scaffolding (Complete)
- Audited local Docker & workspace environment read-only; confirmed `signalpulse-n8n` (`61fd0ddad49d`, port `5678`) untouched and port `5679` free.
- Verified live provider compliance & pricing constraints:
  - Gemini Search Grounding terms prohibit automated storage/syndication (`GEMINI_SEARCH_AUTOMATION_ENABLED=false`, ADR-004).
  - Grok `x_search` isolated behind data firewall (ADR-004).
  - X API v2 pay-per-use pricing verified (~\$0.015 standard vs. ~\$0.20 with URL); owner approved link-free main body (ADR-005).
- Initialized local Git repository (`main`) with remote `https://github.com/chase-sinclair/ai-dispatcher.git` (not pushed yet).
- Created living documentation (`README.md`, `BUILD_PLAN.md`, `BUILD_STATUS.md`, `docs/DECISIONS.md`, `docs/ARCHITECTURE.md`, `docs/SETUP.md`), `.env.example`, `.gitignore`, `config/`, and versioned `prompts/`.

### Milestone 1 — Isolated Local Stack & Database Foundation (Complete)
- **Local n8n Stack:**
  - Verified OCI manifest digest: `docker.n8n.io/n8nio/n8n:stable` == `3.4.1` (`sha256:393d29f84eb12056ee639bbc46ec0099a219b5f6d66bad2bde3dec8289d68212`).
  - Deployed `ai-dispatcher-n8n` on `127.0.0.1:5679` with dedicated volume `ai-dispatcher-n8n-data` and 256-bit `N8N_ENCRYPTION_KEY` written locally to gitignored `.env`.
  - Verified `GET http://127.0.0.1:5679/healthz` → `200 {"status":"ok"}` both initially and after `docker compose -p ai-dispatcher restart n8n`.
  - Confirmed `signalpulse-n8n` remained `Up 2 days` on port `5678`.
- **Supabase Postgres (`okuxqewwbkgdavswfwea`, Postgres 17.12, `us-west-2`):**
  - Applied `database/migrations/001_init.sql` (`init_dispatcher_schema`) and `database/migrations/002_fix_approve_rpc_aliasing.sql` (`fix_approve_rpc_aliasing`).
  - Verified 13 tables in private `dispatcher` schema with RLS enabled and 2 seeded schedule rows in `dispatcher.series_schedules`.
  - Verified Supabase Security Advisor returned **0 security lints**.
  - Verified **9 live transactional Postgres invariants** inside a rolled-back test block (stale v1 approval blocked after v2, fixture gate blocks non-dry-run mode, valid dry-run approval succeeds, nonce replay blocked, `SKIP LOCKED` atomic claim returns 1 then 0, immutability triggers block `UPDATE`/`DELETE` on `draft_versions` & `approvals`, dry-run completion sets `x_post_id = NULL`, non-null `x_post_id` rejected in `dry_run`).
- **Deterministic Helpers, Fixtures & Tests:**
  - Authored zero-dependency ES modules (`x-text.mjs`, `payload.mjs`, `url-canon.mjs`, `qa-validator.mjs`, `schedule.mjs`), synthetic fixture packet, secret scanner, and read-only Telegram/Gemini verification scripts.

---

## Verified vs. Untested Components

| Component | Status | Notes |
|---|---|---|
| `ai-dispatcher-n8n` on `localhost:5679` | **Verified** | Healthy across restart; owner UI login & Instance-level MCP toggle pending user action |
| Supabase `dispatcher` schema & RPCs | **Verified** | Applied via MCP; 0 security warnings; 9 live invariants passed |
| Deterministic JS helpers & unit tests | **Verified** | `npm test` passing; `npm run scan:secrets` clean |
| n8n Postgres credential (`dispatcher_n8n`) | **Untested** | Pending owner creating login role & adding credential in n8n UI |
| Telegram bot token & owner/chat IDs | **Untested** | Ready to verify via `npm run check:telegram` once token is placed in `.env` |
| Gemini API key & exact live model IDs | **Untested** | Ready to verify via `npm run check:gemini` once key is placed in `.env` |
| xAI / Grok, Anthropic, OpenAI APIs | **Untested** | Deferred to M3 / M4 |
| X OAuth 2.0 & `/2/users/me` | **Untested** | Deferred to M5 (live publishing strictly disabled) |

---

## Next Action (Milestone 2 — Dry-Run Vertical Slice)
1. Owner completes the short onboarding steps in [docs/SETUP.md](docs/SETUP.md) (open `http://localhost:5679`, enable Instance-level MCP, sign in to Antigravity n8n plugin, add local `.env` keys for Telegram/Gemini & run `npm run check:telegram` + `npm run check:gemini`, add n8n credentials for Postgres/Telegram/Gemini).
2. Build and import Workflows `02-draft-pipeline.json`, `03-telegram-editorial-assistant.json`, `04-publisher.json`, and `05-errors-maintenance.json` (using `DRY_RUN=true`).
3. Run the live phone round-trip with synthetic fixtures (`/digest` → review → request revision → verify stale v1 rejected → approve v2 → mock publish receipt).
