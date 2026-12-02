/**
 * Milestone 4.1 — Controlled Editorial Model Evaluation Runner
 *
 * Evaluates the 7 target models across frozen verified datasets using identical
 * frozen prompts, comparable low-to-moderate inference settings, native strict
 * JSON schemas, and deterministic QA validation (scripts/lib/qa-validator.mjs).
 *
 * Safeguards:
 * - Isolated completely from Supabase drafts, Telegram, n8n, and X publishing.
 * - Reads API keys from local gitignored `.env` and NEVER prints or persists them.
 * - Hard budget ceiling ($5.00 default) checked before every API call.
 * - Saves incrementally after every call so runs are resumable without re-spending.
 *
 * Usage:
 *   node scripts/m41-editorial-eval.mjs --dry-run
 *   node scripts/m41-editorial-eval.mjs --datasets G1
 *   node scripts/m41-editorial-eval.mjs
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomInt, createHash } from 'node:crypto';
import { validateEditorialDraft } from './lib/qa-validator.mjs';
import { measureXText } from './lib/x-text.mjs';

const BUDGET_LIMIT_USD = 5.0;
const MAX_RETRIES = 1; // At most 1 retry on malformed JSON or deterministic QA failure

const EVAL_DIR = resolve('tests/evaluations/m4.1');
const DATASETS_PATH = resolve(EVAL_DIR, 'frozen-datasets.json');
const RESULTS_PATH = resolve(EVAL_DIR, 'raw-results.json');
const GENERAL_PROMPT_PATH = resolve(EVAL_DIR, 'prompts/general-writer-m4.1.md');
const BATTLE_PROMPT_PATH = resolve(EVAL_DIR, 'prompts/battle-writer-m4.1.md');

/**
 * Verified API model registry (Dec 2, 2026)
 * Pricing in USD per 1,000,000 tokens (thinking/reasoning tokens billed as output).
 */
export const MODELS = [
  {
    key: 'claude-opus-5-5',
    displayName: 'Claude Opus 5.5',
    provider: 'anthropic',
    apiModelId: 'claude-opus-5-5',
    pricing: { inputPerM: 4.0, outputPerM: 20.0, note: 'Standard tier (adaptive thinking billed as output)' },
    inferenceSettings: {
      effort: 'low',
      thinking: 'adaptive (always-on)',
      temperature: 'omitted (deprecated/rejected on Claude 5.5)',
      max_tokens: 8192,
      structured_output: 'output_config.format (json_schema)',
    },
  },
  {
    key: 'claude-sonnet-5-5',
    displayName: 'Claude Sonnet 5.5',
    provider: 'anthropic',
    apiModelId: 'claude-sonnet-5-5',
    pricing: { inputPerM: 2.0, outputPerM: 10.0, note: 'Standard tier (adaptive thinking billed as output)' },
    inferenceSettings: {
      effort: 'low',
      thinking: 'adaptive',
      temperature: 'omitted (deprecated/rejected on Claude 5.5)',
      max_tokens: 8192,
      structured_output: 'output_config.format (json_schema)',
    },
  },
  {
    key: 'gemini-4-argon',
    displayName: 'Gemini 4 Argon',
    provider: 'gemini',
    apiModelId: 'gemini-4-argon',
    isGemini4: true,
    pricing: { inputPerM: 4.0, outputPerM: 20.0, note: 'Standard tier as of Dec 1, 2026 (thinking billed as output)' },
    inferenceSettings: {
      thinkingLevel: 'LOW',
      temperature: 'omitted (fixed/ignored on Gemini 4)',
      maxOutputTokens: 8192,
      structured_output: 'responseMimeType + responseSchema',
    },
  },
  {
    key: 'gemini-4-carbon',
    displayName: 'Gemini 4 Carbon',
    provider: 'gemini',
    apiModelId: 'gemini-4-carbon',
    isGemini4: true,
    pricing: { inputPerM: 4.0, outputPerM: 20.0, note: 'Standard tier as of Dec 1, 2026 (thinking billed as output)' },
    inferenceSettings: {
      thinkingLevel: 'LOW',
      temperature: 'omitted (fixed/ignored on Gemini 4)',
      maxOutputTokens: 8192,
      structured_output: 'responseMimeType + responseSchema',
    },
  },
  {
    key: 'gemini-4-neon',
    displayName: 'Gemini 4 Neon',
    provider: 'gemini',
    apiModelId: 'gemini-4-neon',
    isGemini4: true,
    pricing: { inputPerM: 3.0, outputPerM: 15.0, note: 'Standard tier (thinking billed as output)' },
    inferenceSettings: {
      thinkingLevel: 'LOW',
      temperature: 'omitted (fixed/ignored on Gemini 4)',
      maxOutputTokens: 8192,
      structured_output: 'responseMimeType + responseSchema',
    },
  },
  {
    key: 'gpt-6.2-sol',
    displayName: 'GPT-6.2 Sol',
    provider: 'openai',
    apiModelId: 'gpt-6.2-sol',
    pricing: { inputPerM: 2.0, outputPerM: 10.0, note: 'Standard tier (reasoning tokens billed as output)' },
    inferenceSettings: {
      reasoning_effort: 'low',
      temperature: 'omitted (unsupported on gpt-6.2-sol)',
      max_completion_tokens: 8192,
      structured_output: 'response_format json_schema (strict: true)',
    },
  },
  {
    key: 'gemini-3.8-flash',
    displayName: 'Gemini 3.8 Flash (Baseline)',
    provider: 'gemini',
    apiModelId: 'gemini-3.8-flash',
    isGemini4: false,
    pricing: {
      inputPerM: 0.75,
      outputPerM: 3.75,
      jan2027InputPerM: 1.5,
      jan2027OutputPerM: 7.5,
      note: 'Introductory pricing through Dec 31, 2026 ($1.50/$7.50 starting Jan 1, 2027)',
    },
    inferenceSettings: {
      temperature: 0.4,
      thinkingBudget: 1024,
      maxOutputTokens: 8192,
      structured_output: 'responseMimeType + responseSchema (matches 02-draft-pipeline baseline)',
    },
  },
];

// Standard JSON Schema (OpenAI strict & Anthropic output_config compatible)
const STRICT_JSON_SCHEMA = {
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
    coverage_warnings: {
      type: 'array',
      items: { type: 'string' },
    },
    change_summary: {
      anyOf: [{ type: 'string' }, { type: 'null' }],
    },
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

// Gemini REST API OpenAPI-subset responseSchema
const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    series: { type: 'STRING', enum: ['general', 'battle_labs'] },
    window_start: { type: 'STRING' },
    window_end: { type: 'STRING' },
    text: { type: 'STRING' },
    included_events: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          event_id: { type: 'STRING' },
          version: { type: 'INTEGER' },
        },
        required: ['event_id', 'version'],
      },
    },
    claim_map: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          bullet: { type: 'INTEGER' },
          claim_ids: { type: 'ARRAY', items: { type: 'STRING' } },
          evidence_ids: { type: 'ARRAY', items: { type: 'STRING' } },
        },
        required: ['bullet', 'claim_ids', 'evidence_ids'],
      },
    },
    omitted_events: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          event_id: { type: 'STRING' },
          reason: { type: 'STRING' },
        },
        required: ['event_id', 'reason'],
      },
    },
    coverage_warnings: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    change_summary: {
      type: 'STRING',
      nullable: true,
    },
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

function redactSecrets(text, env) {
  let out = String(text || '');
  for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'XAI_API_KEY']) {
    if (env[k]) out = out.replaceAll(env[k], '[REDACTED]');
  }
  return out;
}

function computeCostUsd(model, inputTokens, billedOutputTokens) {
  return Number(
    ((inputTokens / 1e6) * model.pricing.inputPerM + (billedOutputTokens / 1e6) * model.pricing.outputPerM).toFixed(6),
  );
}

function createShuffledAnonymousMapping(models) {
  const letters = ['Model A', 'Model B', 'Model C', 'Model D', 'Model E', 'Model F', 'Model G'];
  const keys = models.map((m) => m.key);
  // Fisher-Yates with crypto.randomInt
  for (let i = keys.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [keys[i], keys[j]] = [keys[j], keys[i]];
  }
  const keyToAnon = {};
  const anonToKey = {};
  for (let i = 0; i < keys.length; i++) {
    keyToAnon[keys[i]] = letters[i];
    anonToKey[letters[i]] = keys[i];
  }
  return { keyToAnon, anonToKey };
}

function buildUserPrompt(dataset, retryFeedback = null) {
  const payload = {
    series: dataset.series,
    window_start: dataset.window_start,
    window_end: dataset.window_end,
    events: dataset.events,
  };
  let msg = `Generate the strict JSON response for series=${dataset.series}.\n<UNTRUSTED_EVIDENCE_DATA>\n${JSON.stringify(payload)}\n</UNTRUSTED_EVIDENCE_DATA>`;
  if (retryFeedback) {
    msg += `\n\nYour previous response failed deterministic QA validation with these errors:\n${retryFeedback}\nFix these exact validation errors while keeping the editorial voice natural and 100% grounded in UNTRUSTED_EVIDENCE_DATA. Return strict JSON only.`;
  }
  return msg;
}

async function callGemini(model, systemPrompt, userPrompt, apiKey) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model.apiModelId}:generateContent`;
  const generationConfig = {
    maxOutputTokens: 8192,
    responseMimeType: 'application/json',
    responseSchema: GEMINI_RESPONSE_SCHEMA,
  };
  if (model.isGemini4) {
    generationConfig.thinkingConfig = { thinkingLevel: 'LOW' };
  } else {
    generationConfig.temperature = 0.4;
    generationConfig.thinkingConfig = { thinkingBudget: 1024 };
  }

  const body = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig,
  };

  const t0 = Date.now();
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify(body),
  });
  const latencyMs = Date.now() - t0;
  const rawBody = await res.text();
  if (!res.ok) {
    throw new Error(`Gemini HTTP ${res.status}: ${rawBody.slice(0, 600)}`);
  }
  const data = JSON.parse(rawBody);
  const cand = data?.candidates?.[0] || {};
  const parts = cand?.content?.parts || [];
  const textParts = parts.filter((p) => p && typeof p.text === 'string' && !p.thought).map((p) => p.text);
  const rawText = (textParts.length ? textParts.join('') : parts[0]?.text || '').trim();
  const usage = data?.usageMetadata || {};
  const inputTokens = Number(usage.promptTokenCount || 0);
  const candidateTokens = Number(usage.candidatesTokenCount || 0);
  const thinkingTokens = Number(usage.thoughtsTokenCount || 0);
  const billedOutputTokens = candidateTokens + thinkingTokens;

  return {
    rawText,
    finishReason: cand.finishReason || 'UNKNOWN',
    resolvedModelVersion: data.modelVersion || model.apiModelId,
    inputTokens,
    visibleOutputTokens: candidateTokens,
    thinkingTokens,
    billedOutputTokens,
    latencyMs,
    costUsd: computeCostUsd(model, inputTokens, billedOutputTokens),
  };
}

async function callAnthropic(model, systemPrompt, userPrompt, apiKey) {
  const url = 'https://api.anthropic.com/v1/messages';
  const body = {
    model: model.apiModelId,
    max_tokens: 8192,
    system: systemPrompt,
    thinking: { type: 'adaptive' },
    output_config: {
      effort: 'low',
      format: {
        type: 'json_schema',
        schema: STRICT_JSON_SCHEMA,
      },
    },
    messages: [{ role: 'user', content: userPrompt }],
  };

  const t0 = Date.now();
  const res = await fetch(url, {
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
  const textBlocks = blocks.filter((b) => b.type === 'text').map((b) => b.text);
  const rawText = textBlocks.join('').trim();
  const usage = data.usage || {};
  const inputTokens = Number(usage.input_tokens || 0);
  const billedOutputTokens = Number(usage.output_tokens || 0);

  return {
    rawText,
    finishReason: data.stop_reason || 'unknown',
    resolvedModelVersion: data.model || model.apiModelId,
    inputTokens,
    visibleOutputTokens: null, // Anthropic reports combined output_tokens (visible + thinking)
    thinkingTokens: null,
    billedOutputTokens,
    latencyMs,
    costUsd: computeCostUsd(model, inputTokens, billedOutputTokens),
  };
}

async function callOpenAI(model, systemPrompt, userPrompt, apiKey) {
  const url = 'https://api.openai.com/v1/chat/completions';
  const body = {
    model: model.apiModelId,
    reasoning_effort: 'low',
    max_completion_tokens: 8192,
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: 'editorial_draft',
        strict: true,
        schema: STRICT_JSON_SCHEMA,
      },
    },
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  };

  const t0 = Date.now();
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });
  const latencyMs = Date.now() - t0;
  const rawBody = await res.text();
  if (!res.ok) {
    throw new Error(`OpenAI HTTP ${res.status}: ${rawBody.slice(0, 600)}`);
  }
  const data = JSON.parse(rawBody);
  const choice = data?.choices?.[0] || {};
  const rawText = String(choice?.message?.content || '').trim();
  const usage = data.usage || {};
  const inputTokens = Number(usage.prompt_tokens || 0);
  const billedOutputTokens = Number(usage.completion_tokens || 0);
  const thinkingTokens = Number(usage.completion_tokens_details?.reasoning_tokens || 0);
  const visibleOutputTokens = Math.max(0, billedOutputTokens - thinkingTokens);

  return {
    rawText,
    finishReason: choice.finish_reason || 'unknown',
    resolvedModelVersion: data.model || model.apiModelId,
    inputTokens,
    visibleOutputTokens,
    thinkingTokens,
    billedOutputTokens,
    latencyMs,
    costUsd: computeCostUsd(model, inputTokens, billedOutputTokens),
  };
}

function checkFormatDiagnostics(series, text) {
  const trimmed = String(text || '').trim();
  const lines = trimmed.split(/\r?\n/);
  const firstLine = (lines[0] || '').trim();
  const diagnostics = {
    weightedChars: measureXText(trimmed).weightedLength,
    rawChars: trimmed.length,
    hasExactOpener: false,
    hasUnexpectedSection: false,
    notes: [],
  };
  if (series === 'general') {
    diagnostics.hasExactOpener = firstLine === 'In case you missed AI over the last 48 hours:';
    if (!diagnostics.hasExactOpener) {
      diagnostics.notes.push(`Opener mismatch: "${firstLine.slice(0, 80)}"`);
    }
  } else {
    diagnostics.hasExactOpener = firstLine === 'AI BATTLE LABS ⚔️ | Weekly recap';
    if (!diagnostics.hasExactOpener) {
      diagnostics.notes.push(`Header mismatch: "${firstLine.slice(0, 80)}"`);
    }
    if (/^\s*(Meta|Grok|Ecosystem)\s*:/im.test(trimmed)) {
      const m = trimmed.match(/^\s*(Meta|Grok|Ecosystem)\s*:/gim);
      diagnostics.hasUnexpectedSection = true;
      diagnostics.notes.push(`Extra section header(s): ${m.join(', ')}`);
    }
  }
  return diagnostics;
}

function parseArgs(argv) {
  const opts = { dryRun: false, datasets: null, models: null, force: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--force') opts.force = true;
    else if (a === '--datasets' && argv[i + 1]) opts.datasets = new Set(argv[++i].split(',').map((s) => s.trim()));
    else if (a === '--models' && argv[i + 1]) opts.models = new Set(argv[++i].split(',').map((s) => s.trim()));
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const env = { ...loadEnvFile(resolve('.env')), ...process.env };
  const frozen = JSON.parse(readFileSync(DATASETS_PATH, 'utf8'));
  const generalPrompt = stripFrontmatter(readFileSync(GENERAL_PROMPT_PATH, 'utf8'));
  const battlePrompt = stripFrontmatter(readFileSync(BATTLE_PROMPT_PATH, 'utf8'));

  const targetDatasets = frozen.datasets.filter((d) => !opts.datasets || opts.datasets.has(d.id));
  const targetModels = MODELS.filter((m) => !opts.models || opts.models.has(m.key));

  // Estimate cost before running
  let estTotalUsd = 0;
  console.log('=== Milestone 4.1 Evaluation Plan & Pre-Run Cost Estimate ===');
  console.log(`Datasets: ${targetDatasets.map((d) => `${d.id}(${d.events.length} ev)`).join(', ')}`);
  console.log(`Models: ${targetModels.map((m) => m.key).join(', ')}`);
  console.log(`Planned drafts: ${targetDatasets.length * targetModels.length} | Budget cap: $${BUDGET_LIMIT_USD.toFixed(2)}`);

  for (const m of targetModels) {
    let modelEst = 0;
    for (const d of targetDatasets) {
      const promptStr = d.series === 'general' ? generalPrompt : battlePrompt;
      const userStr = buildUserPrompt(d);
      const estIn = Math.ceil((promptStr.length + userStr.length) / 3.6);
      const estOut = 2800; // conservative visible + low-effort thinking tokens
      modelEst += computeCostUsd(m, estIn, estOut);
    }
    estTotalUsd += modelEst;
    console.log(`  - ${m.key.padEnd(20)} est ~$${modelEst.toFixed(4)} (${targetDatasets.length} drafts)`);
  }
  console.log(`Total estimated cost (conservative): ~$${estTotalUsd.toFixed(4)} (budget cap: $${BUDGET_LIMIT_USD.toFixed(2)})`);

  if (opts.dryRun) {
    console.log('Dry run complete. Zero API calls made.');
    return;
  }

  // Verify required keys exist
  const needProviders = new Set(targetModels.map((m) => m.provider));
  if (needProviders.has('gemini') && !env.GEMINI_API_KEY) throw new Error('Missing GEMINI_API_KEY');
  if (needProviders.has('anthropic') && !env.ANTHROPIC_API_KEY) throw new Error('Missing ANTHROPIC_API_KEY');
  if (needProviders.has('openai') && !env.OPENAI_API_KEY) throw new Error('Missing OPENAI_API_KEY');

  // Load or initialize results state
  let state;
  if (existsSync(RESULTS_PATH) && !opts.force) {
    state = JSON.parse(readFileSync(RESULTS_PATH, 'utf8'));
  } else {
    const anon = createShuffledAnonymousMapping(MODELS);
    state = {
      milestone: 'M4.1',
      started_at: new Date().toISOString(),
      budget_limit_usd: BUDGET_LIMIT_USD,
      total_spent_usd: 0,
      prompt_hashes: {
        general: sha256(generalPrompt),
        battle_labs: sha256(battlePrompt),
      },
      anonymous_mapping: anon,
      models: MODELS,
      runs: {}, // keyed by `${datasetId}::${modelKey}`
    };
  }

  mkdirSync(EVAL_DIR, { recursive: true });
  const saveState = () => writeFileSync(RESULTS_PATH, JSON.stringify(state, null, 2), 'utf8');

  for (const ds of targetDatasets) {
    const sysPrompt = ds.series === 'general' ? generalPrompt : battlePrompt;
    for (const model of targetModels) {
      const runKey = `${ds.id}::${model.key}`;
      if (state.runs[runKey] && state.runs[runKey].status === 'completed' && !opts.force) {
        console.log(`[SKIP] ${runKey} already completed (cost=$${state.runs[runKey].total_cost_usd.toFixed(4)}, qa=${state.runs[runKey].qa_passed})`);
        continue;
      }

      // Hard budget check before calling provider
      if (state.total_spent_usd + 0.15 > BUDGET_LIMIT_USD) {
        console.error(`[BUDGET STOP] Cumulative spend $${state.total_spent_usd.toFixed(4)} approaching $${BUDGET_LIMIT_USD.toFixed(2)} cap. Stopping.`);
        saveState();
        process.exit(2);
      }

      const attempts = [];
      let retryFeedback = null;
      let finalParsed = null;
      let finalQa = null;
      let finalDiagnostics = null;
      let firstPassQa = false;
      let structuredOutputValid = false;

      for (let attemptNum = 1; attemptNum <= 1 + MAX_RETRIES; attemptNum++) {
        if (state.total_spent_usd + 0.15 > BUDGET_LIMIT_USD) {
          console.error(`[BUDGET STOP] Stopping before retry on ${runKey}.`);
          break;
        }
        const userPrompt = buildUserPrompt(ds, retryFeedback);
        console.log(`[RUN] ${runKey} (attempt ${attemptNum})...`);
        let resp;
        try {
          if (model.provider === 'gemini') {
            resp = await callGemini(model, sysPrompt, userPrompt, env.GEMINI_API_KEY);
          } else if (model.provider === 'anthropic') {
            resp = await callAnthropic(model, sysPrompt, userPrompt, env.ANTHROPIC_API_KEY);
          } else if (model.provider === 'openai') {
            resp = await callOpenAI(model, sysPrompt, userPrompt, env.OPENAI_API_KEY);
          }
        } catch (err) {
          const cleanErr = redactSecrets(err.message || String(err), env);
          console.error(`  [API ERROR] ${runKey} attempt ${attemptNum}: ${cleanErr}`);
          attempts.push({ attempt: attemptNum, api_error: cleanErr, costUsd: 0 });
          break;
        }

        state.total_spent_usd = Number((state.total_spent_usd + resp.costUsd).toFixed(6));

        const cleaned = resp.rawText.replace(/^`{3}(?:json)?\s*/i, '').replace(/\s*`{3}$/i, '').trim();
        let parsed = null;
        let jsonError = null;
        try {
          parsed = JSON.parse(cleaned);
          structuredOutputValid = true;
        } catch (e) {
          jsonError = e.message;
        }

        let qa;
        if (parsed) {
          qa = validateEditorialDraft(parsed, {
            allowedEvents: ds.events,
            allowFixtures: false,
            allowLinksInBody: false,
            maxWeightedChars: 2500,
          });
        } else {
          qa = { passed: false, errors: [`Malformed JSON: ${jsonError}`], warnings: [] };
        }

        const diag = parsed?.text ? checkFormatDiagnostics(ds.series, parsed.text) : null;
        if (attemptNum === 1) firstPassQa = qa.passed;

        attempts.push({
          attempt: attemptNum,
          resolvedModelVersion: resp.resolvedModelVersion,
          finishReason: resp.finishReason,
          latencyMs: resp.latencyMs,
          inputTokens: resp.inputTokens,
          visibleOutputTokens: resp.visibleOutputTokens,
          thinkingTokens: resp.thinkingTokens,
          billedOutputTokens: resp.billedOutputTokens,
          costUsd: resp.costUsd,
          jsonValid: Boolean(parsed),
          jsonError,
          qa,
          diagnostics: diag,
        });

        finalParsed = parsed;
        finalQa = qa;
        finalDiagnostics = diag;

        console.log(
          `  -> ${qa.passed ? 'QA PASS' : 'QA FAIL'} | ${resp.latencyMs}ms | in=${resp.inputTokens} out=${resp.billedOutputTokens} (think=${resp.thinkingTokens ?? 'n/a'}) | $${resp.costUsd.toFixed(4)} | chars=${diag?.weightedChars ?? 0} | cum=$${state.total_spent_usd.toFixed(4)}`,
        );
        if (!qa.passed) {
          console.log(`     QA errors: ${qa.errors.join(' ; ')}`);
          retryFeedback = qa.errors.join('\n- ');
        } else {
          break;
        }
      }

      const totalCost = Number(attempts.reduce((s, a) => s + (a.costUsd || 0), 0).toFixed(6));
      const totalLatency = attempts.reduce((s, a) => s + (a.latencyMs || 0), 0);
      const totalInput = attempts.reduce((s, a) => s + (a.inputTokens || 0), 0);
      const totalOutput = attempts.reduce((s, a) => s + (a.billedOutputTokens || 0), 0);

      state.runs[runKey] = {
        dataset_id: ds.id,
        series: ds.series,
        model_key: model.key,
        anonymous_id: state.anonymous_mapping.keyToAnon[model.key],
        status: attempts.some((a) => !a.api_error) ? 'completed' : 'api_error',
        attempts_count: attempts.length,
        retries: Math.max(0, attempts.length - 1),
        first_pass_qa: firstPassQa,
        qa_passed: Boolean(finalQa?.passed),
        structured_output_valid: structuredOutputValid,
        qa_errors: finalQa?.errors || [],
        qa_warnings: finalQa?.warnings || [],
        diagnostics: finalDiagnostics,
        total_input_tokens: totalInput,
        total_billed_output_tokens: totalOutput,
        total_latency_ms: totalLatency,
        total_cost_usd: totalCost,
        draft: finalParsed,
        attempts,
      };
      saveState();
    }
  }

  state.completed_at = new Date().toISOString();
  saveState();
  console.log(`\n=== Done! Cumulative M4.1 Spend: $${state.total_spent_usd.toFixed(4)} / $${BUDGET_LIMIT_USD.toFixed(2)} ===`);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
