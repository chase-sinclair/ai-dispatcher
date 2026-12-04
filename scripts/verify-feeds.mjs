#!/usr/bin/env node
/**
 * Free connectivity and entry inspection for candidate feeds and configured sources.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { assertSafeExternalUrl } from './lib/url-canon.mjs';
import { publicationIndexFeed } from '../src/publication-index.mjs';

const CANDIDATE_FEEDS = [
  // OpenAI
  { source_id: 'openai-news', company: 'OpenAI', url: 'https://openai.com/news/rss.xml' },
  { source_id: 'openai-codex-releases', company: 'OpenAI', url: 'https://github.com/openai/codex/releases.atom' },
  { source_id: 'openai-python-releases', company: 'OpenAI', url: 'https://github.com/openai/openai-python/releases.atom' },

  // Anthropic
  { source_id: 'anthropic-news-html', company: 'Anthropic', url: 'https://www.anthropic.com/news' },
  { source_id: 'anthropic-rss-guess1', company: 'Anthropic', url: 'https://www.anthropic.com/rss.xml' },
  { source_id: 'anthropic-claude-code-releases', company: 'Anthropic', url: 'https://github.com/anthropics/claude-code/releases.atom' },
  { source_id: 'anthropic-sdk-releases', company: 'Anthropic', url: 'https://github.com/anthropics/anthropic-sdk-python/releases.atom' },

  // Google / Gemini / DeepMind
  { source_id: 'google-ai-blog', company: 'Gemini', url: 'https://blog.google/technology/ai/rss/' },
  { source_id: 'deepmind-blog', company: 'Gemini', url: 'https://deepmind.google/blog/rss.xml' },
  { source_id: 'google-gemini-cli-releases', company: 'Gemini', url: 'https://github.com/google-gemini/gemini-cli/releases.atom' },

  // Meta
  { source_id: 'meta-ai-blog-html', company: 'Meta', url: 'https://ai.meta.com/blog/' },
  { source_id: 'meta-eng-ml', company: 'Meta', url: 'https://engineering.fb.com/category/ml-applications/feed/' },
  { source_id: 'meta-llama-stack-releases', company: 'Meta', url: 'https://github.com/meta-llama/llama-stack/releases.atom' },

  // xAI / Grok
  { source_id: 'xai-news-html', company: 'Grok', url: 'https://x.ai/news' },
  { source_id: 'xai-rss-guess1', company: 'Grok', url: 'https://x.ai/news/rss.xml' },
  { source_id: 'xai-sdk-releases', company: 'Grok', url: 'https://github.com/xai-org/xai-sdk-python/releases.atom' },

  // Primary Research & Ecosystem
  { source_id: 'huggingface-blog', company: 'Ecosystem', url: 'https://huggingface.co/blog/feed.xml' },
  {
    source_id: 'arxiv-cs-ai',
    company: 'Ecosystem',
    url: 'https://export.arxiv.org/api/query?search_query=cat:cs.AI+OR+cat:cs.CL&sortBy=submittedDate&sortOrder=descending&max_results=10',
  },
  { source_id: 'ollama-releases', company: 'Ecosystem', url: 'https://github.com/ollama/ollama/releases.atom' },
  { source_id: 'vllm-releases', company: 'Ecosystem', url: 'https://github.com/vllm-project/vllm/releases.atom' },
  { source_id: 'nvidia-ai-blog', company: 'Ecosystem', url: 'https://blogs.nvidia.com/blog/category/deep-learning/feed/' },
  { source_id: 'microsoft-ai-blog', company: 'Ecosystem', url: 'https://blogs.microsoft.com/ai/feed/' },
  { source_id: 'aws-ml-blog', company: 'Ecosystem', url: 'https://aws.amazon.com/blogs/machine-learning/feed/' },
];

function stripCdata(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function inspectXml(body) {
  const isRss = /<rss[\s>]/i.test(body) || /<channel[\s>]/i.test(body);
  const isAtom = /<feed[\s>]/i.test(body);
  if (!isRss && !isAtom) {
    // Check for alternate RSS/Atom link tags in HTML
    const altLinks = [...body.matchAll(/<link[^>]+rel=["']alternate["'][^>]*>/gi)]
      .map((m) => m[0])
      .filter((tag) => /rss|atom|xml/i.test(tag))
      .map((tag) => (tag.match(/href=["']([^"']+)["']/i) || [])[1])
      .filter(Boolean);
    return { format: 'html_or_other', count: 0, latestDate: null, latestTitle: null, altLinks };
  }

  const tag = isAtom ? 'entry' : 'item';
  const blocks = [...body.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'gi'))].map((m) => m[1]);
  const entryDate = /<(?:pubDate|published|updated|dc:date)[^>]*>([\s\S]*?)<\/(?:pubDate|published|updated|dc:date)>/i;
  const dated = blocks.flatMap(block => {
    const date = stripCdata(block.match(entryDate)?.[1]);
    return Number.isFinite(Date.parse(date)) ? [{ block, date }] : [];
  }).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const first = dated[0]?.block || blocks[0] || '';
  const titleMatch = first.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return {
    format: isAtom ? 'atom' : 'rss',
    count: blocks.length,
    dated: dated.length,
    latestDate: dated[0]?.date || null,
    latestTitle: titleMatch ? stripCdata(titleMatch[1]).slice(0, 75) : null,
    altLinks: [],
  };
}

async function probe(feed) {
  const started = Date.now();
  try {
    assertSafeExternalUrl(feed.url);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(feed.url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'TheAIDispatcher/0.1 (+https://github.com/chase-sinclair/ai-dispatcher; primary-feed-verifier)',
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, text/html;q=0.5',
      },
    });
    clearTimeout(timer);
    assertSafeExternalUrl(res.url);
    const text = await res.text();
    const isIndex = feed.source_type === 'publication_index';
    const parsed = res.ok ? inspectXml(isIndex ? publicationIndexFeed(feed.source_id, feed.url, text) : text)
      : { format: 'error', count: 0, latestDate: null, latestTitle: null, altLinks: [] };
    if (res.ok && isIndex) parsed.format = 'dated index';
    return {
      source_id: feed.source_id,
      company: feed.company,
      status: res.status,
      final_url: res.url !== feed.url ? res.url : undefined,
      ms: Date.now() - started,
      content_type: (res.headers.get('content-type') || '').split(';')[0].trim(),
      etag: Boolean(res.headers.get('etag')),
      last_modified: Boolean(res.headers.get('last-modified')),
      ...parsed,
    };
  } catch (err) {
    return {
      source_id: feed.source_id,
      company: feed.company,
      status: 'ERR',
      ms: Date.now() - started,
      error: err.message,
    };
  }
}

const useConfig = process.argv.includes('--config');
let list = CANDIDATE_FEEDS;
if (useConfig) {
  const cfg = JSON.parse(readFileSync(resolve(process.cwd(), 'config/sources.json'), 'utf8'));
  const directTypes = new Set(['rss', 'atom', 'github_releases', 'arxiv', 'publication_index']);
  list = cfg.sources
    .filter((s) => s.enabled && directTypes.has(s.source_type) && s.rights_policy === 'public_primary'
      && ['fetch', 'summarize', 'cite_url'].every(operation => s.allowed_operations.includes(operation)))
    .map((s) => ({ ...s, company: (s.companies || []).join(',') }));
}

const results = await Promise.all(list.map(probe));
for (const r of results) {
  const ok = r.status === 200 && r.dated > 0;
  const mark = ok ? 'OK  ' : 'SKIP';
  const cond = [r.etag ? 'ETag' : '', r.last_modified ? 'LastMod' : ''].filter(Boolean).join('+') || 'none';
  console.log(
    `[${mark}] ${r.source_id.padEnd(30)} | ${String(r.status).padEnd(3)} | ${String(r.format || r.error).padEnd(13)} | n=${String(r.count ?? 0).padEnd(3)} | ${cond.padEnd(12)} | ${r.latestDate || '-'}`
  );
  if (r.latestTitle) console.log(`       latest: ${r.latestTitle}`);
  if (r.final_url) console.log(`       redirected -> ${r.final_url}`);
  if (r.altLinks && r.altLinks.length) console.log(`       altLinks -> ${r.altLinks.join(', ')}`);
}
