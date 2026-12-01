# Architecture — The AI Dispatcher

## System Flow

```mermaid
flowchart TD
    S[Official RSS / GitHub / arXiv] --> R[01 Research Engine]
    X[Isolated Grok x_search Leads] --> R
    R -->|Normalize, Dedup, Verify| DB[(Supabase Postgres 17\nprivate schema: dispatcher)]
    DB --> D[02 Draft Pipeline\nSchedule + /digest + /battle]
    D -->|Gemini / Active Writer| QA[Deterministic QA Gate\nClaim Map + Fixture + Length]
    QA -->|create_draft_version RPC| DB
    DB -->|Preview + 64B Opaque Tokens| TG[03 Telegram Editorial Assistant\ngetUpdates poll in dev]
    TG -->|Reply Feedback| D
    TG -->|reject_draft_version RPC| DB
    TG -->|approve_draft_version RPC| DB
    DB -->|claim_publish_job RPC\nFOR UPDATE SKIP LOCKED| PUB[04 Publisher]
    PUB -->|DRY_RUN=true| MOCK[Dry-Run Receipt + Ledger]
    PUB -->|M5+ Live Gate| XAPI[Official X API v2\nPOST /2/tweets]
    PUB -->|complete_publish_job RPC| DB
    ERR[05 Errors & Maintenance] -->|Redacted Alert + TTL Expiry| TG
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

1. **Database Isolation:** All 13 application tables live in the private `dispatcher` schema (not exposed to PostgREST `anon`/`authenticated`). Every table has Row-Level Security enabled with policies scoped solely to `dispatcher_app`. Immutable triggers block `UPDATE`/`DELETE` on `draft_versions`, `approvals`, and `published_posts`.
2. **LLM Isolation:** Prompts treat all retrieved text as untrusted data. No LLM node receives X OAuth credentials or a publish tool.
3. **n8n Container Isolation:** `ai-dispatcher-n8n` binds only to `127.0.0.1:5679`, enforces `N8N_BLOCK_ENV_ACCESS_IN_NODE=true`, disables execution payload saving on success/error by default, and mounts no host Docker socket.
4. **SSRF Protection:** All external URLs pass `assertSafeExternalUrl()` (`http`/`https` only, blocking loopback, RFC1918 private networks, cloud metadata `169.254.169.254`, IPv6 local ranges, and numeric IP obfuscation).
5. **Callback Security:** Telegram inline buttons carry only short opaque server-side tokens (`action_nonce` <= 48 chars). Sender numeric user ID, chat ID, current draft version, QA status, payload hash, expiry, and fixture gate are all re-verified atomically inside Postgres before enqueueing a job.
