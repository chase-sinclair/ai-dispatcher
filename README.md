# The AI Dispatcher

Local-first, human-supervised AI editorial pipeline for **@TheAIDispatcher** on X.

**Promise:** Keep up with the AI industry in two minutes through four recurring editions, reviewed in Telegram before publication.

The first public edition launched manually on December 5, 2026. The project is in **M6 — Live Operations & Audience Growth** with live API publishing and unattended scheduling paused. See the [launch log](docs/LAUNCH_EDITORIAL.md#december-5-manual-launch).

## Quick Overview

- **Monday · Weekend AI News** covers Friday through the Monday research cutoff.
- **Wednesday · In Case You Missed AI** covers a rolling 72 hours.
- **Thursday · AI Rumors** covers recent attributable speculation when enough worthwhile leads are available.
- **Friday · AI Battle Labs** compares the competitive changes that mattered over the preceding seven days. All dates use Eastern Time. See the [M6 operating guide](docs/M6_EDITORIAL_OPERATIONS.md).
- **Editorial & Research Architecture (ADR-009 / ADR-010 / ADR-011):**
  - *Research:* The 18 direct sources and Gemini verification (`01`), exploratory Grok (`01b`), and rights-permitted editor-reviewed evidence for Rumors. Reuse eligible evidence across overlapping windows.
  - *Editorial:* Claude Opus 5.5 for initial drafts and Claude Sonnet 5.5 for Telegram revisions. One draft pipeline serves all four series.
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
