# Sanitized n8n Workflow Exports

All files in this directory are exported inactive (`"active": false`) with instance-specific credential IDs, webhook IDs, and workflow IDs sanitized.

| File | Workflow Name | Purpose |
|---|---|---|
| `01-research-engine.json` | `01 - Research Engine` | Official RSS/Atom/GitHub primary feed ingestion (15 feeds) with ETag/Last-Modified caching, SSRF guards, dedup, budget cap, and Gemini claim verification |
| `01b-grok-social-intelligence.json` | `01b - Grok Social Intelligence` | Isolated two-pass hybrid Grok `x_search` + selective `web_search` + independent SSRF-safe HTTP fetch + Gemini non-X page verifier + physical ADR-004 firewall + atomic budget reservation/reconciliation |
| `02-draft-pipeline.json` | `02 - Draft Pipeline` | Configurable Anthropic Option B drafting/revision (Opus 5.5 drafts, Sonnet 5.5 revisions, `effort: "low"`), pre-call Anthropic budget reservation, duplicate/insufficient-news skip, provider failure alerting, 1 bounded QA corrective retry, SHA-256 hashing, and Telegram previews / fail-closed recovery controls |
| `03-telegram-editorial-assistant.json` | `03 - Telegram Editorial Assistant` | Authenticated owner Telegram command & callback router (`/research`, `/research social`, `/research full`, `/digest`, `/battle`, `/status`, `/spend`, `/pending`, `/pause`, `/resume`, `/help`, `View sources` Evidence Packet + Restricted Social Radar, inline approve/revise/restore/reject) |
| `04-publisher.json` | `04 - Safe Publisher` | `SKIP LOCKED` atomic job claim, `DRY_RUN_COMPLETE` ledger + receipt, fail-closed live X gate until M5 |
| `05-errors-maintenance.json` | `05 - Errors and Maintenance` | Secret-redacted error logging/alerts + hourly maintenance: stale draft/token/evidence/restricted-lead expiry, interrupted-run & expired-lease recovery (`recover_stale_runtime_state`), daily-throttled budget warnings, and `PUBLISH_UNKNOWN` alerts |
| `06-editorial-scheduler.json` | `06 - Editorial Scheduler` | Unattended 15-minute `America/New_York` DST-safe scheduler for General AI News (every 2d 08:30 ET), AI Battle Labs (Mon 09:00 ET), and 6h cheap official feed refresh, with research overlap reuse, atomic schedule leases, single-window downtime catch-up, and failure backoff |
