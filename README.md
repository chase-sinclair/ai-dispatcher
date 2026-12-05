# The AI Dispatcher

Local-first, human-supervised AI editorial pipeline for **@TheAIDispatcher** on X.

**Promise:** Keep up with the AI industry in two minutes, without spending all day on X—through two recurring editorial series reviewed and explicitly approved on Telegram before anything is published.

The first public edition launched manually on December 5, 2026. The project is in **M6 — Live Operations & Audience Growth** with live API publishing and unattended scheduling paused. See the [launch log](docs/LAUNCH_EDITORIAL.md#december-5-manual-launch).

## Quick Overview

- **Series 1 — In Case You Missed AI:** Broad 48-hour AI digest every two calendar days at `08:30 America/New_York`.
- **Series 2 — AI Battle Labs:** Competitive weekly recap every Monday at `09:00 America/New_York` covering `[prev Mon 00:00 ET, current Mon 00:00 ET)`.
- **Editorial & Research Architecture (ADR-009 / ADR-010 / ADR-011):**
  - *Research:* Official primary RSS/Atom/GitHub feeds (`01`, 6h idle poll + pre-draft) + isolated Grok social intelligence (`01b`, `grok-4.20-0309`, 90m overlap reuse & Monday 168h optimization) with non-grounded Gemini (`gemini-3.8-flash`) independent claim verification and physical restricted-lead firewall.
  - *Editorial (Configurable Option B Routing):* Anthropic Claude Opus 5.5 (`claude-opus-5-5`, `effort: "low"`) for General AI News and AI Battle Labs initial drafts; Claude Sonnet 5.5 (`claude-sonnet-5-5`, `effort: "low"`) for fast Telegram interactive revisions — with 1 bounded QA corrective retry and fail-closed `Retry feedback` / `Restore vN` recovery.
  - *Unattended Scheduling:* `06 - Editorial Scheduler` (`America/New_York` DST-safe due evaluation, single-window downtime catch-up, atomic leases, Telegram `/pause`, `/resume`, and `/spend` controls).
- **Editorial Control Plane:** Private Telegram bot (local dev via `getUpdates` polling; production via authenticated HTTPS webhook).
- **Orchestration:** Isolated local n8n v3.4.1 on `http://localhost:5679` (Docker project `ai-dispatcher`, completely isolated from `signalpulse-n8n` on `5678`).
- **State & Safety Gates:** Supabase Postgres 17 private `dispatcher` schema with immutable audit tables, Row-Level Security, and transactional state-machine RPCs.
- **Publishing Guardrails:** `DRY_RUN=true` and `PUBLISHING_ENABLED=false` by default. Live X publishing requires explicit owner approval in Milestone 5.

## Repository Map

```text
ai-dispatcher/
  PROJECT_HANDOFF.md         # Original product spec & handoff requirements
  README.md                  # Project overview & quickstart
  BUILD_PLAN.md              # Phased roadmap (M0–M8), architecture deltas, budget
  BUILD_STATUS.md            # Running status, verified checks, untested gaps, next step
  .env.example               # Non-secret configuration template
  docker-compose.yml         # Isolated n8n 3.4.1 container on 127.0.0.1:5679
  config/                    # Source registry, scoring rubrics, editorial style guide
  prompts/                   # Versioned LLM prompt templates
  database/migrations/       # Reproducible Supabase Postgres migrations & RPCs
  scripts/                   # Pure-JS deterministic helpers, secret scan, provider checks
  tests/                     # Synthetic fixtures & Node unit tests
  workflows/                 # Sanitized, inactive n8n workflow JSON exports (M2+)
  docs/                      # ADRs, architecture reference, local setup & ops runbooks
```

## Quickstart (Local Development)

1. Review [docs/SETUP.md](docs/SETUP.md) for credential and n8n onboarding steps.
2. Start the isolated local n8n stack:
   ```powershell
   docker compose -p ai-dispatcher config --quiet
   docker compose -p ai-dispatcher up -d
   ```
3. Open `http://localhost:5679`, create your local owner account, and enable **Settings → Instance-level MCP**.
4. Run local unit tests and secret scan:
   ```powershell
   npm test
   npm run scan:secrets
   ```
5. Verify Telegram bot + numeric owner/chat IDs and Gemini API models (read-only, zero generation cost):
   ```powershell
   npm run check:telegram
   npm run check:gemini
   ```

## Core Safety Invariants

- LLMs never hold X publishing credentials or publish tools.
- Every draft version, approval record, and published post row is immutable in Postgres.
- Synthetic fixture events (`is_fixture = true`, `rights_status = 'fixture_only'`) are blocked from non-dry-run publishing in both deterministic QA and Postgres RPCs.
- Duplicate callbacks, stale version approvals, expired approvals, and concurrent publish-worker races are enforced atomically in Postgres (`FOR UPDATE` / `SKIP LOCKED`).
- Ambiguous X API responses transition to `PUBLISH_UNKNOWN` for operator reconciliation—never blind auto-retry.
