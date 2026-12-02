# Sanitized n8n Workflow Exports

All files in this directory are exported inactive (`"active": false`) with instance-specific credential IDs and workflow IDs sanitized.

| File | Workflow Name | Purpose |
|---|---|---|
| `01-research-engine.json` | `01 - Research Engine` | Official RSS/Atom/GitHub primary feed ingestion with ETag/Last-Modified caching, SSRF guards, dedup, and Gemini claim verification |
| `01b-grok-social-intelligence.json` | `01b - Grok Social Intelligence` | Isolated two-pass hybrid Grok `x_search` + selective `web_search` + independent SSRF-safe HTTP fetch + Gemini non-X page verifier + physical ADR-004 firewall + atomic budget reservation/reconciliation |
| `02-draft-pipeline.json` | `02 - Draft Pipeline` | Parameterized `general` & `battle_labs` drafting and revision via Gemini (`v1_baseline` and `v2_refined` prompt profiles, `official_only` and `combined` source filters), deterministic QA, SHA-256 hashing, and Telegram previews |
| `03-telegram-editorial-assistant.json` | `03 - Telegram Editorial Assistant` | Authenticated owner Telegram command & callback router (`/research`, `/research social`, `/research full`, `/digest`, `/battle`, `/status`, `/pending`, `View sources` Evidence Packet + Restricted Social Radar, inline approve/revise/reject) |
| `04-publisher.json` | `04 - Safe Publisher` | `SKIP LOCKED` atomic job claim, `DRY_RUN_COMPLETE` ledger + receipt, fail-closed live X gate until M5 |
| `05-errors-maintenance.json` | `05 - Errors and Maintenance` | Secret-redacted error logging/alerts + hourly expiry of stale drafts/approvals, budget reservations, evidence, and 24h restricted social leads |
