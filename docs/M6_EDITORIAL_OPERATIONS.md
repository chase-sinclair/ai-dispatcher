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
