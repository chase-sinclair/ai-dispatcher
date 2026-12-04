# Direct web research source registry

The registry has 18 enabled direct sources. It adds reporting from the labs themselves, independent measurements, hands-on developer analysis, and AI policy coverage. It keeps stable Codex and Claude Code releases because their pilot contributions were useful to the roundup. Seven former automated sources remain in the registry for supplementary research.

## Enabled sources

| Coverage | Source | Retrieval | Editorial role |
| --- | --- | --- | --- |
| Labs and products | [OpenAI News](https://openai.com/news/rss.xml) | RSS | Models, research, deals, pricing and policy. Routine customer profiles are filtered. |
| Labs and products | [Anthropic News](https://www.anthropic.com/news) | Dated index, new | Claude launches, business announcements and policy. |
| Labs and products | [Google AI Blog](https://blog.google/innovation-and-ai/technology/ai/rss/) | RSS | Gemini products, APIs and developer access. |
| Labs and products | [SpaceX Super Intelligence News](https://spacexsi.com/news) | Dated index, new | Grok model, API and company news. The former xAI newsroom redirects here. |
| Lab research | [Anthropic Research](https://www.anthropic.com/research) | Dated index, new | Original model behavior, safety and usage research. |
| Lab research | [Google DeepMind Blog](https://deepmind.google/blog/rss.xml) | RSS | Original research and frontier model announcements. |
| International and open weights | [DeepSeek Research & News](https://www.deepseek.com/en/news/) | Dated index, new | Official model and research announcements. |
| International and open weights | [Qwen Research](https://qwen.ai/research/rss) | RSS, new | Official Alibaba model releases and research. The old GitHub RSS was stale. |
| International and open weights | [Mistral News](https://mistral.ai/news/rss) | RSS, new | Models, APIs, partnerships and independent European lab coverage. |
| International and open weights | [Hugging Face Blog](https://huggingface.co/blog/feed.xml) | RSS | Open-weight releases, reproducible evaluations and ecosystem changes. |
| Independent evaluation | [METR](https://metr.org/blog/) | Dated index, new | Capability measurement, benchmark methodology and safety research. The full RSS exceeded the existing 2 MiB limit. |
| Independent evaluation | [Epoch AI](https://epoch.ai/atom.xml) | Atom, new | Original benchmark and industry-trend analysis. |
| Developer experience | [Simon Willison](https://simonwillison.net/atom/entries/) | Atom, new | AI-tagged original entries on products, pricing, usage and practical comparisons. |
| Developer products | [Codex releases](https://github.com/openai/codex/releases.atom) | GitHub Atom | Stable releases and substantive developer changes. |
| Developer products | [Claude Code releases](https://github.com/anthropics/claude-code/releases.atom) | GitHub Atom | Stable releases and substantive developer changes. |
| Platform distribution | [Microsoft Foundry Blog](https://devblogs.microsoft.com/foundry/feed/) | RSS | Model access, deployment and platform competition. |
| Open-source platforms | [PyTorch Blog](https://pytorch.org/blog/feed/) | RSS | Meaningful framework and inference ecosystem developments. |
| Industry and policy | [EFF Deeplinks](https://www.eff.org/rss/updates.xml) | RSS, new | AI accountability, rights, litigation and policy from a named advocacy source. [Copyright policy](https://www.eff.org/copyright) |

## Prior registry review

The retained source-item records center on a short December 2 pilot, with items published November 25 to December 2. Counts describe stored items and links to current evidence. Some evidence came from prior operator review, and one event can appear under multiple sources. Five verifier calls selected 54 items and cost an estimated $0.039588 in total. The ledger records shared batches, so dollar costs cannot be assigned reliably to individual feeds.

| Prior source | Items | Processed | Low signal | Thin | Linked events | Decision |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| OpenAI News | 5 | 3 | 2 | 0 | 2 | Keep the source that surfaced OpenAI's AWS expansion. Filter routine customer case studies. |
| Codex releases | 18 | 1 | 0 | 17 | 1 | Keep stable releases. A stable release made the roundup. Prereleases dominated volume and arrived mostly without usable text. |
| Claude Code releases | 2 | 2 | 0 | 0 | 1 | Keep stable releases. A release contributed to the roundup. |
| Anthropic Python SDK | 2 | 1 | 1 | 0 | 1 | Supplementary. Anthropic News, Research and Claude Code provide better default coverage. |
| Google AI Blog | 2 | 1 | 1 | 0 | 1 | Keep for primary product and API coverage. |
| Google DeepMind Blog | 2 | 0 | 0 | 2 | 2 | Keep for unique research. One current event had overlapping evidence. Recover thin feed text where available. |
| Meta Engineering ML | 0 | 0 | 0 | 0 | 0 | Supplementary. The bounded runtime rejected its DNS response, and it had no retained items. |
| Meta Newsroom | 3 | 0 | 3 | 0 | 0 | Supplementary. Poor AI relevance in the pilot and the bounded runtime rejected its DNS response during validation. |
| xAI Python SDK | 0 | 0 | 0 | 0 | 0 | Supplementary. Use the publisher newsroom for general Grok news. |
| Hugging Face Blog | 10 | 0 | 0 | 10 | 6 | Keep the original releases and evaluations. The feed often needs article text. |
| Microsoft Foundry Blog | 0 | 0 | 0 | 0 | 0 | Keep for occasional high-value platform changes. The Ignite update was available with usable text. |
| AWS Machine Learning Blog | 1 | 0 | 1 | 0 | 0 | Supplementary. The pilot item was low signal, and general coverage overlaps with other ecosystem feeds. |
| Ollama releases | 4 | 0 | 1 | 3 | 0 | Supplementary. Consult for substantive local inference changes. |
| vLLM releases | 1 | 0 | 0 | 1 | 0 | Supplementary. Consult for major inference milestones. |
| PyTorch Blog | 4 | 3 | 1 | 0 | 2 | Keep for ecosystem announcements with substantive text. |

## Supplementary and unavailable candidates

| Candidate | Decision |
| --- | --- |
| Artificial Analysis | Strong for benchmarks, price and throughput. Its supported API requires a free account and key. Use public findings selectively under their terms. [API reference](https://artificialanalysis.ai/api-reference/) · [Site terms](https://artificialanalysis.ai/terms-of-use) |
| LMArena / Arena | Strong for preferences and competitive movement. Site terms restrict automated queries. The published CC BY leaderboard dataset is suitable for selective review with methodology and snapshot context. [Terms](https://help.arena.ai/articles/5629909088-terms-of-use?lang=en) · [Dataset](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) |
| Meta AI Blog | Relevant first-party coverage. The publisher's robots notice asks for permission for automated collection, and the two previously registered alternatives were unreliable from the bounded runtime. Use Meta's official posts or publications when surfaced through the existing discovery path. [Blog](https://ai.meta.com/blog/) · [Robots notice](https://ai.meta.com/robots.txt) |
| TechCrunch AI | Useful startup, deal and controversy coverage. The RSS terms describe reader display of unmodified feed content with attribution. Keep it available for human editorial discovery. [RSS terms](https://techcrunch.com/rss-terms-of-use/) |
| The Decoder | Useful AI-focused journalism. Its feed responded, and the publisher's robots rules disallow feed crawling. Read selectively. [About](https://the-decoder.com/about/) · [Robots rules](https://the-decoder.com/robots.txt) |
| Interconnects / Nathan Lambert | Strong model comparisons and open-weight analysis. The feed responds, but the publication mixes public and subscriber material and is governed by Substack's terms. Use selectively. [About](https://www.interconnects.ai/about) · [Substack terms](https://substack.com/tos) |
| Grok developer notes and DeepSeek API changelog | Useful for specific pricing, usage limits and API changes. Consult selectively alongside the official news indexes. [Grok release notes](https://docs.grok.com/developers/release-notes) · [DeepSeek updates](https://api-docs.deepseek.com/updates/) |
| ARC Prize | Good original benchmark announcements. Site terms restrict scripted access. Use as a supplementary reading source. [Terms](https://arcprize.org/terms) |

The already-disabled Google Developers Blog and broad arXiv feed stay supplementary. The direct registry still has limited independent general business journalism. Exploratory Grok and ordinary editorial reads remain the discovery paths for that coverage.

## Processing and cost

The workflow uses its existing date window, URL deduplication and 28-item verifier batch. It filters explicit prerelease GitHub tags, routine OpenAI customer profiles, non-AI Simon Willison entries, and unrelated or promotional EFF posts before constructing the Gemini prompt. Customer stories that announce a launch or other substantive business news can still qualify. Stable patch releases still reach the existing relevance check. Up to eight thin first-party items per batch can recover an excerpt through bounded article retrieval. Human editorial review still applies. The verifier attributes measurements, publisher observations and announcements to the original source.

Public source retrieval adds **$0 in recurring fees**. The pilot averaged about $0.00073 per selected item, with batches ranging from about $0.003 to $0.019. Budget **$0.05–$0.20 per month in possible incremental Gemini processing**, based on roughly 10–15 extra candidates per week before overlap and the observed price of extra batches. Removing low-value inputs may offset some or all of that increase. Actual savings or yield depend on publishing volume and can be measured as accepted discoveries per dollar during normal cycles. Existing spending controls still apply, including the $7 API budget within the $15 preferred all-in target and $20 planning ceiling. Validation spent **$0**.

## Validation and limits

- Free retrieval exercised the actual n8n request, parse, filter and prompt-building code in the runtime container. All 18 endpoints returned dated entries across the probes, including all 10 additions. One repeat pass got 17 successful responses when DeepMind returned gzip despite the identity request. The bounded reader rejected that response.
- Free samples carried meaningful publisher text for model launches, benchmark results, developer experience and policy. Examples included Anthropic's Claude wellbeing research, Grok 4.7, DeepSeek V4.1 Flash, Qwen4-Max, Mistral's watermarking research, METR's pretraining analysis, Epoch's study on recognizing AI images, Simon Willison's coding analysis and EFF's AI policy coverage. Anthropic's joint statement yielded a readable excerpt on individual retrieval.
- In the published-code smoke test, the cold 48-hour sample had 30 in-window entries. Seven were filtered locally and 23 qualified for the verifier. The seven-day sample filtered 15 of 63 entries, selected 26, staged two thin items and deferred 20 at the existing bound. Both runs stopped before Gemini. Cold backfills can therefore take more than one ordinary cycle.
- All 35 offline tests and secret scanning passed. A fresh Postgres migration and seed matched all 27 direct registry rows, including disabled entries.
- The dated indexes depend on publisher markup, and sparse publishers may provide no fresh entries during a given cycle. In a busy batch, shallow feed entries can still run out of article retrieval slots. Source and coverage warnings expose those cases.
