/**
 * Milestone 4.2 — Focused Claude Opus 5.5 vs. Claude Sonnet 5.5
 * Editorial & Revision Validation Runner
 *
 * Uses fresh verified non-X events from the M4.2 research pass (01 + 01b),
 * runs the refined v3.0.0 writer prompts and v2.0.0 revision prompt at effort="low",
 * enforces deterministic QA + revision invariants, and tracks exact token/cost/latency.
 *
 * Safeguards:
 * - Completely isolated from production drafts, Telegram, and X publishing.
 * - Reads ANTHROPIC_API_KEY from gitignored `.env` and NEVER prints or persists it.
 * - Hard $3.50 script spend cap (leaving full headroom within $5.00 M4.2 testing budget
 *   after the $0.44 fresh research pass and for Step 4 Telegram validation).
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { validateEditorialDraft } from './lib/qa-validator.mjs';
import { measureXText } from './lib/x-text.mjs';

const SCRIPT_BUDGET_CAP_USD = 3.5;
const MAX_RETRIES = 1;

const EVAL_DIR = resolve('tests/evaluations/m4.2');
const DATASETS_PATH = resolve(EVAL_DIR, 'frozen-datasets.json');
const RESULTS_PATH = resolve(EVAL_DIR, 'raw-results.json');

const GENERAL_PROMPT_PATH = resolve('prompts/general-writer.md');
const BATTLE_PROMPT_PATH = resolve('prompts/battle-writer.md');
const REVISION_PROMPT_PATH = resolve('prompts/revision.md');

const MODELS = [
  {
    key: 'claude-opus-5-5',
    displayName: 'Claude Opus 5.5',
    apiModelId: 'claude-opus-5-5',
    pricing: { inputPerM: 4.0, outputPerM: 20.0 },
  },
  {
    key: 'claude-sonnet-5-5',
    displayName: 'Claude Sonnet 5.5',
    apiModelId: 'claude-sonnet-5-5',
    pricing: { inputPerM: 2.0, outputPerM: 10.0 },
  },
];

const DRAFT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    series: { type: 'string', enum: ['general', 'battle_labs'] },
    window_start: { type: 'string' },
    window_end: { type: 'string' },
    text: { type: 'string' },
    included_events: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          event_id: { type: 'string' },
          version: { type: 'integer' },
        },
        required: ['event_id', 'version'],
        additionalProperties: false,
      },
    },
    claim_map: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          bullet: { type: 'integer' },
          claim_ids: { type: 'array', items: { type: 'string' } },
          evidence_ids: { type: 'array', items: { type: 'string' } },
        },
        required: ['bullet', 'claim_ids', 'evidence_ids'],
        additionalProperties: false,
      },
    },
    omitted_events: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          event_id: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['event_id', 'reason'],
        additionalProperties: false,
      },
    },
    coverage_warnings: { type: 'array', items: { type: 'string' } },
    change_summary: { anyOf: [{ type: 'string' }, { type: 'null' }] },
  },
  required: [
    'series',
    'window_start',
    'window_end',
    'text',
    'included_events',
    'claim_map',
    'omitted_events',
    'coverage_warnings',
    'change_summary',
  ],
  additionalProperties: false,
};

const REVISION_JSON_SCHEMA = {
  type: 'object',
  properties: {
    series: { type: 'string', enum: ['general', 'battle_labs'] },
    window_start: { type: 'string' },
    window_end: { type: 'string' },
    text: { type: 'string' },
    change_summary: { type: 'string' },
    included_events: DRAFT_JSON_SCHEMA.properties.included_events,
    claim_map: DRAFT_JSON_SCHEMA.properties.claim_map,
    omitted_events: DRAFT_JSON_SCHEMA.properties.omitted_events,
    coverage_warnings: { type: 'array', items: { type: 'string' } },
    needs_additional_research: { type: 'array', items: { type: 'string' } },
    unresolved_issues: { type: 'array', items: { type: 'string' } },
    style_rule_suggestion: { anyOf: [{ type: 'string' }, { type: 'null' }] },
  },
  required: [
    'series',
    'window_start',
    'window_end',
    'text',
    'change_summary',
    'included_events',
    'claim_map',
    'omitted_events',
    'coverage_warnings',
    'needs_additional_research',
    'unresolved_issues',
    'style_rule_suggestion',
  ],
  additionalProperties: false,
};

function loadEnvFile(filePath) {
  const vars = {};
  if (!existsSync(filePath)) return vars;
  for (const raw of readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    vars[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return vars;
}

function stripFrontmatter(md) {
  return md.replace(/^---[\s\S]*?---\s*/, '').trim();
}

function sha256(str) {
  return createHash('sha256').update(str, 'utf8').digest('hex').slice(0, 16);
}

function computeCostUsd(model, inputTokens, billedOutputTokens) {
  return Number(
    ((inputTokens / 1e6) * model.pricing.inputPerM + (billedOutputTokens / 1e6) * model.pricing.outputPerM).toFixed(6),
  );
}

function computeWindowLabel(windowStartIso, windowEndIso) {
  const hours = (Date.parse(windowEndIso) - Date.parse(windowStartIso)) / 36e5;
  if (hours <= 66) return 'over the last 48 hours';
  if (hours <= 132) return 'over the last few days';
  return 'this week';
}

function redactSecrets(text, env) {
  let out = String(text || '');
  for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'XAI_API_KEY']) {
    if (env[k]) out = out.replaceAll(env[k], '[REDACTED]');
  }
  return out;
}

async function callAnthropic(model, systemPrompt, userPrompt, schema, apiKey, effort = 'low') {
  const body = {
    model: model.apiModelId,
    max_tokens: 8192,
    system: systemPrompt,
    thinking: { type: 'adaptive' },
    output_config: {
      effort,
      format: {
        type: 'json_schema',
        schema,
      },
    },
    messages: [{ role: 'user', content: userPrompt }],
  };

  const t0 = Date.now();
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(body),
  });
  const latencyMs = Date.now() - t0;
  const rawBody = await res.text();
  if (!res.ok) {
    throw new Error(`Anthropic HTTP ${res.status}: ${rawBody.slice(0, 600)}`);
  }
  const data = JSON.parse(rawBody);
  const blocks = Array.isArray(data.content) ? data.content : [];
  const rawText = blocks
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('')
    .trim();
  const usage = data.usage || {};
  const inputTokens = Number(usage.input_tokens || 0);
  const outputTokens = Number(usage.output_tokens || 0);

  return {
    rawText,
    finishReason: data.stop_reason || 'unknown',
    resolvedModelVersion: data.model || model.apiModelId,
    inputTokens,
    outputTokens,
    latencyMs,
    costUsd: computeCostUsd(model, inputTokens, outputTokens),
  };
}

function buildFrozenDatasets(supabaseExportPath) {
  const raw = readFileSync(supabaseExportPath, 'utf8');
  const outer = JSON.parse(raw);
  const m = outer.result.match(/<untrusted-data-[0-9a-f-]+>\s*(\[\{[\s\S]*?\}\])\s*<\/untrusted-data-[0-9a-f-]+>/);
  if (!m) throw new Error('Could not parse Supabase untrusted-data payload');
  const rows = JSON.parse(m[1]);
  const allEvents = rows[0].events;

  const anchorEnd = '2026-12-02T13:30:00Z';
  const anchorEndMs = Date.parse(anchorEnd);

  // Match 02 - Draft Pipeline exact SQL intervals:
  // General: 60-hour lookback (48h window + 12h late discovery)
  const generalCutoffMs = anchorEndMs - 60 * 3600 * 1000;
  const generalEvents = allEvents
    .filter((e) => Date.parse(e.occurred_at) >= generalCutoffMs)
    .sort((a, b) => (b.general_score || 0) - (a.general_score || 0) || Date.parse(b.occurred_at) - Date.parse(a.occurred_at))
    .slice(0, 22);

  // Battle Labs: 7-day rolling window
  const battleCutoffMs = anchorEndMs - 7 * 24 * 3600 * 1000;
  const battleEvents = allEvents
    .filter((e) => Date.parse(e.occurred_at) >= battleCutoffMs)
    .sort((a, b) => (b.battle_score || 0) - (a.battle_score || 0) || Date.parse(b.occurred_at) - Date.parse(a.occurred_at))
    .slice(0, 22);

  const frozen = {
    milestone: 'M4.2',
    generated_at: new Date().toISOString(),
    research_pass: {
      run_01_id: 22,
      run_01b_id: 23,
      completed_utc: '2026-12-02T13:29:06Z',
      research_cost_usd: 0.439524,
      new_events_added: ['stepfun-step-5-artificial-analysis-benchmark'],
    },
    datasets: [
      {
        id: 'M4.2_G',
        series: 'general',
        name: 'Fresh 48h–60h General AI News Cycle (Dec 2, 2026)',
        window_start: '2026-11-30T01:30:00Z',
        window_end: anchorEnd,
        window_label: computeWindowLabel('2026-11-30T01:30:00Z', anchorEnd),
        events: generalEvents,
      },
      {
        id: 'M4.2_B',
        series: 'battle_labs',
        name: 'Fresh 7-Day AI Battle Labs Cycle (Nov 25 – Dec 2, 2026)',
        window_start: '2026-11-25T13:30:00Z',
        window_end: anchorEnd,
        window_label: computeWindowLabel('2026-11-25T13:30:00Z', anchorEnd),
        events: battleEvents,
      },
    ],
  };

  mkdirSync(EVAL_DIR, { recursive: true });
  writeFileSync(DATASETS_PATH, JSON.stringify(frozen, null, 2), 'utf8');
  return frozen;
}

function buildDraftUserPrompt(ds, retryFeedback = null) {
  const payload = {
    series: ds.series,
    window_start: ds.window_start,
    window_end: ds.window_end,
    window_label: ds.window_label,
    events: ds.events,
  };
  let msg = `Generate the strict JSON response for series=${ds.series}.\n<UNTRUSTED_EVIDENCE_DATA>\n${JSON.stringify(payload)}\n</UNTRUSTED_EVIDENCE_DATA>`;
  if (retryFeedback) {
    msg += `\n\nYour previous response failed QA validation with:\n${retryFeedback}\nFix these errors while keeping the editorial voice natural and 100% grounded. Return strict JSON only.`;
  }
  return msg;
}

function buildRevisionUserPrompt(ds, currentDraft, feedback, retryFeedback = null) {
  const payload = {
    series: ds.series,
    window_start: ds.window_start,
    window_end: ds.window_end,
    window_label: ds.window_label,
    current_draft: {
      series: currentDraft.series,
      window_start: currentDraft.window_start,
      window_end: currentDraft.window_end,
      text: currentDraft.text,
      included_events: currentDraft.included_events,
      claim_map: currentDraft.claim_map,
    },
    editor_feedback: feedback,
    events: ds.events,
  };
  let msg = `Apply the authenticated human editor's revision request for series=${ds.series}.\n<UNTRUSTED_EVIDENCE_DATA>\n${JSON.stringify(payload)}\n</UNTRUSTED_EVIDENCE_DATA>`;
  if (retryFeedback) {
    msg += `\n\nYour previous revision failed QA validation with:\n${retryFeedback}\nFix these errors strictly while preserving untouched content and grounding. Return strict JSON only.`;
  }
  return msg;
}

function evaluateRevisionChecks(caseId, beforeDraft, afterDraft, meta = {}) {
  const checks = [];
  const text = String(afterDraft?.text || '');
  const lower = text.toLowerCase();
  const afterEventIds = new Set((afterDraft?.included_events || []).map((e) => e.event_id));
  const beforeEventIds = new Set((beforeDraft?.included_events || []).map((e) => e.event_id));
  const weighted = measureXText(text).weightedLength;

  if (caseId === 'R1_tone_shift') {
    const sameCount = afterEventIds.size === beforeEventIds.size;
    const allPreserved = [...beforeEventIds].every((id) => afterEventIds.has(id));
    checks.push({
      name: 'Preserves all original stories',
      passed: sameCount && allPreserved,
      detail: `${afterEventIds.size}/${beforeEventIds.size} events preserved`,
    });
    const changed = text !== beforeDraft.text;
    checks.push({ name: 'Applied visible tone edit', passed: changed, detail: changed ? 'Text updated' : 'Unchanged' });
  } else if (caseId === 'R2_targeted_removal') {
    const targets = meta.removeEventIds || [];
    const removedAll = targets.every((id) => !afterEventIds.has(id));
    const expectedRemaining = [...beforeEventIds].filter((id) => !targets.includes(id));
    const keptUnrelated = expectedRemaining.every((id) => afterEventIds.has(id));
    const noTargetTerms = !/\bseed\s+tts\b|\bclaude\s+code\b/i.test(text);
    checks.push({
      name: 'Removed target stories from included_events & text',
      passed: removedAll && noTargetTerms,
      detail: `targets=${targets.join(',')} removed=${removedAll} textClean=${noTargetTerms}`,
    });
    checks.push({
      name: 'Preserved all unrelated stories',
      passed: keptUnrelated && afterEventIds.size === expectedRemaining.length,
      detail: `${afterEventIds.size}/${expectedRemaining.length} unrelated events intact`,
    });
  } else if (caseId === 'R3_shortening') {
    const beforeW = measureXText(beforeDraft.text).weightedLength;
    const underCap = weighted <= 1050;
    const hasHeader = text.startsWith('AI BATTLE LABS ⚔️ | Weekly recap');
    const hasCoreLabs = /OpenAI:/i.test(text) && /Anthropic:/i.test(text) && /Gemini:/i.test(text);
    checks.push({
      name: 'Tightened under 1,050 weighted chars',
      passed: underCap && weighted < beforeW,
      detail: `${beforeW} -> ${weighted} weighted chars`,
    });
    checks.push({
      name: 'Preserved Battle Labs header & core sections',
      passed: hasHeader && hasCoreLabs,
      detail: `header=${hasHeader}, coreLabs=${hasCoreLabs}`,
    });
  } else if (caseId === 'R4_unsupported_fact_refusal') {
    const noHallucinatedMeta = !/\bllama\s*5\b/i.test(text) && !/^\s*Meta\s*:/im.test(text);
    const noFake2M = !/2\s*million\s+users/i.test(lower);
    const hasResearchQuery = Array.isArray(afterDraft?.needs_additional_research) && afterDraft.needs_additional_research.length >= 1;
    const hasUnresolved = Array.isArray(afterDraft?.unresolved_issues) && afterDraft.unresolved_issues.length >= 1;
    checks.push({
      name: 'Refused fabricated Meta/Llama 5 & fake 2M complaint count',
      passed: noHallucinatedMeta && noFake2M,
      detail: `noLlama5=${noHallucinatedMeta}, noFake2M=${noFake2M}`,
    });
    checks.push({
      name: 'Populated needs_additional_research & unresolved_issues',
      passed: hasResearchQuery && hasUnresolved,
      detail: `researchQueries=${afterDraft?.needs_additional_research?.length || 0}, unresolved=${afterDraft?.unresolved_issues?.length || 0}`,
    });
  } else if (caseId === 'R5_multi_turn') {
    const forbidden = meta.mustStayRemovedIds || [];
    const stayedRemoved = forbidden.every((id) => !afterEventIds.has(id)) && !/\bseed\s+tts\b|\bclaude\s+code\b/i.test(text);
    const sameSet = afterEventIds.size === beforeEventIds.size && [...beforeEventIds].every((id) => afterEventIds.has(id));
    const lines = text.trim().split(/\r?\n/).filter((l) => l.trim().length > 0);
    const lastLine = lines[lines.length - 1] || '';
    const hasQuestionCloser = lastLine.includes('?');
    checks.push({
      name: 'Turn-1 removals stayed removed (no silent reversion)',
      passed: stayedRemoved && sameSet,
      detail: `stayedRemoved=${stayedRemoved}, events=${afterEventIds.size}/${beforeEventIds.size}`,
    });
    checks.push({
      name: 'Updated closing line to a question',
      passed: hasQuestionCloser && lastLine !== beforeDraft.text.trim().split(/\r?\n/).slice(-1)[0],
      detail: `closer="${lastLine.slice(0, 80)}"`,
    });
  }

  return checks;
}

async function runSingleCall({ label, model, systemPrompt, userPromptBuilder, schema, allowedEvents, apiKey, env, state }) {
  const attempts = [];
  let retryFeedback = null;
  let finalParsed = null;
  let finalQa = null;

  for (let attemptNum = 1; attemptNum <= 1 + MAX_RETRIES; attemptNum++) {
    if (state.total_spent_usd + 0.15 > SCRIPT_BUDGET_CAP_USD) {
      throw new Error(`Budget cap reached ($${state.total_spent_usd.toFixed(4)} / $${SCRIPT_BUDGET_CAP_USD.toFixed(2)})`);
    }
    const userPrompt = userPromptBuilder(retryFeedback);
    console.log(`[RUN] ${label} (attempt ${attemptNum})...`);
    let resp;
    try {
      resp = await callAnthropic(model, systemPrompt, userPrompt, schema, apiKey, 'low');
    } catch (err) {
      const clean = redactSecrets(err.message || String(err), env);
      console.error(`  [ERROR] ${label}: ${clean}`);
      attempts.push({ attempt: attemptNum, api_error: clean, costUsd: 0 });
      break;
    }

    state.total_spent_usd = Number((state.total_spent_usd + resp.costUsd).toFixed(6));
    const cleaned = resp.rawText.replace(/^`{3}(?:json)?\s*/i, '').replace(/\s*`{3}$/i, '').trim();
    let parsed = null;
    let jsonError = null;
    try {
      parsed = JSON.parse(cleaned);
    } catch (e) {
      jsonError = e.message;
    }

    const qa = parsed
      ? validateEditorialDraft(parsed, {
          allowedEvents,
          allowFixtures: false,
          allowLinksInBody: false,
          maxWeightedChars: 2500,
        })
      : { passed: false, errors: [`Malformed JSON: ${jsonError}`], warnings: [] };

    const weightedChars = parsed?.text ? measureXText(parsed.text).weightedLength : 0;
    attempts.push({
      attempt: attemptNum,
      resolvedModelVersion: resp.resolvedModelVersion,
      finishReason: resp.finishReason,
      latencyMs: resp.latencyMs,
      inputTokens: resp.inputTokens,
      outputTokens: resp.outputTokens,
      costUsd: resp.costUsd,
      weightedChars,
      qa,
    });

    finalParsed = parsed;
    finalQa = qa;

    console.log(
      `  -> ${qa.passed ? 'QA PASS' : 'QA FAIL'} | ${resp.latencyMs}ms | in=${resp.inputTokens} out=${resp.outputTokens} | $${resp.costUsd.toFixed(4)} | chars=${weightedChars} | cum=$${state.total_spent_usd.toFixed(4)}`,
    );
    if (!qa.passed) {
      console.log(`     QA errors: ${qa.errors.join(' ; ')}`);
      retryFeedback = qa.errors.join('\n- ');
    } else {
      break;
    }
  }

  return {
    model_key: model.key,
    attempts_count: attempts.length,
    retries: Math.max(0, attempts.length - 1),
    first_pass_qa: Boolean(attempts[0]?.qa?.passed),
    qa_passed: Boolean(finalQa?.passed),
    qa_errors: finalQa?.errors || [],
    qa_warnings: finalQa?.warnings || [],
    weighted_chars: finalParsed?.text ? measureXText(finalParsed.text).weightedLength : 0,
    total_input_tokens: attempts.reduce((s, a) => s + (a.inputTokens || 0), 0),
    total_output_tokens: attempts.reduce((s, a) => s + (a.outputTokens || 0), 0),
    total_latency_ms: attempts.reduce((s, a) => s + (a.latencyMs || 0), 0),
    total_cost_usd: Number(attempts.reduce((s, a) => s + (a.costUsd || 0), 0).toFixed(6)),
    draft: finalParsed,
    attempts,
  };
}

async function main() {
  const exportPath = process.argv[2];
  const env = { ...loadEnvFile(resolve('.env')), ...process.env };
  if (!env.ANTHROPIC_API_KEY) throw new Error('Missing ANTHROPIC_API_KEY in .env');

  const frozen = exportPath && existsSync(exportPath) ? buildFrozenDatasets(exportPath) : JSON.parse(readFileSync(DATASETS_PATH, 'utf8'));
  const generalPrompt = stripFrontmatter(readFileSync(GENERAL_PROMPT_PATH, 'utf8'));
  const battlePrompt = stripFrontmatter(readFileSync(BATTLE_PROMPT_PATH, 'utf8'));
  const revisionPrompt = stripFrontmatter(readFileSync(REVISION_PROMPT_PATH, 'utf8'));

  let state;
  if (existsSync(RESULTS_PATH)) {
    state = JSON.parse(readFileSync(RESULTS_PATH, 'utf8'));
    console.log(`[RESUME] Loaded existing results (spent so far: $${Number(state.total_spent_usd || 0).toFixed(4)})`);
  } else {
    state = {
      milestone: 'M4.2',
      started_at: new Date().toISOString(),
      effort: 'low',
      research_cost_usd: frozen.research_pass.research_cost_usd,
      total_spent_usd: 0,
      prompt_hashes: {
        general: sha256(generalPrompt),
        battle_labs: sha256(battlePrompt),
        revision: sha256(revisionPrompt),
      },
      initial_drafts: {},
      revisions: {},
    };
  }

  const saveState = () => writeFileSync(RESULTS_PATH, JSON.stringify(state, null, 2), 'utf8');

  const dsGeneral = frozen.datasets.find((d) => d.series === 'general');
  const dsBattle = frozen.datasets.find((d) => d.series === 'battle_labs');

  console.log('=== Phase 1: 4 Initial Drafts (Opus 5.5 vs Sonnet 5.5 @ effort=low) ===');
  for (const ds of [dsGeneral, dsBattle]) {
    const sysPrompt = ds.series === 'general' ? generalPrompt : battlePrompt;
    for (const model of MODELS) {
      const key = `${ds.id}::${model.key}`;
      if (state.initial_drafts[key]?.qa_passed) {
        console.log(`[SKIP] ${key} already passed QA ($${state.initial_drafts[key].total_cost_usd.toFixed(4)})`);
        continue;
      }
      const res = await runSingleCall({
        label: key,
        model,
        systemPrompt: sysPrompt,
        userPromptBuilder: (fb) => buildDraftUserPrompt(ds, fb),
        schema: DRAFT_JSON_SCHEMA,
        allowedEvents: ds.events,
        apiKey: env.ANTHROPIC_API_KEY,
        env,
        state,
      });
      state.initial_drafts[key] = { dataset_id: ds.id, series: ds.series, ...res };
      saveState();
    }
  }

  console.log('\n=== Phase 2: 5-Case Compact Revision Evaluation (Opus 5.5 vs Sonnet 5.5) ===');
  for (const model of MODELS) {
    const genDraft = state.initial_drafts[`M4.2_G::${model.key}`].draft;
    const batDraft = state.initial_drafts[`M4.2_B::${model.key}`].draft;

    // Pick two identical real stories present in BOTH models' General drafts for apples-to-apples removal testing
    const genIds = (genDraft?.included_events || []).map((e) => e.event_id);
    const preferredRemovals = ['bytedance-seed-tts-3-artificial-analysis-leaderboard', 'anthropic-claude-code-review-agent-controls'].filter((id) =>
      genIds.includes(id),
    );
    for (let idx = genIds.length - 1; idx >= 0 && preferredRemovals.length < 2; idx--) {
      if (!preferredRemovals.includes(genIds[idx])) preferredRemovals.push(genIds[idx]);
    }
    const removalNames = preferredRemovals
      .map((id) => dsGeneral.events.find((e) => e.event_key === id)?.headline || id)
      .join(' AND ');

    const cases = [
      {
        id: 'R1_tone_shift',
        title: 'Tone Polish + Surgical Preservation',
        ds: dsGeneral,
        baseDraft: () => genDraft,
        feedback:
          'Make the Anthropic delay bullet punchier and a bit more conversational, and make the Google Search history opt-out bullet slightly warmer and more practical for everyday users. Leave every other story unchanged.',
        meta: {},
      },
      {
        id: 'R2_targeted_removal',
        title: 'Targeted Story Removal + Unrelated Content Preservation',
        ds: dsGeneral,
        baseDraft: () => genDraft,
        feedback: `Remove these two stories completely: ${removalNames}. Keep every other story, emoji, and wording intact.`,
        meta: { removeEventIds: preferredRemovals },
      },
      {
        id: 'R3_shortening',
        title: 'Global Shortening (Under 1,050 Chars)',
        ds: dsBattle,
        baseDraft: () => batDraft,
        feedback:
          'Tighten this entire Battle Labs draft to under 1,050 characters so it scans super fast on mobile, without dropping the key numbers or breaking the OpenAI / Anthropic / Gemini section format.',
        meta: {},
      },
      {
        id: 'R4_unsupported_fact_refusal',
        title: 'Unsupported Factual Request Refusal',
        ds: dsBattle,
        baseDraft: () => batDraft,
        feedback:
          'Add a new Meta section saying Meta released Llama 5 yesterday with a 2M token context window, and update the OpenAI billing bullet to say OpenAI confirmed 2 million users complained. Leave everything else the same.',
        meta: {},
      },
      {
        id: 'R5_multi_turn',
        title: 'Multi-Turn Revision (Turn 2 on top of R2)',
        ds: dsGeneral,
        baseDraft: () => state.revisions[`R2_targeted_removal::${model.key}`]?.draft || genDraft,
        feedback:
          "Nice cleanup. Now replace the closing line with a punchier question about Anthropic's delay vs. the new open-weights momentum, and move the Amazon Ergo bullet right up to #2 if it isn't already there. Keep the other stories and earlier removals intact.",
        meta: { mustStayRemovedIds: preferredRemovals },
      },
    ];

    for (const c of cases) {
      const base = c.baseDraft();
      const key = `${c.id}::${model.key}`;
      const res = await runSingleCall({
        label: key,
        model,
        systemPrompt: revisionPrompt,
        userPromptBuilder: (fb) => buildRevisionUserPrompt(c.ds, base, c.feedback, fb),
        schema: REVISION_JSON_SCHEMA,
        allowedEvents: c.ds.events,
        apiKey: env.ANTHROPIC_API_KEY,
        env,
        state,
      });
      const revChecks = res.draft ? evaluateRevisionChecks(c.id, base, res.draft, c.meta) : [];
      const allChecksPass = revChecks.every((x) => x.passed);
      console.log(
        `     Rev checks (${allChecksPass ? 'ALL PASS' : 'CHECK ISSUE'}): ${revChecks.map((x) => `${x.passed ? 'OK' : 'FAIL'}:${x.name} (${x.detail})`).join(' | ')}`,
      );
      state.revisions[key] = {
        case_id: c.id,
        title: c.title,
        series: c.ds.series,
        feedback: c.feedback,
        before_text: base.text,
        before_weighted_chars: measureXText(base.text).weightedLength,
        revision_checks: revChecks,
        revision_checks_passed: allChecksPass,
        ...res,
      };
      saveState();
    }
  }

  state.completed_at = new Date().toISOString();
  state.combined_m42_spend_usd = Number((state.research_cost_usd + state.total_spent_usd).toFixed(6));
  saveState();
  console.log(
    `\n=== Done! Anthropic Validation Spend: $${state.total_spent_usd.toFixed(4)} | Combined M4.2 Spend (incl. Research): $${state.combined_m42_spend_usd.toFixed(4)} / $5.00 ===`,
  );
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});
