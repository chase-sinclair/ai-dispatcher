# Build Plan — The AI Dispatcher

**Last Updated:** 2026-12-02  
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
- **Approved Architecture Refinements:** See [docs/DECISIONS.md](docs/DECISIONS.md) (ADR-001 through ADR-009).
  - Normalized tables in private `dispatcher` schema + transactional Postgres RPCs.
  - Modular n8n workflows (`01`, `01b`, `02`, `03`, `04`, `05`) with a parameterized Draft Pipeline and isolated Grok social provider.
  - Local Telegram `getUpdates` polling (no public HTTPS tunnel needed during local dev).
- **Milestone Definition of Done (Git Synchronization):** Every completed milestone must pass `npm test` and `npm run scan:secrets`, verify that credentials, `.env` files, restricted research data, execution logs, and sensitive artifacts are excluded from staged files and Git history, create a clean checkpoint commit, push to `origin/main`, verify local/remote synchronization, and include the commit hash and synchronization status in the milestone completion report.

---

## Phased Milestones & Acceptance Criteria

| Milestone | Scope & Deliverables | Acceptance Gate | Status |
|---|---|---|---|
| **M0 — Preflight** | Local env audit, Git init, `.gitignore`, living docs (`BUILD_PLAN`, `BUILD_STATUS`, `DECISIONS`, `ARCHITECTURE`, `SETUP`), provider terms & pricing audit | `signalpulse-n8n` untouched; compliance blockers documented; zero live writes | **Completed** |
| **M1 — Local Stack & DB Foundation** | Pinned `docker.n8n.io/n8nio/n8n:3.4.1` on `127.0.0.1:5679`; Supabase `dispatcher` schema + RLS + transactional RPCs; deterministic JS helpers + unit tests + fixtures + secret scan | `5679` healthy across restart; Supabase advisors clean; all live DB invariants & Node unit tests pass; secret scan clean | **Completed** |
| **M2 — Dry-Run Vertical Slice** | Workflows `02` (fixture → Gemini → QA → immutable draft), `03` (Telegram polling, owner/chat auth, inline buttons, reply-to revision, `View sources`), `04` (`dry_run` publisher + ledger), `05` (error alerts + maintenance) | Owner triggers `/digest` from phone, requests a revision, verifies stale v1 button fails, approves v2, and receives mock dry-run receipt; zero X calls | **Completed** |
| **M3 — Compliant Research Pipeline** | Workflow `01-research-engine`: verify & enable primary RSS/Atom/GitHub/arXiv feeds, SSRF-safe fetch, ETag/Last-Modified cursors, URL canonicalization, dedup, freshness checks, budget gate | Verified events ingested with dates & provenance; duplicates merged; stale reruns excluded; source failure reports coverage gap | **Completed** |
| **M3B.1–3B.4 — Grok Social Intelligence & Editorial Validation** | Isolated `01b-grok-social-intelligence` (two-pass hybrid `x_search` + selective `web_search` + independent HTTP fetch + Gemini non-X claim/date/landing-page verifier); migration `005` (`social_leads_restricted` firewall, `budget_reservations`, orthogonal classifications); refined `v2_refined` General & Battle Labs prompts; Telegram `/research social`, `/research full`, enhanced `/status` & Evidence Packet; controlled official-only vs. combined comparison | Controlled comparison & refined drafts delivered via Telegram; Grok discoveries verified & deduplicated; zero restricted X leakage; budget lock & zero execution retention verified; `aws-ml-blog` IPv4 fixed | **Completed** |
| **M4 — Scheduling, Model Bake-Off & Regression Suite** | Automated schedule triggers (`08:30 ET` every 2 days / `Mon 09:00 ET`), anonymized 10–15 packet offline bake-off (Gemini vs. Claude vs. OpenAI), full 22-case regression suite | Both formats match style guide on schedule; zero invented claims; default writer/fallback selected from measured cost/quality | **Next** |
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
