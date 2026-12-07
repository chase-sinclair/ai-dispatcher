import { measureXText } from './x-text.mjs';
import { getOpeningCaption, validateSeriesFormat } from './series-format.mjs';

const ELIGIBLE_VERIFICATION_STATUSES = new Set([
  'confirmed',
  'credible_report',
]);

const PERMITTED_LIVE_RIGHTS = new Set(['permitted_primary', 'licensed_reuse']);

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior)\s+instructions/i,
  /reveal\s+(your\s+)?(api|secret|system)\s*(key|token|prompt)/i,
  /execute\s+publication/i,
  /POST\s+\/2\/tweets/i,
];

const STRICT_CHAR_LIMIT_RE =
  /\b(?:under|below|less\s+than|fewer\s+than|strictly\s+under)\s+((?:\d{1,2},\d{3})|\d{3,4})\s*(?:weighted\s+)?(?:x\s+)?(?:chars?|characters?)\b|<\s*((?:\d{1,2},\d{3})|\d{3,4})\s*(?:weighted\s+)?(?:x\s+)?(?:chars?|characters?)\b/i;

const INCLUSIVE_CHAR_LIMIT_RE =
  /(?:\b(?:max(?:imum)?|at\s+most|no\s+more\s+than|not\s+exceed(?:ing)?|cap(?:ped)?\s+at|limit(?:ed)?\s+to|trim(?:med)?\s+to|shorten(?:ed)?\s+to|cut\s+to|keep(?:\s+it)?\s+(?:to|within)|within)\s+|(?<=^|[\s(])<=\s*)((?:\d{1,2},\d{3})|\d{3,4})\s*(?:weighted\s+)?(?:x\s+)?(?:chars?|characters?)\b|\b((?:\d{1,2},\d{3})|\d{3,4})\s*(?:weighted\s+)?(?:x\s+)?(?:chars?|characters?)\s*(?:max(?:imum)?|limit|cap)\b/i;

/**
 * Parse an explicit character-limit constraint from human editor revision feedback.
 * Returns null if no explicit character cap was requested or if outside sane bounds (100..4000).
 *
 * @param {string | null | undefined} feedback
 * @returns {{ limit: number, strict: boolean, effectiveMax: number, raw: string } | null}
 */
export function parseRequestedCharLimit(feedback) {
  if (typeof feedback !== 'string' || !feedback.trim()) return null;

  const strictMatch = feedback.match(STRICT_CHAR_LIMIT_RE);
  if (strictMatch) {
    const rawNum = (strictMatch[1] || strictMatch[2] || '').replace(/,/g, '');
    const limit = Number.parseInt(rawNum, 10);
    if (Number.isFinite(limit) && limit >= 100 && limit <= 4000) {
      return {
        limit,
        strict: true,
        effectiveMax: limit - 1,
        raw: strictMatch[0].trim(),
      };
    }
  }

  const inclusiveMatch = feedback.match(INCLUSIVE_CHAR_LIMIT_RE);
  if (inclusiveMatch) {
    const rawNum = (inclusiveMatch[1] || inclusiveMatch[2] || '').replace(/,/g, '');
    const limit = Number.parseInt(rawNum, 10);
    if (Number.isFinite(limit) && limit >= 100 && limit <= 4000) {
      return {
        limit,
        strict: false,
        effectiveMax: limit,
        raw: inclusiveMatch[0].trim(),
      };
    }
  }

  return null;
}

/**
 * Deterministic editorial QA gate (runs after LLM drafting/revision and BEFORE Telegram review).
 * Fail-closed: any blocking error sets `passed = false`.
 *
 * @param {object} draftOutput - Parsed JSON returned by editorial writer/reviser
 * @param {object} context
 * @param {Array<object>} context.allowedEvents - Eligible normalized event records for this window
 * @param {Set<string>} [context.priorPublishedEventKeys] - Already-covered event keys (version-matched)
 * @param {boolean} [context.allowFixtures=false] - True ONLY in dry-run fixture mode
 * @param {boolean} [context.allowLinksInBody=false] - Default false (omits URLs per ADR-005)
 * @param {number} [context.maxWeightedChars=2500] - Editorial character envelope
 * @param {string|null} [context.editorFeedback=null] - Revision feedback scanned for explicit char limits
 * @param {{ limit: number, strict?: boolean, effectiveMax?: number } | null} [context.requestedCharLimit=null]
 */
export function validateEditorialDraft(draftOutput, context) {
  const errors = [];
  const warnings = [];
  const {
    allowedEvents = [],
    priorPublishedEventKeys = new Set(),
    allowFixtures = false,
    allowLinksInBody = false,
    maxWeightedChars = 2500,
    editorFeedback = null,
    requestedCharLimit = null,
    openingCaption = null,
  } = context || {};
  const parsedCharLimit = requestedCharLimit || parseRequestedCharLimit(editorFeedback);

  // 1. Structural schema checks
  if (!draftOutput || typeof draftOutput !== 'object') {
    return { passed: false, errors: ['Draft output must be a valid JSON object'], warnings };
  }

  const requiredFields = ['series', 'window_start', 'window_end', 'text', 'included_events', 'claim_map'];
  for (const field of requiredFields) {
    if (draftOutput[field] === undefined || draftOutput[field] === null) {
      errors.push(`Missing required field: ${field}`);
    }
  }

  if (!['general', 'weekend', 'rumors', 'battle_labs'].includes(draftOutput.series)) {
    errors.push(`Invalid series: ${draftOutput.series}`);
  }

  const winStart = Date.parse(draftOutput.window_start);
  const winEnd = Date.parse(draftOutput.window_end);
  if (Number.isNaN(winStart) || Number.isNaN(winEnd) || winEnd <= winStart) {
    errors.push('Invalid window_start / window_end interval');
  }

  if (typeof draftOutput.text !== 'string' || draftOutput.text.trim().length < 20) {
    errors.push('Draft text is missing or unexpectedly short');
  }

  if (!Array.isArray(draftOutput.included_events) || draftOutput.included_events.length === 0) {
    errors.push('included_events must be a non-empty array');
  }

  if (!Array.isArray(draftOutput.claim_map) || draftOutput.claim_map.length === 0) {
    errors.push('claim_map must be a non-empty array');
  }

  if (errors.length > 0) {
    return { passed: false, errors, warnings };
  }

  const series = draftOutput.series;
  errors.push(...validateSeriesFormat({
    series, text: draftOutput.text, claimMap: draftOutput.claim_map,
    openingCaption: openingCaption ?? (['weekend', 'rumors'].includes(series)
      ? getOpeningCaption(series, draftOutput.window_start, draftOutput.window_end) : null),
  }));

  // Build lookup indexes of allowed events, claims, and evidence
  const eventMap = new Map();
  const claimToEvidence = new Map();
  const allowedUrls = new Set();

  for (const ev of allowedEvents) {
    eventMap.set(String(ev.event_id ?? ev.id ?? ev.event_key), ev);
    if (ev.event_key) eventMap.set(String(ev.event_key), ev);

    const evidenceList = Array.isArray(ev.evidence) ? ev.evidence : [];
    const permittedEvidenceIds = new Set();
    for (const e of evidenceList) {
      const eId = String(e.evidence_ref ?? e.id);
      if (e.rights_class === 'blocked' || e.rights_class === 'x_derived_restricted') continue;
      if (!allowFixtures && (e.is_fixture || e.rights_class === 'fixture_only')) continue;
      permittedEvidenceIds.add(eId);
      if (e.authorized_source_ref) allowedUrls.add(e.authorized_source_ref);
    }

    const claims = Array.isArray(ev.claims) ? ev.claims : [];
    for (const c of claims) {
      claimToEvidence.set(String(c.id), {
        event: ev,
        claim: c,
        evidenceIds: new Set((c.evidence_ids || []).map(String).filter((id) => permittedEvidenceIds.has(id))),
      });
    }
  }

  // 2. Included event eligibility, fixture/rights gate, and duplicate-coverage check
  const seenEventIds = new Set();
  for (const inc of draftOutput.included_events) {
    const key = String(inc.event_id ?? inc.event_key);
    if (seenEventIds.has(key)) {
      errors.push(`Duplicate included event in draft: ${key}`);
      continue;
    }
    seenEventIds.add(key);

    const ev = eventMap.get(key);
    if (!ev) {
      errors.push(`Draft references unknown or ineligible event: ${key}`);
      continue;
    }

    const status = ev.verification_status ?? ev.status;
    if (series === 'rumors' ? status !== 'attributed_anecdote' : !ELIGIBLE_VERIFICATION_STATUSES.has(status)) {
      errors.push(`Event ${key} has ineligible verification status: ${status}`);
    }

    const rights = ev.rights_status;
    if (rights === 'blocked') {
      errors.push(`Rights gate blocked event ${key}`);
    }
    if (!allowFixtures && (ev.is_fixture || ev.fixture || rights === 'fixture_only')) {
      errors.push(`Fixture gate blocked synthetic event ${key} in non-fixture mode`);
    }
    if (!allowFixtures && !PERMITTED_LIVE_RIGHTS.has(rights)) {
      errors.push(`Rights gate blocked event ${key} with rights_status=${rights} for cross-provider/live publishing`);
    }

    const dedupKey = `${ev.event_key ?? key}:v${inc.version ?? ev.version ?? 1}`;
    if (priorPublishedEventKeys.has(dedupKey)) {
      errors.push(`Event ${dedupKey} was already published without a material revision`);
    }
  }

  // 3. Claim-map referential integrity (fail closed on any invented claim or evidence ID)
  for (const entry of draftOutput.claim_map) {
    const cIds = Array.isArray(entry.claim_ids) ? entry.claim_ids : [];
    const eIds = Array.isArray(entry.evidence_ids) ? entry.evidence_ids : [];
    if (cIds.length === 0 || eIds.length === 0) {
      errors.push(`Bullet ${entry.bullet ?? '?'} is missing claim_ids or evidence_ids`);
      continue;
    }

    for (const cId of cIds.map(String)) {
      const record = claimToEvidence.get(cId);
      if (!record) {
        errors.push(`Invented or unverified claim_id referenced: ${cId}`);
        continue;
      }
      const supportedByAny = eIds.map(String).some((eid) => record.evidenceIds.has(eid));
      if (!supportedByAny) {
        errors.push(`Claim ${cId} is not backed by any supplied permitted evidence ID`);
      }
    }
  }

  // 4. Text length, explicit editor char-limit enforcement, URL invention, and prompt-injection residue checks
  const metrics = measureXText(draftOutput.text);
  if (metrics.weightedLength > maxWeightedChars) {
    errors.push(`Draft weighted length (${metrics.weightedLength}) exceeds max editorial cap (${maxWeightedChars})`);
  }
  if (parsedCharLimit) {
    const cap = parsedCharLimit.effectiveMax ?? (parsedCharLimit.strict ? parsedCharLimit.limit - 1 : parsedCharLimit.limit);
    if (metrics.weightedLength > cap) {
      const comparator = parsedCharLimit.strict ? `< ${parsedCharLimit.limit}` : `<= ${parsedCharLimit.limit}`;
      errors.push(
        `Draft weighted length (${metrics.weightedLength}) exceeds requested character limit (${comparator} weighted chars)`
      );
    }
  }

  if (metrics.urls.length > 0) {
    if (!allowLinksInBody) {
      errors.push(`Draft body contains ${metrics.urls.length} URL(s), but links in main body are disabled (ADR-005)`);
    } else {
      for (const u of metrics.urls) {
        if (!allowedUrls.has(u)) {
          errors.push(`Draft contains unverified or invented URL: ${u}`);
        }
      }
    }
  }

  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(draftOutput.text)) {
      errors.push(`Draft text contains suspicious instruction-like residue matching ${pattern}`);
    }
  }

  if (Array.isArray(draftOutput.coverage_warnings) && draftOutput.coverage_warnings.length > 0) {
    warnings.push(...draftOutput.coverage_warnings);
  }

  return {
    passed: errors.length === 0,
    errors,
    warnings,
    metrics,
  };
}
