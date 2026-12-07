# Editorial configuration for launch

This records the December 5, 2026 launch configuration and publication. The current weekly cadence and editorial settings are in the [M6 operating guide](M6_EDITORIAL_OPERATIONS.md).

| Area | Launch configuration |
| --- | --- |
| Research | The existing 18 direct sources and 20-account curated watchlist. Exploratory Grok searches across X for major industry stories and less visible discoveries, including business, compute, consumer products, policy and international labs. Curated search remains opt-in. |
| In Case You Missed AI | Writer 3.3.0 targets 7–10 worthwhile stories in 1,000–2,200 characters, with a hard maximum of 12 stories and 2,500 weighted characters. Use standalone leads, blank lines and short hyphen-led context when useful. Favor broad relevance, normally limit developer-tool coverage to one item and occasionally include clearly labeled, sourced speculation. `Dispatcher's read:` is optional. |
| AI Battle Labs | Writer 3.2.0 organizes the week around competitive shifts, fair comparisons, meaningful setbacks, a dimension-specific `Dispatcher's call:` and a specific next development to watch, as the evidence warrants. The header dates the week from the research start in Eastern Time. The writer packet flags events already published in General during the overlapping window so the writer can add analysis. |
| Drafts and revisions | Opus 5.5 drafts both series. Sonnet 5.5 handles revisions. Revision 2.3.0 carries the restored layout into General edits while preserving the Battle Labs format. Evidence mapping, character caps, Telegram review, and spending controls govern both series. |

The manual publishing pilot is Tuesday, Thursday, and Saturday at 8:30 a.m. ET for In Case You Missed AI, and Monday at 9:00 a.m. ET for Battle Labs. Research timing follows evidence freshness. Live publishing and unattended scheduling are paused during the pilot.

## Launch candidate

After the owner approves spend, run one official research refresh and one exploratory Grok pass for the same edition window. Reuse eligible evidence, review the strongest new social leads against attributable originals, and draft once with the combined packet. Use the existing single-attempt option for the draft. Skip curated X search and paid web follow-up. Deliver the candidate with its source packet in Telegram, plus actual incremental spend and meaningful coverage gaps. Publication requires separate owner approval.

Recorded exploratory requests, General Opus drafts and official verification batches put the expected cost at about **$0.16–$0.33**. The workflow reserves total **$0.91** for planning across those three stages. Reserves are admission estimates and provider charges can vary. On December 4 the ledger recorded **$3.80** in API spend, including the outstanding **$0.25** Opus estimate. With $8 for X Plus, that leaves **$3.20** under the $15 preferred target and **$8.20** under the $20 planning ceiling. The live aggregate API cap is $7.

## Deferred

Public edition numbering needs a sequence tied to published issues. Draft IDs also count other series and unpublished drafts. The owner is keeping the current X account settings for the manual launch. Opener and layout experiments, any automated schedule changes, additional sources or watchlist accounts, and automated comparison data or audience analytics are outside this launch pass. Battle Labs will be evaluated through its first normal edition.

## December 5 manual launch

The owner manually published the first public *In Case You Missed AI* edition from Draft #27 v4. The approved draft passed QA with 10 stories and 1,801 weighted characters.

| Launch record | Result |
| --- | --- |
| Public post | [@TheAIDispatcher, post `2129291225014378679`](https://x.com/TheAIDispatcher/status/2129291225014378679) |
| Published | December 5, 2026 at 2:06:03 p.m. EST (`2026-12-05T19:06:03Z`), confirmed by X's public embed timestamp |
| Account verification | The public post's handle and numeric account ID `2122420274880466944` matched the configured destination. |
| Full-text verification | Two full-text fields on the public X page agreed. All wording, punctuation, and story order matched Draft #27 v4. The published opener lacks the one blank line between the cryptography headline and its supporting bullet. The character-for-character comparison therefore differed by one newline. |
| Telegram rehearsal | The owner approved preview message 140. Publisher execution `422` completed successfully. Job `11` reached `DRY_RUN_COMPLETE` on December 5 at 2:04:03 p.m. EST. Immutable receipt `10` carries the approved payload hash and a null `x_post_id`. |
| Duplicate protection | Draft #27 remains `DRY_RUN_COMPLETE`. Its approval token is consumed, the unique job constraint blocks a second job, and the publisher has zero queued or claimed jobs for the draft. |
| Incremental cost | $0.00 for the rehearsal, manual publication, and public readback. December API spend remained $4.325039. |

The manual reconciliation command requires a `MANUAL_PENDING` job. The public edition is recorded here, while the database retains the original immutable dry-run receipt.

**M5 outstanding** — The first supervised live API publication and exact readback await clarification of X's automated-account requirements and separate owner authorization. Live API publishing and unattended editorial scheduling remain disabled.

**M6 active** — Run the manual editorial pilot and use ordinary editions to measure audience response and cost. Use available native X metrics, monitor useful stories per dollar, and keep editorial approval and engagement human-led.
