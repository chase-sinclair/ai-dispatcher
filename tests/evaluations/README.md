# Editorial Model Evaluations

This directory stores isolated offline evaluation datasets, frozen prompts, and raw benchmark artifacts (never mixed into the live publishing queue or `dispatcher.drafts`).

## Milestone 4.1 (`m4.1/`)
- `m4.1/frozen-datasets.json` — Four frozen, verified `permitted_primary` non-X datasets (`G1`, `G2`, `B1`, `B2`) exported from Supabase `dispatcher.news_events`.
- `m4.1/prompts/` — Frozen common editorial prompts (`general-writer-m4.1.md`, `battle-writer-m4.1.md`).
- `m4.1/raw-results.json` — Complete 28-draft benchmark output, randomized anonymous mapping, token counts, costs, latencies, and deterministic QA diagnostics.

### Generated Standalone Evaluation Reports
- **Blind Judging Document (share externally):** `docs/evaluations/M4.1_EDITORIAL_BLIND_EVALUATION.md`
- **Model Mapping & Technical Metrics (keep private until after blind judging):** `docs/evaluations/M4.1_MODEL_RESULTS.md`

### Re-running / Regenerating Docs
- Cost estimate dry run: `node scripts/m41-editorial-eval.mjs --dry-run`
- Regenerate Markdown reports from saved `raw-results.json`: `node scripts/m41-generate-docs.mjs`
