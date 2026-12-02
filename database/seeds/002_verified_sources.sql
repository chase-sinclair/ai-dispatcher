-- ============================================================================
-- The AI Dispatcher — Seed 002: Verified Primary Official Sources (Milestone 3)
-- Idempotent upsert matching config/sources.json (Grok x_search disabled)
-- ============================================================================

insert into dispatcher.sources (
  source_id, name, source_type, url, companies, trust_tier,
  rights_policy, allowed_operations, retention_days, fetch_interval_minutes, enabled
)
values
  ('openai-news', 'OpenAI News', 'rss', 'https://openai.com/news/rss.xml', array['OpenAI'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('openai-codex-releases', 'OpenAI Codex Releases', 'github_releases', 'https://github.com/openai/codex/releases.atom', array['OpenAI'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('anthropic-claude-code-releases', 'Anthropic Claude Code Releases', 'github_releases', 'https://github.com/anthropics/claude-code/releases.atom', array['Anthropic'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('anthropic-sdk-python-releases', 'Anthropic Python SDK Releases', 'github_releases', 'https://github.com/anthropics/anthropic-sdk-python/releases.atom', array['Anthropic'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('google-ai-blog', 'Google Blog — AI', 'rss', 'https://blog.google/innovation-and-ai/technology/ai/rss/', array['Gemini'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('deepmind-blog', 'Google DeepMind Blog', 'rss', 'https://deepmind.google/blog/rss.xml', array['Gemini'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('google-dev-blog', 'Google Developers Blog', 'rss', 'https://developers.googleblog.com/rss/', array['Gemini'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, false),
  ('meta-eng-ml', 'Meta Engineering — ML Applications', 'rss', 'https://engineering.fb.com/category/ml-applications/feed/', array['Meta'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('meta-newsroom', 'Meta Newsroom', 'rss', 'https://about.fb.com/feed/', array['Meta'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('xai-sdk-python-releases', 'xAI Python SDK Releases', 'github_releases', 'https://github.com/xai-org/xai-sdk-python/releases.atom', array['Grok'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('huggingface-blog', 'Hugging Face Blog', 'rss', 'https://huggingface.co/blog/feed.xml', array['Ecosystem'], 'primary_research', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('microsoft-foundry-blog', 'Microsoft AI Foundry Blog', 'rss', 'https://devblogs.microsoft.com/foundry/feed/', array['Ecosystem'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('aws-ml-blog', 'AWS Machine Learning Blog', 'rss', 'https://aws.amazon.com/blogs/machine-learning/feed/', array['Ecosystem'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('ollama-releases', 'Ollama Releases', 'github_releases', 'https://github.com/ollama/ollama/releases.atom', array['Ecosystem'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('vllm-releases', 'vLLM Releases', 'github_releases', 'https://github.com/vllm-project/vllm/releases.atom', array['Ecosystem'], 'official', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('pytorch-blog', 'PyTorch Blog', 'rss', 'https://pytorch.org/blog/feed/', array['Ecosystem'], 'primary_research', 'public_primary', array['fetch','summarize','cite_url'], 90, 360, true),
  ('arxiv-cs-ai', 'arXiv cs.AI Daily RSS', 'arxiv', 'https://rss.arxiv.org/rss/cs.AI', array['Ecosystem'], 'primary_research', 'public_primary', array['fetch','summarize','cite_url'], 90, 720, false),
  ('grok-x-search', 'xAI Grok X Search (Isolated Lead Discovery)', 'x_search', 'https://api.x.ai/v1/responses', array['OpenAI','Anthropic','Gemini','Meta','Grok','Ecosystem'], 'social_signal', 'x_signal_isolated', array['lead_discovery_only','primary_url_extraction'], 14, 720, false)
on conflict (source_id) do update
set
  name = excluded.name,
  source_type = excluded.source_type,
  url = excluded.url,
  companies = excluded.companies,
  trust_tier = excluded.trust_tier,
  rights_policy = excluded.rights_policy,
  allowed_operations = excluded.allowed_operations,
  retention_days = excluded.retention_days,
  fetch_interval_minutes = excluded.fetch_interval_minutes,
  enabled = excluded.enabled;
