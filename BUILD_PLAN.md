# Build Plan — The AI Dispatcher

**Last Updated:** 2026-12-02  
**Target Operating Budget:** \$15–\$30/month (planning envelope; local-first MVP incurs near-\$0 infrastructure cost)  
**Repository:** `https://github.com/chase-sinclair/ai-dispatcher.git`

---

## Confirmed Owner Decisions

- **Account:** `@TheAIDispatcher` (numeric ID `2122420274880466944`; upgraded to **X Plus at \$8/month** — Premium at \$30/month deferred until the account demonstrates sufficient promise; X API v2 reports `subscription_type: "Premium"` / `verified_type: "blue"`, unlocking `25,000`-char single long-form API posts; least-privilege OAuth 2.0 PKCE configured; \$10 prepaid X API credits = \$5 funded + \$5 bonus; URLs omitted from main X post body by default per ADR-005).
- **Schedule (`America/New_York`, DST-safe via `06 - Editorial Scheduler` & `dispatcher.series_schedules`):**
  - *In Case You Missed AI*: Every 2 local calendar days at `08:30 ET` (48h core window + 12h late discovery lookback; 47h/49h across DST).
  - *AI Battle Labs*: Mondays at `09:00 ET` (`[prev Mon 00:00 ET, Mon 00:00 ET)`).
  - Background official feed polling: every `6 hours` when idle; pre-draft research reused within `90 minutes` (with Monday overlap 168h optimization).
  - Approval expiry TTL: `24 hours`.
- **Editorial Architecture (ADR-010 Option B — Approved & Live):**
  - *General AI News:* `claude-opus-5-5` (`effort: "low"`)
  - *AI Battle Labs:* `claude-opus-5-5` (`effort: "low"`)
  - *Telegram Revisions:* `claude-sonnet-5-5` (`effort: "low"`)
  - *Research (Preserved):* Official primary feeds (`01`) + isolated Grok social intelligence (`01b`, `grok-4.20-0309`, \$10/mo sub-cap) + Gemini `gemini-3.8-flash` non-grounded verifier.
- **Approved Architecture Refinements:** See [docs/DECISIONS.md](docs/DECISIONS.md) (ADR-001 through ADR-011).
  - Normalized tables in private `dispatcher` schema + transactional `SECURITY INVOKER` Postgres RPCs.
  - Modular n8n workflows (`01`, `01b`, `02`, `03`, `04`, `05`, `06`) with parameterized Draft Pipeline, isolated Grok social provider, unattended DST-safe scheduler, and fail-closed QA recovery.
  - Local Telegram `getUpdates` polling (`scripts/telegram-poller.mjs`, zero public tunnel needed during local dev) with full operational controls (`/status`, `/spend`, `/pending`, `/pause`, `/resume`, `/research`, `/digest`, `/battle`).
- **Milestone Definition of Done (Git Synchronization):** Every completed milestone must pass `npm test` and `npm run scan:secrets`, verify that credentials, `.env` files, restricted research data, execution logs, and sensitive artifacts are excluded from staged files and Git history, create a clean checkpoint commit, push to `origin/main`, verify local/remote synchronization, and include the commit hash and synchronization status in the milestone completion report.

---

## Phased Milestones & Acceptance Criteria

| Milestone | Scope & Deliverables | Acceptance Gate | Status |
|---|---|---|---|
| **M0 — Preflight** | Local env audit, Git init, `.gitignore`, living docs (`BUILD_PLAN`, `BUILD_STATUS`, `DECISIONS`, `ARCHITECTURE`, `SETUP`), provider terms & pricing audit | `signalpulse-n8n` untouched; compliance blockers documented; zero live writes | **Completed** |
| **M1 — Local Stack & DB Foundation** | Pinned `docker.n8n.io/n8nio/n8n:3.4.1` on `127.0.0.1:5679`; Supabase `dispatcher` schema + RLS + transactional RPCs; deterministic JS helpers + unit tests + fixtures + secret scan | `5679` healthy across restart; Supabase advisors clean; all live DB invariants & Node unit tests pass; secret scan clean | **Completed** |
| **M2 — Dry-Run Vertical Slice** | Workflows `02` (fixture → editorial → QA → immutable draft), `03` (Telegram polling, owner/chat auth, inline buttons, reply-to revision, `View sources`), `04` (`dry_run` publisher + ledger), `05` (error alerts + maintenance) | Owner triggers `/digest` from phone, requests a revision, verifies stale v1 button fails, approves v2, and receives mock dry-run receipt; zero X calls | **Completed** |
| **M3 — Compliant Research Pipeline** | Workflow `01-research-engine`: verify & enable 15 primary RSS/Atom/GitHub feeds, SSRF-safe fetch, ETag/Last-Modified cursors, URL canonicalization, dedup, freshness checks, budget gate | Verified events ingested with dates & provenance; duplicates merged; stale reruns excluded; source failure reports coverage gap | **Completed** |
| **M3B.1–3B.4 — Grok Social Intelligence & Editorial Validation** | Isolated `01b-grok-social-intelligence` (two-pass hybrid `x_search` + selective `web_search` + independent HTTP fetch + Gemini non-X verifier); migration `005` (`social_leads_restricted` firewall, `budget_reservations`, orthogonal classifications); Telegram `/research social`, `/research full`, enhanced `/status` & Evidence Packet; controlled comparison | Controlled comparison & refined drafts delivered via Telegram; Grok discoveries verified & deduplicated; zero restricted X leakage; budget lock & zero execution retention verified; `aws-ml-blog` IPv4 fixed | **Completed** |
| **M4.1 — Editorial Model Evaluation** | Live API verification + isolated offline 7-model blind benchmark (Opus 5.5, Sonnet 5.5, Gemini 4 Argon/Carbon/Neon, GPT-6.2 Sol, Gemini 3.8 Flash; 28/28 first-pass QA pass, \$1.47 spend) + consolidated ChatGPT/Claude/Gemini blind judging | Overall winner & strongest alternative identified empirically (Opus 5.5 #1 @ 30 pts, Sonnet 5.5 #2 @ 20 pts) | **Completed** |
| **M4.2 — Editorial Prompt Optimization & Option B Integration** | Upgraded style guide (`v2.0`) & prompts (`v3.0.1`/`v2.0.1`); focused Opus vs. Sonnet validation (14/14 QA pass); configurable Option B routing (`006_m42_editorial_routing_config.sql`, ADR-010); programmatic char-limit QA enforcement; live Telegram multi-turn handoff, stale approval block, dry-run publish & review drafts | Opus drafts + Sonnet revisions verified live on Telegram; cross-model voice & grounding preserved; char-limit gate fail-closed; \$2.04 / \$5.00 budget | **Completed** |
| **M4.3 — Automated Scheduling & Operational Reliability** | `06 - Editorial Scheduler` (`America/New_York` DST-safe 2d `08:30 ET` General / Mon `09:00 ET` Battle Labs / 6h official feed refresh, research overlap reuse, single-window downtime catch-up, atomic leases); migration `007`; pre-call Anthropic budget gate (including retries); 1 bounded QA corrective retry + fail-closed recovery (`Retry feedback` & atomic `Restore vN`); Telegram `/pause`, `/resume`, `/spend`; `05` interrupted-run & lease recovery; full operational regression suite | Both scheduled series, overlap reuse, duplicate prevention, quiet-cycle skip, budget cap (including retry), bounded retry, restore/retry-feedback recovery, maintenance recovery & dry-run publish verified live; 20/20 unit tests & secret scan clean; \$1.04 / \$5.00 budget; live X disabled | **Completed** |
| **M5 — Safe X Publishing (In Progress)** | Preflight (schedule verification, window-coverage research reuse, temporary schedule pause), X OAuth 2.0 PKCE + X Plus (\$8/mo) 25k long-form entitlement verification, `04 - Safe Publisher` live integration (dry-run/live mode isolation, `PUBLISH_UNKNOWN` reconciliation, launch metadata retention), Style Guide v3.0 pre-launch refinement, negative-path `N1–N8` tests, owner-authorized first live post & readback verification | Exact approved payload published to `@TheAIDispatcher`, real `x_post_id` + launch metadata recorded, live body readback matches approved payload, all negative/duplicate/fixture gates block live writes | **In Progress (Awaiting Final Post Approval)** |
| **M6 — Local Pilot & Cost Audit** | >=2 real general digests + >=1 real Battle Labs cycle; measured `usage_ledger` report vs. \$15–\$30/mo envelope; `docs/OPERATIONS.md` & `docs/ACCEPTANCE_RESULTS.md`; track logged research quality improvements (including primary-source resolution for essays/reports initially surfaced via secondary coverage) | Owner signs off on quality, review UX, reliability, and measured unit economics | Planned |
| **M7 — Production Migration & Deployment** | Owner-approved VPS/host, HTTPS reverse proxy, Telegram webhook swap, backups & restore drill, kill-switch verification, disable local scheduler (`06`) before cutover | Dry-run verified on production before enabling live publishing | Planned |
| **M8 — Audience Growth, Engagement & Editorial Intelligence (Post-Launch)** | Organic reach/engagement research, new content format evaluation, n8n + Supabase X analytics pipeline (subject to verified API access/cost), post-level metric + editorial metadata tracking, controlled experiments, weekly Telegram growth intelligence reports, human-approved editorial feedback loop, and exploratory **M8.6** (Grok Bot [prioritized], Meta Muse & permission-restricted MCP interface) | Verified analytics pipeline & weekly Telegram intelligence reports live; editorial improvements human-approved; all factual grounding, data-rights, budget, and publishing safeguards preserved | Planned (Post-Launch) |

---

## Post-Launch Milestone Detail: M8 — Audience Growth, Engagement & Editorial Intelligence

> **Status:** Planned (Post-Launch, following **M6 Local Pilot** and **M7 Production Migration**). Do not begin M8 implementation yet or expand current milestone scope. Immediate priority is **M5 — Safe X Publishing**.

**Objective:** Maximize organic reach, engagement, follower growth, and long-term audience retention through evidence-driven content strategy and continuous editorial improvement.

### Tentative Scope
- **M8.1 Growth & Platform Research:** Research successful AI-focused X accounts, current recommendation systems, organic growth strategies, content formats, and audience engagement practices.
- **M8.2 Content Format Evaluation:** Evaluate additional content types, including breaking AI news, standalone commentary, benchmark visualizations, and human-led community engagement.
- **M8.3 Automated X Performance Analytics Pipeline:** Build an n8n + Supabase analytics pipeline, subject to verified X API access, permissions, and costs.
- **M8.4 Editorial Telemetry, Attribution & Experiments:** Track post-level engagement metrics alongside editorial characteristics, publishing times, topics, prompt versions, and human revisions; run controlled experiments where practical.
- **M8.5 Weekly Growth Intelligence Reports & Human-Approved Feedback Loop:** Deliver automated weekly growth intelligence reports via Telegram and recommend editorial/prompt improvements with mandatory human approval.
- **M8.6 Exploratory — External Growth & Intelligence Agents (Grok Bot, Meta Muse & Restricted MCP):**
  - **Grok Bot (Prioritized):** Evaluate as a persistent, specialized agent for X trend monitoring, identifying relevant engagement opportunities, competitor analysis, audience development, and proactive content recommendations.
  - **Meta Muse:** Evaluate for broader market research, creative content development, and potential cross-platform expansion.
  - **Permission-Restricted MCP Interface:** Investigate a lightweight, read/submit-restricted MCP interface allowing external agents to access published content history, editorial metadata, and permitted performance analytics, and to submit candidate story leads or content recommendations.
  - **Scope Boundary:** Exploratory post-launch enhancement only — not a dependency for the core product.

### Safeguards & M5 Launch-Readiness Requirement
- **Preserved Guardrails:** Maintain factual grounding, editorial credibility, platform compliance, research verification, data rights, budget controls, and human approval safeguards. External agents must **never** bypass the publishing pipeline.
- **M5 Data Retention:** During **M5**, ensure published post IDs (`x_post_id`), timestamps, and relevant editorial metadata (prompt versions, topics, revision history) are retained so performance data can be collected from launch.

---

## Logged Future Research Quality Improvements (Backlog — Do Not Expand M5)
- **Primary-Source Resolution for Secondary-Surfaced Stories:** During M5 pre-launch review (2026-12-02), two stories (`anthropic-delays-next-model-pretraining` and `hugging-face-fall-2026-state-of-open-source-report`) were initially surfaced via secondary coverage (`techcrunch.com`, `aiholics.com`) even though canonical primary sources existed (`https://darioamodei.com/post/we-must-pace-the-frontier-part-2` and `https://huggingface.co/blog/huggingface/state-of-os-hf-fall-2026`). Future improvement: add primary-source link following / expanded primary blog feed coverage so canonical first-party essays and reports are discovered automatically before falling back to secondary journalism.

---

## Planning Budget Envelope (\$15–\$30/month Target)

| Category | Estimated Monthly Range | Notes |
|---|---|---|
| Local n8n & Telegram Bot | \$0 | Self-hosted locally; Telegram Bot API is free |
| Supabase Postgres | \$0 | Free tier eligible for MVP volume |
| Primary RSS / GitHub Feeds (`01` + Gemini verifier) | <\$0.50 | Deterministic polling every 6h; 304 cache skips LLM on zero new items |
| Paid Discovery (Grok `x_search` + selective `web_search`, `01b`) | \$6.00–\$8.00 | Pre-draft runs with 90m reuse + Monday overlap 168h reuse; \$10/mo hard sub-cap |
| Editorial & Revision LLM (Anthropic Option B: Opus 5.5 + Sonnet 5.5) | \$2.60–\$3.50 | ~15 General + ~4 Battle Labs drafts + ~15–25 revisions + occasional QA retry |
| X API v2 (`POST /2/tweets`, link-free) | <\$1.00 | ~\$0.015/post without URLs (~20 posts = ~\$0.30/mo); \$10 prepaid credits (\$5 funded + \$5 bonus) |
| X Plus Subscription (Active, M5+) | \$8.00 | Active on `@TheAIDispatcher` (unlocks 25,000-char single long-form API posts); X Premium (\$30/mo) deferred until account demonstrates sufficient promise |
| **Projected Steady-State Total (API + X Plus)** | **~\$17.50–\$20.50/mo** | Inside \$15–\$30/mo envelope (API-only steady state: ~\$9.50–\$12.50/mo) |
| **Budget Controls** | Warn @ \$15 (daily-throttled) / Hard Stop @ \$30 (Grok sub-cap @ \$10) | Enforced atomically in `dispatcher.budget_reservations` + `usage_ledger` (including retries) |
