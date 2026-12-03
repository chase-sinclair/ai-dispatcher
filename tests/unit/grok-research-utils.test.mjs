import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  buildRollingUtcWindow,
  decodeXSnowflakeUtcMs,
  extractXHandleFromUrl,
  extractXStatusId,
  isPrivateOrReservedIp,
  evaluateStoryDeterministically,
  buildResearchPrompts,
  classifyNonXSource,
  detectGenericLandingPage,
  validateUnderlyingEventDate,
  computeEventRelation,
} from '../../src/grok-research-utils.mjs';

test('buildRollingUtcWindow produces exact 48h UTC bounds without +1d spillover', () => {
  const now = new Date('2026-12-02T04:15:00.000Z');
  const win = buildRollingUtcWindow(now, 48, 5);
  assert.equal(win.fromDate, '2026-11-30');
  assert.equal(win.toDate, '2026-12-02');
  assert.equal(win.startIso, '2026-11-30T04:15:00.000Z');
  assert.equal(win.endIso, '2026-12-02T04:15:00.000Z');
  assert.equal(win.endMs - win.startMs, 48 * 3600 * 1000);
});

test('decodeXSnowflakeUtcMs decodes exact UTC timestamp from X status ID', () => {
  // Construct deterministic Snowflake ID for 2026-12-01T12:00:00.000Z
  const targetMs = Date.parse('2026-12-01T12:00:00.000Z');
  const id = ((BigInt(targetMs) - 1288834974657n) << 22n) | 12345n;
  const decoded = decodeXSnowflakeUtcMs(id.toString());
  assert.equal(decoded, targetMs);
  assert.equal(extractXStatusId(`https://x.com/AnthropicAI/status/${id.toString()}?s=20`), id.toString());
  assert.equal(extractXHandleFromUrl(`https://x.com/AnthropicAI/status/${id.toString()}`), 'anthropicai');
  assert.equal(extractXHandleFromUrl(`https://x.com/i/status/${id.toString()}`), null);
});

test('evaluateStoryDeterministically rejects out-of-window posts even if cited in annotations', () => {
  const now = new Date('2026-12-02T04:15:00.000Z');
  const win = buildRollingUtcWindow(now, 48, 5);
  // 50 hours old (outside 48h rolling window even though on 2026-11-30!)
  const oldMs = Date.parse('2026-11-30T02:15:00.000Z');
  const oldId = ((BigInt(oldMs) - 1288834974657n) << 22n).toString();
  const oldUrl = `https://x.com/openai/status/${oldId}`;

  const evalRes = evaluateStoryDeterministically(
    {
      headline: 'Old post on 2026-11-30 before rolling cutoff',
      x_refs: [oldUrl],
      primary_urls: [],
      are_x_refs_independent: false,
    },
    [oldUrl],
    win
  );

  assert.equal(evalRes.accepted, false);
  assert.equal(evalRes.credibility, 'rejected_out_of_window');
});

test('evaluateStoryDeterministically distinguishes independent corroboration from single-origin amplification', () => {
  const now = new Date('2026-12-02T04:15:00.000Z');
  const win = buildRollingUtcWindow(now, 48, 5);
  const ts1 = Date.parse('2026-12-01T15:00:00.000Z');
  const ts2 = Date.parse('2026-12-01T18:00:00.000Z');
  const id1 = ((BigInt(ts1) - 1288834974657n) << 22n).toString();
  const id2 = ((BigInt(ts2) - 1288834974657n) << 22n).toString();
  const u1 = `https://x.com/simonw/status/${id1}`;
  const u2 = `https://x.com/karpathy/status/${id2}`;

  const echoed = evaluateStoryDeterministically(
    {
      headline: 'Multiple accounts repeating one rumor',
      origin_claim_handle: 'random_leaker',
      are_x_refs_independent: false,
      x_refs: [u1, u2],
      primary_urls: [],
    },
    [u1, u2],
    win
  );
  assert.equal(echoed.accepted, true);
  assert.equal(echoed.credibility, 'single_origin_amplified');

  const independent = evaluateStoryDeterministically(
    {
      headline: 'Two researchers independently test model regression',
      are_x_refs_independent: true,
      x_refs: [u1, u2],
      primary_urls: [],
    },
    [u1, u2],
    win
  );
  assert.equal(independent.accepted, true);
  assert.equal(independent.credibility, 'corroborated_social');
});

test('evaluateStoryDeterministically requires fetched verified primary URL for primary_backed', () => {
  const now = new Date('2026-12-02T04:15:00.000Z');
  const win = buildRollingUtcWindow(now, 48, 5);
  const ts = Date.parse('2026-12-01T20:00:00.000Z');
  const id = ((BigInt(ts) - 1288834974657n) << 22n).toString();
  const xUrl = `https://x.com/anthropicai/status/${id}`;
  const pUrl = 'https://www.anthropic.com/engineering/agent-evals';

  // Unfetched / failed primary URL must NOT qualify as primary_backed
  const failedMap = new Map([[pUrl, { url: pUrl, verified: false, reason: 'http_error:404' }]]);
  const unverified = evaluateStoryDeterministically(
    { headline: 'Anthropic engineering evals post', x_refs: [xUrl], primary_urls: [pUrl] },
    [xUrl],
    win,
    failedMap
  );
  assert.equal(unverified.credibility, 'single_source_social');

  // Verified fetched HTTP 200 primary URL qualifies as primary_backed
  const okMap = new Map([[pUrl, { url: pUrl, final_url: pUrl, verified: true, title: 'Anthropic Agent Evals', reason: 'verified_primary_http_200' }]]);
  const verified = evaluateStoryDeterministically(
    { headline: 'Anthropic engineering evals post', x_refs: [xUrl], primary_urls: [pUrl] },
    [xUrl],
    win,
    okMap
  );
  assert.equal(verified.credibility, 'primary_backed');
});

test('isPrivateOrReservedIp blocks loopback, RFC1918, link-local, and IPv6 ULA', () => {
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('10.0.0.5'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.10'), true);
  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('fc00::1'), true);
  assert.equal(isPrivateOrReservedIp('1.1.1.1'), false);
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
});

test('config/grok-research.json has <=20 enabled watchlist handles and prompts avoid stale hardcoded model versions', () => {
  const cfg = JSON.parse(readFileSync(resolve('config/grok-research.json'), 'utf8'));
  const enabled = cfg.watchlist.filter((w) => w.enabled);
  assert.ok(enabled.length >= 15 && enabled.length <= 20, `Expected 15-20 enabled handles, got ${enabled.length}`);
  const win = buildRollingUtcWindow(new Date('2026-12-02T04:15:00.000Z'), 48, 5);
  const passA = buildResearchPrompts(cfg, win, 'pass_a_curated');
  const passB = buildResearchPrompts(cfg, win, 'pass_b_exploratory');
  for (const text of [passA.systemPrompt, passA.userPrompt, passB.systemPrompt, passB.userPrompt]) {
    assert.ok(!/\bGPT-5\b|\bo3\b|\bClaude 3\.5\b/i.test(text), 'Prompts must not hardcode stale model versions');
  }
});

test('classifyNonXSource separates official primary, independent benchmarks, research, and secondary journalism', () => {
  assert.equal(classifyNonXSource('https://openai.com/index/openai-aws-reinvent-2026').source_credibility, 'official_primary');
  assert.equal(classifyNonXSource('https://artificialanalysis.ai/articles/artificial-analysis-safety-index').source_credibility, 'independent_benchmark');
  assert.equal(classifyNonXSource('https://arxiv.org/abs/2611.12345').source_credibility, 'independent_research');
  const wired = classifyNonXSource('https://www.wired.com/story/amazon-ergo-benchmark');
  assert.equal(wired.source_credibility, 'credible_secondary_journalism');
  assert.equal(wired.evidence_rights_tier, 'public_factual_secondary');
  assert.equal(wired.is_primary, false);
  const xLink = classifyNonXSource('https://x.com/sama/status/1234567890123456789');
  assert.equal(xLink.evidence_rights_tier, 'x_derived_restricted');
  assert.equal(classifyNonXSource('https://example.org/unreviewed').evidence_rights_tier, 'blocked');
});

test('detectGenericLandingPage rejects stale generic product page claiming newer release (GLM-5.3 vs GLM-5.4)', () => {
  const staleLanding = detectGenericLandingPage(
    'https://z.ai/model-api',
    { title: 'Start building with GLM-5.3', description: 'API access for GLM-5.3', textSample: 'GLM-5.3 documentation' },
    ['GLM-5.4']
  );
  assert.equal(staleLanding.is_generic_landing_page, true);
  assert.equal(staleLanding.substantiated, false);

  const specificDoc = detectGenericLandingPage(
    'https://platform.stepfun.com/docs/zh/guides/models/step-5',
    { title: 'Step-5 Model Guide', textSample: 'Step-5 release details' },
    ['Step-5']
  );
  assert.equal(specificDoc.is_generic_landing_page, false);
  assert.equal(specificDoc.substantiated, true);
});

test('validateUnderlyingEventDate rejects old announcements re-discussed on X', () => {
  const win = buildRollingUtcWindow(new Date('2026-12-02T04:15:00.000Z'), 48, 5);
  const stale = validateUnderlyingEventDate('2026-11-15T12:00:00Z', win);
  assert.equal(stale.has_date, true);
  assert.equal(stale.in_window, false);
  assert.equal(stale.reason, 'underlying_development_predates_window');

  const fresh = validateUnderlyingEventDate('2026-12-01T16:30:00Z', win);
  assert.equal(fresh.has_date, true);
  assert.equal(fresh.in_window, true);
});

test('computeEventRelation merges exact duplicates while preserving evolving story clusters', () => {
  const existing = {
    company: 'Amazon',
    product: 'Nova Ergo',
    headline: 'Amazon Unveils Ergo Model Family at AWS re:Invent',
    evidence_urls: ['https://www.aboutamazon.com/news/aws/amazon-ergo'],
  };

  const exactDup = computeEventRelation(
    {
      company: 'Amazon',
      headline: 'Amazon Announces Ergo Model Family at re:Invent',
      canonical_url: 'https://www.aboutamazon.com/news/aws/amazon-ergo',
      signal_type: 'model_release_or_improvement',
    },
    existing
  );
  assert.equal(exactDup.relation, 'same_event');

  const benchmarkFollowUp = computeEventRelation(
    {
      company: 'Amazon',
      product: 'Ergo',
      headline: 'Artificial Analysis Benchmarks Amazon Ergo Throughput and Intelligence',
      canonical_url: 'https://artificialanalysis.ai/models/amazon-ergo',
      signal_type: 'independent_benchmark',
    },
    existing
  );
  assert.equal(benchmarkFollowUp.relation, 'evolving_story_cluster');
});
