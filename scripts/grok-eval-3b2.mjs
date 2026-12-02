/**
 * Milestone 3B.2 Controlled Grok Research Intelligence Evaluation Runner.
 *
 * Scope & safety:
 * - Isolated from Supabase and core workflows 01-05 (zero DB writes, zero Telegram sends).
 * - Reads XAI_API_KEY from gitignored `.env` (never prints or writes secrets).
 * - Enforces a hard cumulative API spend cap ($1.75 abort ceiling under the $2.00 milestone cap).
 * - Passes `store: false` on every xAI request; never persists raw verbatim X post bodies.
 * - Evaluates:
 *     1. Model A (grok-4.20-0309-reasoning): Pass A (Curated 20-handle watchlist) + Pass B (Community Pulse)
 *     2. Model B (grok-4.20-0309-non-reasoning): Pass A (Curated 20-handle watchlist) + Pass B (Community Pulse)
 *     3. Experimental targeted web_search primary-source discovery on top 4 unverified social leads
 *        using ONLY high-level factual entity/topic queries (no raw X text), followed by SSRF-safe HTTP verification.
 *
 * Usage: node scripts/grok-eval-3b2.mjs [--out <path>]
 */
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
  buildRollingUtcWindow,
  buildResearchPrompts,
  parseXaiResponse,
  verifyPrimaryUrl,
  evaluateStoryDeterministically,
  isXUrl,
} from '../src/grok-research-utils.mjs';

function loadEnvFile(filePath) {
  const vars = {};
  if (!existsSync(filePath)) return vars;
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    vars[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return vars;
}

const env = { ...loadEnvFile(resolve('.env')), ...process.env };
const apiKey = env.XAI_API_KEY;
if (!apiKey) {
  console.error('XAI_API_KEY is not set in local .env.');
  process.exit(1);
}

const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const outPath = outIdx !== -1 && args[outIdx + 1] ? resolve(args[outIdx + 1]) : null;

const config = JSON.parse(readFileSync(resolve('config/grok-research.json'), 'utf8'));
const HARD_ABORT_USD = Number(config.cost_controls?.experiment_hard_abort_usd ?? 1.75);
const TOTAL_CAP_USD = Number(config.cost_controls?.experiment_total_cap_usd ?? 2.0);
const WATCHLIST_HANDLES = (config.watchlist || []).filter((w) => w.enabled).map((w) => w.handle);

const windowInfo = buildRollingUtcWindow(
  new Date(),
  Number(config.window?.rolling_hours ?? 48),
  Number(config.window?.clock_skew_future_minutes ?? 5)
);

let cumulativeSpendUsd = 0;

async function callXaiResponses(payload, label) {
  if (cumulativeSpendUsd >= HARD_ABORT_USD) {
    throw new Error(`Budget guard triggered before ${label}: spend=$${cumulativeSpendUsd.toFixed(6)} >= abort ceiling $${HARD_ABORT_USD}`);
  }
  const startedMs = Date.now();
  const res = await fetch('https://api.x.ai/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const elapsedMs = Date.now() - startedMs;
  const rawBody = await res.text();
  if (!res.ok) {
    throw new Error(
      `xAI API failed for ${label} (HTTP ${res.status}, ${elapsedMs}ms): ${rawBody.slice(0, 500).replaceAll(apiKey, '[REDACTED]')}`
    );
  }
  const json = JSON.parse(rawBody);
  const parsed = parseXaiResponse(json, { model: payload.model });
  cumulativeSpendUsd = Number((cumulativeSpendUsd + parsed.usage.exact_cost_usd).toFixed(6));

  const retentionHeaders = {
    x_data_retention: res.headers.get('x-data-retention'),
    x_zero_data_retention: res.headers.get('x-zero-data-retention'),
  };

  return {
    label,
    elapsed_ms: elapsedMs,
    http_status: res.status,
    retention_headers: retentionHeaders,
    parsed_response: parsed,
  };
}

async function runPass(model, passType) {
  const { systemPrompt, userPrompt } = buildResearchPrompts(config, windowInfo, passType);
  const isPassA = passType === 'pass_a_curated';
  const maxTurns = isPassA
    ? Number(config.cost_controls?.pass_a_max_turns ?? 2)
    : Number(config.cost_controls?.pass_b_max_turns ?? 3);

  const xSearchTool = {
    type: 'x_search',
    from_date: windowInfo.fromDate,
    to_date: windowInfo.toDate,
    enable_image_understanding: false,
    enable_video_understanding: false,
  };
  if (isPassA) {
    xSearchTool.allowed_x_handles = WATCHLIST_HANDLES;
  }

  const payload = {
    model,
    store: false,
    temperature: 0.2,
    max_turns: maxTurns,
    input: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    tools: [xSearchTool],
  };

  console.log(`\n>>> Running ${model} | ${passType} (max_turns=${maxTurns}, handles=${isPassA ? WATCHLIST_HANDLES.length : 'ALL'})...`);
  const callResult = await callXaiResponses(payload, `${model}:${passType}`);
  const pr = callResult.parsed_response;
  const rawStories = Array.isArray(pr.parsed?.stories) ? pr.parsed.stories : [];

  // Collect and verify all non-X primary URLs
  const primaryFetchMap = new Map();
  for (const s of rawStories) {
    const context = `${s?.headline || ''} ${(s?.companies || []).join(' ')} ${s?.summary || ''}`;
    const urls = Array.isArray(s?.primary_urls) ? s.primary_urls.filter((u) => typeof u === 'string' && !isXUrl(u)) : [];
    for (const u of urls) {
      if (!primaryFetchMap.has(u)) {
        primaryFetchMap.set(u, await verifyPrimaryUrl(u, context));
      }
    }
  }

  const evaluatedStories = rawStories.map((s) =>
    evaluateStoryDeterministically(s, pr.annotation_urls, windowInfo, primaryFetchMap)
  );
  const accepted = evaluatedStories.filter((s) => s.accepted);
  const rejected = evaluatedStories.filter((s) => !s.accepted);

  const credibilityCounts = {};
  const signalCounts = {};
  const companyCounts = {};
  for (const s of evaluatedStories) {
    credibilityCounts[s.credibility] = (credibilityCounts[s.credibility] || 0) + 1;
    if (s.accepted) {
      signalCounts[s.signal_type] = (signalCounts[s.signal_type] || 0) + 1;
      for (const c of s.companies) companyCounts[c] = (companyCounts[c] || 0) + 1;
    }
  }

  console.log(
    `    Done in ${callResult.elapsed_ms}ms | cost=$${pr.usage.exact_cost_usd.toFixed(6)} (cum=$${cumulativeSpendUsd.toFixed(6)})`
    + ` | x_calls=${pr.usage.x_search_calls} posts=${pr.usage.x_posts_fetched} users=${pr.usage.x_users_fetched}`
    + ` | tokens in=${pr.usage.input_tokens} (cached=${pr.usage.cached_tokens}) out=${pr.usage.output_tokens} (reasoning=${pr.usage.reasoning_tokens})`
    + ` | stories=${rawStories.length} (accepted=${accepted.length}, rejected=${rejected.length}) parse_err=${pr.parse_error || 'none'}`
  );

  return {
    model,
    pass: passType,
    max_turns_requested: maxTurns,
    elapsed_ms: callResult.elapsed_ms,
    retention_headers: callResult.retention_headers,
    usage: pr.usage,
    tool_calls_observed: pr.tool_calls_observed,
    annotation_count: pr.annotation_urls.length,
    parse_error: pr.parse_error,
    coverage_notes: Array.isArray(pr.parsed?.coverage_notes) ? pr.parsed.coverage_notes : [],
    counts: {
      raw: rawStories.length,
      accepted: accepted.length,
      rejected: rejected.length,
      by_credibility: credibilityCounts,
      by_signal_type: signalCounts,
      by_company: companyCounts,
    },
    stories: evaluatedStories,
  };
}

async function runTargetedWebDiscoveryProbe(leads) {
  if (!leads.length) return null;
  if (cumulativeSpendUsd >= HARD_ABORT_USD) {
    console.log('Skipping targeted web discovery probe: budget guard reached.');
    return null;
  }

  // Build clean, rights-compliant entity/topic briefs (ZERO X handles, ZERO X URLs, ZERO tweet text)
  const sanitizedBriefs = leads.map((lead, idx) => ({
    lead_id: `lead_${idx + 1}`,
    topic: lead.headline,
    companies: lead.companies,
    approx_date_utc: (lead.latest_x_utc || windowInfo.endIso).slice(0, 10),
  }));

  const maxTurns = Number(config.cost_controls?.web_discovery_max_turns ?? 3);
  const payload = {
    model: 'grok-4.20-0309-non-reasoning',
    store: false,
    temperature: 0.1,
    max_turns: maxTurns,
    input: [
      {
        role: 'system',
        content: `You are a factual primary-source locator. Given high-level AI news topics, use web_search to locate official primary supporting web pages (official company blog posts, documentation, pricing pages, GitHub repos/releases, Hugging Face model cards, arXiv/technical reports, benchmark leaderboards, or reputable tech journalism).
Strict rules:
- NEVER return x.com, twitter.com, or t.co URLs.
- NEVER invent URLs. Only return URLs actually retrieved by web_search.
- If no credible non-X supporting web page exists yet, return an empty array for that lead.
- Return STRICT JSON ONLY matching:
{
  "results": [
    {
      "lead_id": "lead_1",
      "candidate_urls": [
        {
          "url": "https://...",
          "source_kind": "official_blog | docs_or_pricing | github_or_hf | paper_or_benchmark | press_report",
          "why_relevant": "1 short sentence"
        }
      ],
      "search_note": "brief note if nothing official found"
    }
  ]
}`,
      },
      {
        role: 'user',
        content: `Locate non-X primary supporting URLs published around ${windowInfo.fromDate} to ${windowInfo.toDate} for these ${sanitizedBriefs.length} AI topics:\n${JSON.stringify(sanitizedBriefs, null, 2)}\nReturn strict JSON only.`,
      },
    ],
    tools: [
      {
        type: 'web_search',
        excluded_domains: ['x.com', 'twitter.com'],
        enable_image_understanding: false,
      },
    ],
  };

  console.log(`\n>>> Running Targeted Web-Source Discovery Probe (${sanitizedBriefs.length} leads, max_turns=${maxTurns})...`);
  const callResult = await callXaiResponses(payload, 'web_discovery_probe');
  const pr = callResult.parsed_response;
  const results = Array.isArray(pr.parsed?.results) ? pr.parsed.results : [];

  const verifiedResults = [];
  for (const brief of sanitizedBriefs) {
    const match = results.find((r) => r.lead_id === brief.lead_id) || { lead_id: brief.lead_id, candidate_urls: [], search_note: 'missing_in_output' };
    const candidates = Array.isArray(match.candidate_urls) ? match.candidate_urls : [];
    const checked = [];
    for (const c of candidates) {
      if (!c?.url || isXUrl(c.url)) continue;
      const inAnnotations = pr.annotation_urls.some((au) => au.replace(/\/+$/, '') === c.url.replace(/\/+$/, ''));
      const fetchEval = await verifyPrimaryUrl(c.url, `${brief.topic} ${brief.companies.join(' ')}`);
      checked.push({
        ...c,
        in_web_annotations: inAnnotations,
        fetch_eval: fetchEval,
      });
    }
    verifiedResults.push({
      lead_id: brief.lead_id,
      topic: brief.topic,
      search_note: match.search_note || '',
      checked_urls: checked,
      upgraded_to_primary_backed: checked.some((c) => c.fetch_eval.verified),
    });
  }

  console.log(
    `    Done in ${callResult.elapsed_ms}ms | cost=$${pr.usage.exact_cost_usd.toFixed(6)} (cum=$${cumulativeSpendUsd.toFixed(6)})`
    + ` | web_calls=${pr.usage.web_search_calls} | upgraded=${verifiedResults.filter((r) => r.upgraded_to_primary_backed).length}/${sanitizedBriefs.length}`
  );

  return {
    elapsed_ms: callResult.elapsed_ms,
    usage: pr.usage,
    tool_calls_observed: pr.tool_calls_observed,
    annotation_count: pr.annotation_urls.length,
    parse_error: pr.parse_error,
    leads_tested: verifiedResults,
  };
}

async function main() {
  console.log('=== Milestone 3B.2 Controlled Grok Evaluation ===');
  console.log(`Frozen 48h UTC window: ${windowInfo.startIso} -> ${windowInfo.endIso} (from_date=${windowInfo.fromDate}, to_date=${windowInfo.toDate})`);
  console.log(`Watchlist handles (${WATCHLIST_HANDLES.length}): ${WATCHLIST_HANDLES.join(', ')}`);
  console.log(`Budget cap: $${TOTAL_CAP_USD.toFixed(2)} (hard abort at $${HARD_ABORT_USD.toFixed(2)})`);

  const models = ['grok-4.20-0309-reasoning', 'grok-4.20-0309-non-reasoning'];
  const runs = {};

  for (const model of models) {
    const passA = await runPass(model, 'pass_a_curated');
    const passB = await runPass(model, 'pass_b_exploratory');
    runs[model] = {
      pass_a: passA,
      pass_b: passB,
      combined: {
        elapsed_ms: passA.elapsed_ms + passB.elapsed_ms,
        exact_cost_usd: Number((passA.usage.exact_cost_usd + passB.usage.exact_cost_usd).toFixed(6)),
        x_search_calls: passA.usage.x_search_calls + passB.usage.x_search_calls,
        x_posts_fetched: passA.usage.x_posts_fetched + passB.usage.x_posts_fetched,
        x_users_fetched: passA.usage.x_users_fetched + passB.usage.x_users_fetched,
        input_tokens: passA.usage.input_tokens + passB.usage.input_tokens,
        cached_tokens: passA.usage.cached_tokens + passB.usage.cached_tokens,
        output_tokens: passA.usage.output_tokens + passB.usage.output_tokens,
        reasoning_tokens: passA.usage.reasoning_tokens + passB.usage.reasoning_tokens,
        accepted_stories: passA.counts.accepted + passB.counts.accepted,
        rejected_stories: passA.counts.rejected + passB.counts.rejected,
      },
    };
  }

  // Pick up to 4 distinct promising accepted leads lacking verified primary URLs for targeted web discovery probe
  const unverifiedPool = [];
  const seenKey = new Set();
  for (const model of models) {
    for (const passKey of ['pass_a', 'pass_b']) {
      for (const s of runs[model][passKey].stories) {
        if (!s.accepted || s.credibility === 'primary_backed') continue;
        // Prioritize model releases, benchmarks, pricing/limits, regressions, or corroborated social leads
        const key = s.headline.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 40);
        if (seenKey.has(key)) continue;
        seenKey.add(key);
        unverifiedPool.push(s);
      }
    }
  }
  const priorityOrder = ['corroborated_social', 'single_origin_amplified', 'single_source_social'];
  const prioritySignals = new Set(['model_release_or_improvement', 'independent_benchmark', 'pricing_or_limits', 'emerging_research', 'controversy_drama']);
  unverifiedPool.sort((a, b) => {
    const sigDiff = (prioritySignals.has(b.signal_type) ? 1 : 0) - (prioritySignals.has(a.signal_type) ? 1 : 0);
    if (sigDiff !== 0) return sigDiff;
    return priorityOrder.indexOf(a.credibility) - priorityOrder.indexOf(b.credibility);
  });
  const topLeadsForWebProbe = unverifiedPool.slice(0, 4);
  const webProbe = await runTargetedWebDiscoveryProbe(topLeadsForWebProbe);

  const report = {
    generated_at_utc: new Date().toISOString(),
    window: windowInfo,
    watchlist_count: WATCHLIST_HANDLES.length,
    watchlist_handles: WATCHLIST_HANDLES,
    budget: {
      cap_usd: TOTAL_CAP_USD,
      hard_abort_usd: HARD_ABORT_USD,
      total_spent_usd: cumulativeSpendUsd,
      remaining_usd: Number((TOTAL_CAP_USD - cumulativeSpendUsd).toFixed(6)),
    },
    runs,
    web_discovery_probe: webProbe,
  };

  if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');
    console.log(`\nSaved sanitized evaluation report to ${outPath}`);
  }

  console.log('\n=== SUMMARY ===');
  for (const model of models) {
    const c = runs[model].combined;
    console.log(
      `${model}: total_cost=$${c.exact_cost_usd.toFixed(6)} | elapsed=${c.elapsed_ms}ms | x_calls=${c.x_search_calls} | posts=${c.x_posts_fetched} | users=${c.x_users_fetched} | out_tok=${c.output_tokens} (reas=${c.reasoning_tokens}) | accepted=${c.accepted_stories}, rejected=${c.rejected_stories}`
    );
  }
  console.log(`Total 3B.2 API spend: $${cumulativeSpendUsd.toFixed(6)} / $${TOTAL_CAP_USD.toFixed(2)}`);
}

main().catch((err) => {
  console.error('Evaluation failed:', String(err?.message || err).replaceAll(apiKey, '[REDACTED]'));
  console.error(`Cumulative spend before abort: $${cumulativeSpendUsd.toFixed(6)}`);
  process.exit(1);
});
