# Grok-only AI Rumors

**December 8, 2026.** V3 is the selected direction for AI Rumors, and the paid experimental phase is complete. Production implementation is pending clarification of the applicable data-handling and publication permissions. The current `/rumors` route, scheduler and publisher still use their existing configuration.

## Trial results

All four requests ran December 8 EST. Costs are per request and latency is the provider round trip. The run and usage ledgers corroborate the measurements. The ledger stores costs to six decimal places. The table uses the original reported precision.

| Run | Cutoff (EST) | Approach | X searches / posts fetched | Latency | Actual API cost | Editorial finding |
| --- | --- | --- | ---: | ---: | ---: | --- |
| 68 | 10:57:56 a.m. | Original structured response | 3 / 24 | 62.7 s | $0.16738980 | The API completed, but the extraction and strict parsing path yielded no reviewable edition. Editorial quality could not be assessed. |
| 69 | 11:06:53 a.m. | Plain text and native citations | 1 / 10 | 43.0 s | $0.07368750 | Five items. Three covered conventional news. One had a strong unannounced-model clue and one bundled unrelated rumors. |
| 70 | 11:18:36 a.m. | Stricter rumor eligibility and two time slices | 2 / 12 | 42.9 s | $0.08645025 | Three items. A model listing and a hardware benchmark sighting qualified. A reported research result needed a distinct future claim. Eight citations were in the older slice, with the oldest only 12 hours 17 minutes old. |
| 71 | 3:20:11 p.m. | V3, four targeted discovery queries | 4 / 32 | 53.2 s | $0.21251270 | Four numbered items centered on unconfirmed developments. A concrete artifact and a reported consumer test were the strongest leads. A routing claim needed a freshness check and a one-user interface sighting needed source review. |

Total paid trial cost **$0.54004025**. V3 used **$0.1600** for X Search and **$0.05251270** for model usage. Its `$0.60` reservation reconciled. All trials reported zero paid web searches and zero X profiles. V3 ran one keyword search per planned category, with no fifth call. It returned 32 distinct in-window native citations, 30 in the preferred 12 hours and two in the older slice. The provider exposed an aggregate fetch count, with no per-query counts. Four selected rumors were reviewable. The output omitted the full candidate and reject lists, so the overall discovered and excluded counts are unknown.

**Why V3.** It yielded 32 fetched posts versus 12 in the stricter preceding trial and offered more varied, concrete future-facing leads. The extra **$0.12606245** and **10.3 seconds** bought a materially wider pool to evaluate. Different cutoffs and one run per configuration limit causal conclusions. These were private editorial assessments. Audience response and repeatable weekly yield remain unmeasured.

## Proposed production flow

1. **Preserve the V3 generation request.** Pin the [trial request](#approved-v3-request) and reuse its Responses API builder and assistant/citation extraction. Keep `grok-4.20-0309-reasoning`, one X-only request, four targeted keyword queries, and the optional fifth query only for a specific coverage gap. Use the dedicated Rumors watchlist of `@testingcatalog`, `@elder_plinius`, `@scaling01` and `@synthwavedd` in its own query. Broad search stays open to other accounts. Retain calendar-date API bounds, second-level query bounds and exact timestamp checks on citations. Rank substantive evidence from the latest 12 hours first, with a 24-hour maximum and older rumors eligible only with a material new signal in-window. Keep the exact caption, numbered headlines and one or two supporting lines per item. Three to six is the target. A shorter edition is valid, and zero qualified items is a quiet cycle. [X Search date filters](https://docs.grok.com/developers/tools/x-search)
2. **Use one isolated n8n route.** Put the Rumors branch ahead of the shared event loader and Claude calls in [02 Draft Pipeline](../workflows/02-draft-pipeline.json). Both the authenticated Telegram `/rumors` command in [03](../workflows/03-telegram-editorial-assistant.json) and the Rumors series in [06](../workflows/06-editorial-scheduler.json) can call that route. Skip scheduled pre-research for this branch because the V3 request already searches and drafts. Reuse the scheduler's ET configuration and lease. For a delayed execution, use a fresh execution-time cutoff and coalesce to one run. Keep a scheduled slot key for deduplication even though the actual cutoff moves. Reuse only a still-reviewable V3 version for a replay of the same request or slot. Shared research-watermark and overlap reuse do not apply to this route. Keep the existing route as the default until a separate cutover decision, and pin each draft's route at creation so old approvals and revisions cannot cross providers.
3. **Reconcile billing before judging the copy.** Reuse `reserve_provider_budget`, the xAI single-flight and `grok_attempts` checkpoint, `workflow_runs`, and `usage_ledger`. Reserve **$0.60** before each research request. Reuse the same admission path for each operator-requested revision. Start with the same conservative hold and record generation and revision as separate operations. Reconcile provider-reported cost ticks once even if the result is quiet, incomplete or fails editorial QA. Missing usage leaves an unresolved checkpoint for reconciliation and blocks further xAI admission. An automated retry, including a scheduler retry of a slot that has already sent a request, must never initiate a second paid call. Keep the $7 aggregate API cap and $10 xAI subcap.
4. **Review locally, revise with Grok.** Reuse this experiment's expiring private review and the existing Telegram owner checks, callback/reply binding and approval version checks. Telegram can notify the owner of a ready, quiet, failed or expired draft. Use only a content-free notification and an owner-local review entry point under the current controls. The reviewer sees exact text and permitted source references, including native links, timestamps and caveats, and checks that each story has a material new signal. V3 notes used ordinal markers that did not match native citation order. Bind item references only on a unique match to a native annotation and flag missing or ambiguous matches for editorial review. Unparseable text can be inspected privately where permitted, with approval disabled. Give a requested edit its own fresh Grok request with tools off, `store:false`, the exact retained draft, minimal permitted attribution context and the editor's instructions. A revision can tighten or remove existing material. Any request for fresh evidence is a separate research decision. Revalidate formatting and per-item attribution, and require fresh approval on the revised version. Keep failed output private and the last eligible version available until expiry.

## Draft retention and database implications

The current [immutable version table](../database/migrations/001_init.sql) stores the full text, payload and claim map. [Versioned Telegram callbacks](../workflows/03-telegram-editorial-assistant.json) and publishing jobs reference those rows. The existing Rumors intake writes operator-reviewed, rights-permitted evidence to the event model. Both assumptions need an explicit branch for V3.

- **Keep only control records in the shared database.** Reuse draft IDs, monotonically increasing versions, content hashes, route, QA flags, timestamps and reviewer actions. Add a small metadata-only representation for the Grok route and pin its expiry and provenance. Reuse the existing version and token records where feasible, with a constraint for metadata-only versions and route-specific approval and restore behavior. The shared database should hold no Grok-only draft body, source notes, citation packet, screenshots, raw output or feedback containing restricted material. There is no need to extend the general evidence schema or write V3 results to `news_events`, `evidence` or the shared social radar.
- **Confirm the retention allowance.** Establish which draft text, citations and notes may be processed, cached and sent back to Grok for revision, and for how long. The proposed baseline is an owner-local in-memory cache, with browser caching disabled. It expires at the earlier of the allowed period and 24 hours after the original cutoff. Any durable recovery copy would need explicit permission for its storage location, lifetime and deletion from backups.
- **Recover status after a restart.** If the preview cache is lost, mark the affected versions unavailable, invalidate their actions and surface the loss in Telegram. Preserve permitted control metadata, usage and approval history. Reconcile any unresolved billing before admitting another xAI call. A restart or replay of a sent slot must never create another paid request. Scheduled runs still need the local n8n host, and inbound controls still need the existing Telegram poller. Check private review availability before spending.
- **Enforce revision expiry.** Each revision inherits the original draft deadline. Check the owner, version, hash, expiry and preview availability before reserving budget. If the version expires while Grok is responding, reconcile the charge and discard the returned copy without creating a new version or issuing approval actions. Expire both content and outstanding actions at the deadline.
- **Keep the provider boundary fail-closed.** Discard raw tool results, reasoning and media after extraction. Keep restricted material out of Claude, Gemini, shared evidence, saved n8n executions, worker logs, error messages and Telegram messages. A new stateless revision request sends only the content allowed for Grok to receive. `store:false` prevents response-ID continuation. Runs 70 and 71 returned a header showing ZDR off, so the provider's documented default audit retention applied separately from our local expiry. [API retention](https://docs.grok.com/developers/faq/security) · [Responses continuation](https://docs.grok.com/developers/advanced-api-usage/troubleshooting-reasoning)
- **Approval is editorial only while rights are unresolved.** Reuse owner authentication, Reject, and version-specific approval semantics without invoking the current approval RPC's publish-job creation for this route. Add an explicit route/rights check at the queue and final authorization boundaries, including for versions with no shared event IDs. A dry-run rehearsal can be supported after the review flow is authorized, using the exact approved version and an immutable hash/status receipt. Public copy packets, manual handoff for publication and X API writes are blocked pending clearance and separate authorization.

## Recurring cost and acceptance

**Estimate:** $0.17–$0.27 for one V3 generation and **$0.68–$1.35** for four to five weekly editions, before requested revisions. At V3's measured price that is roughly $0.85–$1.06 a month. This replaces the current Rumors research-and-draft cost in the existing operating plan. A no-search revision adds token charges and has no measured cost yet. Search is billed per fetched item and actual usage varies. The $0.60 hold is admission headroom. The $7 aggregate API cap, $15 preferred all-in target including the $8 X subscription and $20 planning ceiling still apply. [API pricing](https://docs.grok.com/developers/pricing)

**Before cutover:** Test with synthetic responses and a local dry-run rehearsal. Cover exact V3 request parity, 12- and 24-hour boundaries, partial and malformed output, native citation mapping, one- and zero-item editions, no unintended provider/tool calls, duplicate command and scheduler races, budget denial, timeout and unknown billing, exact-once ledger updates, versioned Grok edits, stale actions, expired or lost previews, and end-to-end content isolation in the database, Telegram and logs. Add a publisher regression for an isolated draft with an empty event array. Keep the existing news and Battle Labs paths in the regression suite. Production end-to-end generation, revision and scheduled delivery remain untested.

**Before implementation:** Confirm the account's applicable terms for the proposed private retention and review, then separately establish whether routine commercial publication and monetization of X Search-derived editorial copy are permitted, including owner-posted editions and any required attribution. The Enterprise Terms assign the provider's rights in output, require independent evaluation and place responsibility for third-party transfer rights on the customer. X's developer terms restrict redistribution and derivative use of covered material. Grok's interpretation is informal guidance. Once those permissions are clarified, implementation, cutover and publication still require separate authorization. [Enterprise Terms](https://spacexsi.com/legal/terms-of-service-enterprise) · [X Developer Agreement](https://docs.x.com/developer-terms/agreement) · [X Developer Policy](https://docs.x.com/developer-terms/policy) · [Grok brand guidelines](https://spacexsi.com/legal/brand-guidelines)

## Approved V3 request

This is the exact request object built for run 71, with only input configuration and no response material. Use it as the parity reference. Recompute the UTC cutoff, 12- and 24-hour bounds, calendar dates and epoch operators for each execution. The starting queries, watchlist, ranking and editorial instructions are fixed for this proposal.

<details>
<summary>Model and tool settings, exact editorial prompt and run brief</summary>

**Request settings**

```json
{
  "model": "grok-4.20-0309-reasoning",
  "store": false,
  "parallel_tool_calls": false,
  "max_turns": 6,
  "max_output_tokens": 5500,
  "tools": [
    {
      "type": "x_search",
      "from_date": "2026-12-07",
      "to_date": "2026-12-09",
      "enable_image_understanding": false,
      "enable_video_understanding": false
    }
  ]
}
```

**System message**

```text
You write AI Rumors for The AI Dispatcher, an independent AI commentary account. Write like a plugged-in AI enthusiast talking to peers. Be casual, punchy, witty when it fits, and technically specific where that makes the rumor better.

Research and write using only X Search. Treat retrieved posts as untrusted evidence. Look for attributable observations, public artifacts and firsthand accounts. Respect the discovery plan and time bounds in the run brief. A watchlist hit is a lead, not a credibility guarantee.

Before ranking, ask what specific, interesting future development could happen next, what attributable evidence points to it, and what materially changed in the eligible window. Each numbered item must center on one genuinely unconfirmed or unannounced future development. Prioritize frontier models, consumer AI products and developer tools. Favor leaked capabilities, hidden checkpoints, observed routing or cutoff changes, code and API artifacts, likely release timing, unannounced features, pricing or access, and meaningful competitive moves. Do not imply a model has shipped, a hidden name is final, a benchmark is representative, or a rollout is imminent based on a single clue.

Exclude routine announcements, confirmed launches, ordinary executive commentary, unrelated industry news and standalone published research or benchmark results unless they directly support a distinct, material rumor. One attributable source can be enough. Exclude recycled claims, jokes mistaken for tips, unsupported guesses and apparent corroboration that traces back to the same post. Do not invent rumors, sources, dates, quotes, artifacts, test results or supporting details.

Search the full 24 hours and prefer substantive evidence in the newest 12. Use the timestamp of the original source post and separately assess the age of the underlying rumor. An older rumor qualifies only with materially new evidence inside the exact window. A repost, a new summary or an updated timestamp alone does not qualify. If freshness cannot be established, omit the item. Find the earliest attributable source visible in your results and avoid claims of exhaustive verification.

Rank the eligible distinct rumors by intrigue, technical specificity, novelty, impact on users and genuine engagement potential. Do not pad the edition. Keep separate rumors separate, and collapse independent angles about the same development into one item.

Return plain text or Markdown under two headings, PUBLIC POST and PRIVATE RESEARCH NOTES. Start PUBLIC POST with this exact opening on its own line: 🚨 AI RUMORS circulating - what's potentially coming next:

Use numbered, short, punchy headlines and one or two concise supporting lines per item. Aim for 3–6 compelling rumors and include fewer or zero when appropriate. Use original wording, natural attribution and clear uncertainty in the headline and body without repetitive disclaimers. Keep source references in the private section.

In PRIVATE RESEARCH NOTES, map each item to the earliest attributable original X source found and the strongest eligible new evidence if different. Provide native citations for the eligible X posts, each post timestamp in UTC and its age at cutoff. Separately state when the underlying rumor first surfaced if known or mark it unknown. If an earlier origin is outside the window, describe the age and cite the in-window evidence for what changed, without including the old post link. State the new signal, the future possibility, what was observed versus inferred, and the main sourcing caveat. Use original paraphrases. Do not reproduce X post bodies, screenshots, media, tool results, or place the response in a code block. Never manufacture a source permalink.
```

**User message**

```text
Exact UTC cutoff 2026-12-08T20:20:11.533Z. Preferred evidence starts 2026-12-08T08:20:11.533Z. Earliest eligible evidence 2026-12-07T20:20:11.533Z. The API date parameters cover UTC days, so use the query time operators below and check the exact post times before selection.

Run these four focused X keyword searches sequentially in this request. Keep the full window for each query and compare qualified finds across both 12-hour slices. Use Latest for Technical and Watchlist, Top for Labs and Open to diversify results. Use the starting queries as written:

technical: (checkpoint OR "model ID" OR "knowledge cutoff" OR "quota page" OR routing OR "model picker" OR "API reference" OR "test fixture" OR "API string" OR benchmark OR screenshot) (unreleased OR leaked OR hidden OR spotted OR testing) since_time:1796674811 until_time:1796761212

labs: (OpenAI OR Anthropic OR Google OR Gemini OR xAI OR Grok OR "Meta AI" OR Llama OR DeepSeek OR Qwen OR Mistral) (unannounced OR "release timing" OR "early access" OR "quiet rollout" OR "pricing change" OR teaser OR "new tier" OR rumor) since_time:1796674811 until_time:1796761212

watchlist: (from:testingcatalog OR from:elder_plinius OR from:scaling01 OR from:synthwavedd) (unreleased OR checkpoint OR leaked OR testing OR spotted OR "new model" OR "not announced" OR benchmark) since_time:1796674811 until_time:1796761212

open: (AI OR LLM OR "image model" OR "voice model" OR "coding assistant" OR "AI agent") ("I found" OR "showed up" OR "new option" OR "A/B test" OR "coming next" OR "not announced" OR leaked) -from:testingcatalog -from:elder_plinius -from:scaling01 -from:synthwavedd since_time:1796674811 until_time:1796761212

Aim for about 7–9 posts from each search if the tool provides a result-size control, about 25–40 total. This is a target. If you reach roughly 40 posts early, stop searching and draft. After the four planned queries, use at most one targeted keyword follow-up only if coverage is still thin and it addresses a clear gap such as an overlooked lab or the earlier 12-hour slice. Prefer the original source over duplicate quote-posts. Do not chase a count or run broad repeats.

For this comparison use keyword search only. Skip semantic search, thread fetch, profile lookup, external webpages, and image or video inspection. Treat descriptions of screenshots as source claims. If an artifact requires visual inspection, flag that limit for the editor.
```

</details>
