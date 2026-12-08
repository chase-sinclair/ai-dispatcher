# M6 editorial operations

The first public edition launched on December 5. The new weekly pilot uses one shared editorial pipeline. Review and approve in Telegram, then publish approved editions manually on X. Breaking news, original posts, replies and quote-posts stay on demand. Live API publishing and unattended scheduling are paused. The supervised API publication and exact readback remain an open M5 item.

| Day (ET) | Edition | Research window | Telegram draft command |
| --- | --- | --- | --- |
| Monday | Weekend AI News | Friday 00:00 ET through Monday's cutoff | `/weekend` |
| Wednesday | In Case You Missed AI | 72 hours ending at the cutoff | `/digest` |
| Thursday | AI Rumors | Usually seven days. Older speculation needs a fresh material development or source. | `/rumors` |
| Friday | AI Battle Labs | Seven days ending at the Friday cutoff | `/battle` |

The scheduler rows use 08:30 ET for Weekend, General and Rumors and 09:00 ET for Battle Labs as configurable defaults. Manual commands use the actual cutoff. For an explicitly chosen cutoff, pass `window_end` to `02 - Draft Pipeline`. Keep `next_due_at` aligned if changing a row's day or local time.

## Research and review

The four isolated Grok-only Rumors trials are complete, and V3 is the selected architecture. Implementation is pending clarification of data-handling and commercial publication permissions. The steps below describe the deployed route. The proposal records the 12–24-hour discovery window and the open decisions on private retention, restart recovery and revision expiry. [Trial results and production proposal](GROK_RUMORS_PRODUCTION_PROPOSAL.md).

- Check existing eligible events first. Refresh the same 18 direct sources as needed. Run exploratory Grok where coverage needs it, with overlap reuse for the same research focus and the curated watchlist available by request. The Friday comparison can draw from the week's existing work. Roundups exclude previously published General and Weekend event versions, while Battle Labs can use earlier editions as context for new analysis.
- `/research social rumors` runs one rumor-focused exploratory pass after the operator enables Grok for the authorized cycle. It skips curated and paid web discovery. The private response surfaces leads for review. Keep raw or rights-restricted X material outside Claude and Gemini. Use rights-permitted public reporting, code, or other attributable original evidence for the draft.
- Use [the reviewed-rumor intake query](../database/record-reviewed-rumor.sql) with a bound JSON object containing `url`, `source_name`, `source_title`, `published_at`, `company`, a stable hyphenated `topic`, `headline`, `summary` and `claims`. Record the evidence and its limits in your own words. Reuse the same topic for additional sources on the same rumor. Admit a follow-up only for material new information. The draft requires at least three distinct reviewed topics and can skip after editorial selection if the remaining leads are too thin. Rumor evidence is isolated from confirmed-news selection and remains ineligible for the live X API path.
- Drafts use Claude Opus 5.5 and revisions use Sonnet 5.5. Review the caption, selection, sourcing and wording in Telegram. Use **View sources** for the evidence packet. Drafts and approvals retain their normal version binding.
- After a dry-run edition is independently verified on public X, the operator can append its `{ "draft_id": ..., "version": ... }` to `editorial_manual_published_versions` for repeat suppression. This is editorial tracking. The immutable dry-run receipt is preserved. Editions recorded through the existing manual publisher path are accounted for by their `PUBLISHED` status. Draft #27 v4 is already recorded for repeat suppression.
- Update the prompt files or the shared format and window helpers, then run `node scripts/sync-editorial-workflows.mjs` to regenerate their embedded n8n sections.

## First Weekend and Rumors trial

Use a fresh Weekend cutoff and a fresh seven-day Rumors window after spend approval, reusing eligible evidence from the overlap. Plan one direct-source refresh for Weekend, one exploratory Grok pass per edition, and one initial Opus draft per edition when the evidence warrants one. Skip curated search, paid web follow-up and corrective retries. Return each post with its window, selected stories, source packet, omissions, actual incremental cost and Telegram preview. If a Rumors edition does not qualify, report the usable leads and why it was skipped.

| Edition | Estimated API spend | Planning allowance |
| --- | ---: | ---: |
| Weekend | $0.16–$0.35 | $0.91 |
| Rumors | $0.14–$0.35 | $0.85 |
| **Combined** | **$0.30–$0.70** | **$1.76** |

The planning allowance adds the existing reservations: $0.60 per Grok run, $0.25 per Opus draft and $0.06 for the one Weekend verification batch. The December 5 cycle cost $0.255066 for those three stages combined. Rumors might cost less when no draft qualifies, or when useful evidence already covers the window.

At about 17 editions per month, budget roughly **$11–$13 all-in**, including the existing $8 X subscription, assuming two to three exploratory Grok passes per week, incremental official verification and occasional revisions. Compare actual cost per published edition and useful discovery during the pilot. The monthly API cap stays at $7, with the $15 preferred all-in target and $20 planning ceiling.

### December 7 trial observations

| Edition | Exploratory Grok spend | Discovery that reached the draft |
| --- | ---: | --- |
| Weekend (#29) | $0.142436 | 1 of 6 leads made the draft after free source review. Grok surfaced the MiniMax–Huawei comparison. |
| Rumors (#28) | $0.089286 | 0 of 5 leads supplied new evidence used in the draft. One resurfaced the known Krypton topic, and the specific Antigravity testing claim stayed out. |

TestingCatalog supplied the reporting for three of the four Rumors items: Astra Next, the Grok 4.8 teaser and Claude checkpoint testing. The Gemini item used public code and Pasquale Pillitteri’s reporting. Track new usable discoveries separately from rediscoveries when comparing research yield during ordinary editions.

Both v2 drafts passed QA after manual copyedits with $0 additional API spend. The owner published Weekend AI News manually on Monday, December 7. The Rumors trial remains unpublished pending further editorial work.

### December 7 manual publication and rehearsal log

| Edition | Telegram rehearsal (EST) | Public X verification | Editorial duplicate suppression |
| --- | --- | --- | --- |
| Weekend AI News #29 v2 | Preview 146 approved. Job `12` completed at 6:02:36 p.m. Immutable receipt `11`. | [Post `2130077067920208174`](https://x.com/TheAIDispatcher/status/2130077067920208174) at 6:08:42 p.m. EST (`2026-12-07T23:08:42Z`). Two full-text fields on X agreed, and the handle and account ID `2122420274880466944` matched. The public copy retained all nine stories in order, with numbered headlines, manual rewrites and shorter Meta and Anything items. The text differs from the approved payload. | Registered #29 v2 because all nine reviewed events appeared. |
| AI Rumors #28 v2 | Preview 148 approved. Job `13` completed at 6:02:41 p.m. Immutable receipt `12`. | Unpublished. Further editorial work pending. | Pending publication. |

Both draft versions are `DRY_RUN_COMPLETE` with consumed approval tokens and zero queued or claimed jobs. The immutable receipts retain the approved payload hashes and null X post IDs. Rehearsal and public verification cost $0 in API spend. The December API ledger stands at $4.734597, or $12.734597 including the $8 X subscription, with $2.265403 of API admission headroom.

## December cadence and proposed delivery times

The remaining editions this week are Wednesday, December 9, *In Case You Missed AI*, and Friday, December 11, *AI Battle Labs*. There is no December 10 Rumors edition. The standard cadence begins December 14. All times below are ET and all runs still require separate approval.

| Day | Edition | Proposed research and draft start | Target Telegram preview | Manual publication |
| --- | --- | --- | --- | --- |
| Monday | Weekend AI News | 6:45 a.m. | By 7:15 a.m. | 8:30 a.m. |
| Wednesday | In Case You Missed AI | 6:45 a.m. | By 7:15 a.m. | 8:30 a.m. |
| Thursday | AI Rumors | 6:45 a.m., with evidence reviewed Wednesday evening | By 7:15 a.m. | 8:30 a.m. |
| Friday | AI Battle Labs | 7:15 a.m. | By 7:45 a.m. | 9:00 a.m. |

The scheduler checks every 15 minutes and runs research, drafting and outbound Telegram delivery in one chain when a series is due and enabled. The proposed start times allow for one tick and processing before roughly 75 minutes of editorial review. The current rows still point to 8:30 a.m. for Weekend, General and Rumors and 9:00 a.m. for Battle Labs. If approved, update the local start times and rebase `next_due_at` to the week of December 14 before enabling so earlier slots cannot catch up. Telegram approval and X publication remain human steps.

- **Evidence reuse.** The draft pulls eligible stored events for its cutoff and lookback. Official feeds use cached retrieval and deduplication. Complete runs covering the same window can be reused for 90 minutes, with 15 minutes of coverage tolerance. Grok can also reuse an eligible overlapping run with the same focus from the previous 72 hours and search the recent gap with a small overlap. The Rumors focus stays separate. Registered General and Weekend events are suppressed in later roundups; Friday can use them as context for a new comparison.
- **Rumor review.** An operator reviews attributable public reporting or code and records evidence using [the reviewed-rumor intake query](../database/record-reviewed-rumor.sql). Grok discoveries from the scheduled run do not populate that reviewed evidence automatically. Stage at least three distinct current topics before the Thursday slot or expect a skip. Prior published rumors are supplied as context to avoid repeats and allow material follow-ups.
- **Cost.** Estimate $3–$5 per full month in recurring API spend ($11–$13 with X) for about 17 drafts, two to three exploratory Grok passes per week, cached direct-source refreshes, and occasional corrections. In the deployed workflow a single Grok toggle enables eligible searches for all series, and general-focus runs request optional paid web follow-up while its separate flag is on. To stay near the estimate, leave curated, paid web follow-up and background research off and use Grok selectively. Scheduled news and Battle Labs can make a corrective QA call. The $7 aggregate API admission cap includes booked usage and active reservations. The $15 preferred target includes the $8 X subscription. The $20 planning ceiling does not authorize more spending.
- **Local runtime.** Keep the Windows host awake and online with Docker Desktop and `ai-dispatcher-n8n` running. Outbound previews use n8n directly. Inbound Telegram approvals, source requests and commands require one running local poller. Two competing copies caused Telegram conflicts on December 7; the older Codex-started copy was stopped and one remained. With the computer unavailable, delivery waits until n8n returns. The next eligible tick catches up at most the latest missed slot per series with that slot's cutoff. Earlier missed slots can be skipped, and the resulting draft can arrive after its intended publication time.

The deployed scheduler matched the repository configuration and all 41 offline tests passed. The current rehearsals confirm the Telegram approval path. A timed paid end-to-end run under the proposed hours still awaits approval. Scheduled research and drafting can run without Codex once approved and the local services are available. Rumor evidence intake and editorial approval still need an operator.
