# Build Plan — The AI Dispatcher

**Last Updated:** 2026-12-01  
**Target Operating Budget:** \$15–\$30/month (planning envelope; local-first MVP incurs near-\$0 infrastructure cost)  
**Repository:** `https://github.com/chase-sinclair/ai-dispatcher.git`

---

## Confirmed Owner Decisions

- **Account:** `@TheAIDispatcher` (currently non-Premium; OAuth 2.0 Client ID/Secret configured; \$5 initial X API credits funded; URLs omitted from main X post body by default).
- **Schedule (`America/New_York`):**
  - *In Case You Missed AI*: Every 2 calendar days at `08:30 ET` (48h core window + 12h late discovery lookback).
  - *AI Battle Labs*: Mondays at `09:00 ET` (`[prev Mon 00:00 ET, Mon 00:00 ET)`).
  - Approval expiry TTL: `24 hours`.
- **LLM Rollout:** Start with **Gemini** (without automated Search Grounding) for the M2 vertical slice. Defer comparative bake-off across Gemini, Claude, and OpenAI to M4.
- **Approved Architecture Refinements:** See [docs/DECISIONS.md](docs/DECISIONS.md) (ADR-001 through ADR-007).
  - 13 normalized tables in private `dispatcher` schema + 6 transactional Postgres RPCs (vs. 17 tables).
  - 5 MVP n8n workflows with a parameterized Draft Pipeline (vs. 7 workflows).
  - Local Telegram `getUpdates` polling (no public HTTPS tunnel needed during local dev).

---

## Phased Milestones & Acceptance Criteria

| Milestone | Scope & Deliverables | Acceptance Gate | Status |
|---|---|---|---|
| **M0 — Preflight** | Local env audit, Git init, `.gitignore`, living docs (`BUILD_PLAN`, `BUILD_STATUS`, `DECISIONS`, `ARCHITECTURE`, `SETUP`), provider terms & pricing audit | `signalpulse-n8n` untouched; compliance blockers documented; zero live writes | **Completed** |
| **M1 — Local Stack & DB Foundation** | Pinned `docker.n8n.io/n8nio/n8n:3.4.1` on `127.0.0.1:5679`; Supabase `dispatcher` schema + RLS + transactional RPCs; deterministic JS helpers + unit tests + fixtures + secret scan | `5679` healthy across restart; Supabase advisors clean; all live DB invariants & Node unit tests pass; secret scan clean | **Completed** |
| **M2 — Dry-Run Vertical Slice** | Workflows `02` (fixture → Gemini → QA → immutable draft), `03` (Telegram polling, owner/chat auth, inline buttons, reply-to revision, `View sources`), `04` (`dry_run` publisher + ledger), `05` (error alerts + maintenance) | Owner triggers `/digest` from phone, requests a revision, verifies stale v1 button fails, approves v2, and receives mock dry-run receipt; zero X calls | **Completed** |
| **M3 — Compliant Research Pipeline** | Workflow `01-research-engine`: verify & enable primary RSS/Atom/GitHub/arXiv feeds, SSRF-safe fetch, ETag/Last-Modified cursors, URL canonicalization, dedup, freshness checks, budget gate (Grok `x_search` kept disabled until enabled later) | Verified events ingested with dates & provenance; duplicates merged; stale reruns excluded; source failure reports coverage gap | **Completed (Ready for Phone Check)** |
| **M4 — Both Series & Model Bake-Off** | Schedule dispatcher for both series, `battle_labs` writer & coverage rules, anonymized 10–15 packet offline bake-off (Gemini vs. Claude vs. OpenAI), full 22-case regression suite | Both formats match style guide; zero invented claims; default writer/fallback selected from measured cost/quality | **Next** |
| **M5 — Safe X Publishing** | Read-only `/2/users/me` check vs. `X_EXPECTED_USER_ID`, credit & entitlement check (decide X Premium single long-form vs. approved thread vs. manual fallback), owner-authorized live test post, `PUBLISH_UNKNOWN` reconciliation test | Exact approved payload published to `@TheAIDispatcher`, real `x_post_id` recorded, all negative/duplicate/fixture gates block live writes | Planned |
| **M6 — Local Pilot & Cost Audit** | >=2 real general digests + >=1 real Battle Labs cycle; measured `usage_ledger` report vs. \$15–\$30/mo envelope; `docs/OPERATIONS.md` & `docs/ACCEPTANCE_RESULTS.md` | Owner signs off on quality, review UX, reliability, and measured unit economics | Planned |
| **M7 — Production Migration (Deferred)** | Owner-approved VPS/host, HTTPS reverse proxy, Telegram webhook swap, backups & restore drill, kill-switch verification, disable local scheduler before cutover | Dry-run verified on production before enabling live publishing | Deferred |

---

## Planning Budget Envelope (\$15–\$30/month Target)

| Category | Estimated Monthly Range | Notes |
|---|---|---|
| Local n8n & Telegram Bot | \$0 | Self-hosted locally; Telegram Bot API is free |
| Supabase Postgres | \$0 | Free tier eligible for MVP volume |
| Primary RSS / GitHub / arXiv Feeds | \$0 | Deterministic polling every 6h |
| Paid Discovery (Grok `x_search`, M3+) | \$4–\$10 | Bounded calls ahead of drafts; exact tracking via `cost_in_usd_ticks` |
| Editorial & QA LLM (Gemini / M4 winner) | \$3–\$7 | ~20 issues/mo + revisions; single active writer in prod |
| X API v2 (`POST /2/tweets`, link-free) | <\$1 | ~\$0.015/post without URLs (~20 posts = ~\$0.30/mo); \$5 funded |
| Optional X Premium (if enabled for M5+) | ~\$8 | Evaluate in M5 if single long-form posts are preferred over threads/manual |
| **Budget Controls** | Warn @ \$15 / Throttle @ \$24 / Hard Stop @ \$30 | Tracked in `dispatcher.usage_ledger` + provider console limits |
