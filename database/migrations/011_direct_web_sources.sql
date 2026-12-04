-- Direct web source registry v2. Existing source IDs retain their historical items and evidence.
begin;
alter table dispatcher.sources drop constraint sources_source_type_check;
alter table dispatcher.sources add constraint sources_source_type_check check
  (source_type in ('rss', 'atom', 'api', 'github_releases', 'arxiv', 'x_search', 'web_search', 'manual_url', 'publication_index'));

insert into dispatcher.sources (
  source_id, name, source_type, url, companies, trust_tier, rights_policy,
  allowed_operations, retention_days, fetch_interval_minutes, enabled
) values
  ('openai-news', 'OpenAI News', 'rss', 'https://openai.com/news/rss.xml', array['OpenAI'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('openai-codex-releases', 'OpenAI Codex Releases', 'github_releases', 'https://github.com/openai/codex/releases.atom', array['OpenAI'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('anthropic-claude-code-releases', 'Anthropic Claude Code Releases', 'github_releases', 'https://github.com/anthropics/claude-code/releases.atom', array['Anthropic'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('anthropic-sdk-python-releases', 'Anthropic Python SDK Releases', 'github_releases', 'https://github.com/anthropics/anthropic-sdk-python/releases.atom', array['Anthropic'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, false),
  ('google-ai-blog', 'Google Blog — AI', 'rss', 'https://blog.google/innovation-and-ai/technology/ai/rss/', array['Gemini'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('deepmind-blog', 'Google DeepMind Blog', 'rss', 'https://deepmind.google/blog/rss.xml', array['Gemini'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('google-dev-blog', 'Google Developers Blog', 'rss', 'https://developers.googleblog.com/rss/', array['Gemini'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, false),
  ('meta-eng-ml', 'Meta Engineering — ML Applications', 'rss', 'https://engineering.fb.com/category/ml-applications/feed/', array['Meta'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, false),
  ('meta-newsroom', 'Meta Newsroom', 'rss', 'https://about.fb.com/feed/', array['Meta'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, false),
  ('xai-sdk-python-releases', 'xAI Python SDK Releases', 'github_releases', 'https://github.com/xai-org/xai-sdk-python/releases.atom', array['Grok'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, false),
  ('huggingface-blog', 'Hugging Face Blog', 'rss', 'https://huggingface.co/blog/feed.xml', array['Ecosystem'], 'primary_research', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('microsoft-foundry-blog', 'Microsoft AI Foundry Blog', 'rss', 'https://devblogs.microsoft.com/foundry/feed/', array['Ecosystem'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('aws-ml-blog', 'AWS Machine Learning Blog', 'rss', 'https://aws.amazon.com/blogs/machine-learning/feed/', array['Ecosystem'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, false),
  ('ollama-releases', 'Ollama Releases', 'github_releases', 'https://github.com/ollama/ollama/releases.atom', array['Ecosystem'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, false),
  ('vllm-releases', 'vLLM Releases', 'github_releases', 'https://github.com/vllm-project/vllm/releases.atom', array['Ecosystem'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, false),
  ('pytorch-blog', 'PyTorch Blog', 'rss', 'https://pytorch.org/blog/feed/', array['Ecosystem'], 'primary_research', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('anthropic-news', 'Anthropic News', 'publication_index', 'https://www.anthropic.com/news', array['Anthropic'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('anthropic-research', 'Anthropic Research', 'publication_index', 'https://www.anthropic.com/research', array['Anthropic'], 'primary_research', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('xai-news', 'SpaceX Super Intelligence (Grok) News', 'publication_index', 'https://spacexsi.com/news', array['Grok'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('deepseek-news', 'DeepSeek Research & News', 'publication_index', 'https://www.deepseek.com/en/news/', array['Ecosystem'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('qwen-research', 'Alibaba Qwen Research', 'rss', 'https://qwen.ai/research/rss', array['Ecosystem'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('mistral-news', 'Mistral News', 'rss', 'https://mistral.ai/news/rss', array['Ecosystem'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('metr-updates', 'METR Updates', 'publication_index', 'https://metr.org/blog/', array['Ecosystem'], 'primary_research', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('epoch-ai', 'Epoch AI Latest', 'atom', 'https://epoch.ai/atom.xml', array['Ecosystem'], 'primary_research', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('simon-willison', 'Simon Willison Original Essays', 'atom', 'https://simonwillison.net/atom/entries/', array['Ecosystem'], 'primary_research', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('eff-ai', 'EFF Deeplinks (AI policy and accountability)', 'rss', 'https://www.eff.org/rss/updates.xml', array['Ecosystem'], 'primary_research', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('arxiv-cs-ai', 'arXiv cs.AI Daily RSS', 'arxiv', 'https://rss.arxiv.org/rss/cs.AI', array['Ecosystem'], 'primary_research', 'public_primary', array['fetch','summarize','cite_url'], 90, 720, false)
on conflict (source_id) do update set
  name = excluded.name, source_type = excluded.source_type, url = excluded.url,
  companies = excluded.companies, trust_tier = excluded.trust_tier, rights_policy = excluded.rights_policy,
  allowed_operations = excluded.allowed_operations, retention_days = excluded.retention_days,
  fetch_interval_minutes = excluded.fetch_interval_minutes, enabled = excluded.enabled,
  etag = case when sources.url = excluded.url then sources.etag end,
  last_modified = case when sources.url = excluded.url then sources.last_modified end;

commit;
