# Grok watchlist v2

[The 20-account configuration](../config/grok-research.json) uses the existing categories and company mappings. The new lab accounts use the `Ecosystem` company tag for coverage outside the five existing lab mappings.

## Operation

Exploratory Pass B searches across X by default. To include the curated Pass A for a single supervised run, set the 01b workflow input `run_curated: true`. The runtime setting `grok_curated_search_enabled` controls the default and starts at `false`. An explicit boolean input overrides the runtime setting for that run. The curated pass and any follow-on search use the existing budget gates.

During ordinary publishing cycles, use the existing Grok run costs and operator-reviewed stories to count distinct discoveries that make it into an issue per dollar of Grok spend. Count an overlapping lead once. When both passes run, look at whether the curated pass added a story that exploratory search and official feeds missed.

## Public checks on December 3, 2026

| New account | What it adds | Free source |
| --- | --- | --- |
| @deepseek_ai | DeepSeek model and open-weight releases | [DeepSeek's account statement, republished by Beijing Daily](https://xinwen.bjd.com.cn/content/s67a4aa74e4b08edd28f4b81a.html) |
| @Alibaba_Qwen | Alibaba Cloud's Qwen models and developer tooling | [Qwen's official GitHub organization](https://github.com/QwenLM) |
| @MistralAI | Model, open-weight, and product announcements | [Mistral's X account](https://x.com/MistralAI/with_replies) and [a dated announcement archive](https://grossretention.com/on-x/archive/2026-11-03) |
| @natolambert | Open-model research, evaluation, and post-training analysis | [Lambert's November talk with handle](https://natolambert.com/slides/2026/takeoff-dc/talk.pdf#page=32) |
| @kimmonismus | Kim Isenberg's AI commentary and industry interviews | [Isenberg's public profile links](https://linktr.ee/kimmonismus) |
| @amir | Amir Efrati's reporting leads on AI labs, competition, and chips | [The Information's author profile](https://www.theinformation.com/u/amirefrati) and public copies of his [November 25 ET](https://nitter.cf/amir/status/2125794844815609860) and [December 2 ET](https://nitter.cf/amir/status/2128281855413878797) X posts |

Efrati posted about Chinese AI labs' access to chips and model distillation on November 25 ET and shared newer reporting on the same beat on December 2 ET. Those dated posts support inclusion as a timely journalism lead. Follow the underlying reporting and apply normal editorial attribution and source review.

## Supplementary research and engagement

These accounts are candidates for manual research, reading, and editorial engagement. Exploratory search can still surface their work.

| Account | When to follow up |
| --- | --- |
| @OpenAIDevs | OpenAI SDKs, API changes, rate limits, and developer feedback |
| @demishassabis | DeepMind research milestones and leadership context |
| @karpathy | Technical explainers, hands-on model assessments, and developer workflows |
| @swyx | AI engineering, tooling debates, and community events |
| @METR_Evals | Agent capability measurements, methodology, and long-horizon evaluations |
| @cline | Open-source coding-agent releases and developer feedback on usage or cost |
