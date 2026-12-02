# Architecture — The AI Dispatcher

## System Flow

```mermaid
flowchart TD
    S[15 Official RSS / GitHub Feeds] --> R[01 Research Engine]
    R -->|Normalize, Dedup, Verify via Gemini| DB[(Supabase Postgres 17\nprivate schema: dispatcher)]
    X[Grok Pass A Curated + Pass B Pulse\nstore=false] --> G[01b Grok Social Intelligence\nIsolated Provider + Budget Lock]
    G -->|Clean Entity Queries\nZero X Text| W[Selective Grok web_search\nexcluded: x.com, twitter.com]
    W --> F[Independent SSRF-Safe HTTP Fetch]
    F -->|Fetched Non-X Page Text Only| GV[Gemini Claim, Date & Landing-Page Verifier]
    GV -->|Verified Eligible Events\npermitted_primary / secondary| DB
    G -.->|Corroborated X-Only Leads\n24h TTL, No Verbatim Bodies| RADAR[(social_leads_restricted\nPhysical Firewall Table)]
    DB -->|Eligible Verified Events Only\nNEVER reads social_leads_restricted| D[02 Draft Pipeline\ngeneral / battle_labs / revise]
    D -->|Gemini without Search Grounding| QA[Deterministic QA Gate\nClaim Map + Rights + Fixture + Length]
    QA -->|create_draft_version RPC| DB
    DB -->|Preview + 64B Opaque Tokens| TG[03 Telegram Editorial Assistant\ngetUpdates poll in dev]
    RADAR -.->|Private View Sources Footer Only| TG
    TG -->|Reply Feedback| D
    TG -->|reject_draft_version RPC| DB
    TG -->|approve_draft_version RPC| DB
    DB -->|claim_publish_job RPC\nFOR UPDATE SKIP LOCKED| PUB[04 Safe Publisher]
    PUB -->|DRY_RUN=true| MOCK[Dry-Run Receipt + Ledger]
    PUB -->|M5+ Live Gate| XAPI[Official X API v2\nPOST /2/tweets]
    PUB -->|complete_publish_job RPC| DB
    ERR[05 Errors & Maintenance] -->|Redacted Alert + Hourly TTL Purge| TG
```

## Draft & Publish State Machine

```text
DRAFT ──(qa_passed=true)──> AWAITING_REVIEW
                               │
     ┌─────────────────────────┼──────────────────────────┐
     ▼                         ▼                          ▼
REVISION_REQUESTED          REJECTED / EXPIRED         APPROVED (publish_jobs: QUEUED)
     │                                                    │
     └──(create_draft_version: v+1,                       ▼ (claim_publish_job RPC)
         invalidates old tokens)──> AWAITING_REVIEW    PUBLISHING (publish_jobs: CLAIMED)
                                                          │
                       ┌──────────────────┬───────────────┼──────────────┐
                       ▼                  ▼               ▼              ▼
                DRY_RUN_COMPLETE      PUBLISHED     MANUAL_PENDING   PUBLISH_UNKNOWN / FAILED
                                                                     (operator reconcile only)
```

## Security & Compliance Boundaries

1. **Database Isolation & Physical Rights Firewall:** All 17 application tables live in the private `dispatcher` schema (not exposed to PostgREST `anon`/`authenticated`). Every table has Row-Level Security enabled scoped solely to `dispatcher_app`. Unverified X-only corroborated leads are physically segregated in `dispatcher.social_leads_restricted` (24h strict TTL, no raw X bodies) and are NEVER queried by `02 - Draft Pipeline` or Gemini; human approval cannot promote restricted leads into drafts.
2. **Orthogonal Verification & Attribution:** `news_events` tracks four separate dimensions: `verification_status` (`confirmed`, `credible_report`, etc.), `source_credibility` (`official_primary`, `independent_benchmark`, `independent_research`, `credible_secondary_journalism`, etc.), `rights_status` / `evidence_rights_tier`, and editorial scores (`general_score`, `battle_score`), plus `story_cluster_key` to link multi-stage evolving stories without suppressing new developments.
3. **LLM Isolation (ADR-004 & ADR-009):** Prompts treat all retrieved text strictly as untrusted data. Only independently fetched non-X web pages (or official RSS feeds) are passed to Gemini (`builtInTools: {}`); raw X post bodies and X-derived summaries are never forwarded to Gemini. No LLM node receives X OAuth credentials or a publish tool.
4. **Provider Isolation & Budget Reservations:** `01b - Grok Social Intelligence` is completely isolated from `01 - Research Engine` behind `grok_research_enabled`, a dedicated `grok_monthly_budget_usd` (\$10) sub-cap, and Postgres advisory-locked single-flight reservations (`reserve_provider_budget` / `reconcile_provider_budget`) with a conservative \$0.60/run hold accounting for variable `x_posts_fetched`.
5. **n8n Container Isolation & Zero Execution Retention:** `ai-dispatcher-n8n` binds strictly to `127.0.0.1:5679` (leaving `signalpulse-n8n` on `5678` untouched), enforces `N8N_BLOCK_ENV_ACCESS_IN_NODE=true`, `NODE_OPTIONS=--dns-result-order=ipv4first`, `EXECUTIONS_DATA_SAVE_ON_SUCCESS=none`, `EXECUTIONS_DATA_SAVE_ON_ERROR=none`, and `EXECUTIONS_DATA_SAVE_MANUAL_EXECUTIONS=false` (plus per-workflow `saveManualExecutions: false` and `saveExecutionProgress: false`).
6. **SSRF Protection & Callback Security:** All external URLs pass SSRF validation (`http`/`https` only, blocking loopback, RFC1918, `169.254.169.254`, IPv6 local/ULA, and X/t.co redirect traps for non-X evidence). Telegram inline buttons carry only opaque server-side nonces verified atomically in Postgres.
