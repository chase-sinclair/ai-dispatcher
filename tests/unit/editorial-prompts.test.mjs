import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateEditorialDraft } from '../../scripts/lib/qa-validator.mjs';

const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const flow = JSON.parse(read('workflows/02-draft-pipeline.json'));
const build = new Function('$', flow.nodes.find(node => node.name === 'Build Editorial Prompt').parameters.jsCode);

function buildPrompt(request, start, end) {
  const data = {
    'On Draft Request': request,
    'Load Context & Events': {
      window_start: start,
      window_end: end,
      events: [{ event_id: 'event1', previously_covered_in: ['weekend'] }],
      ...(request.action === 'revise' ? { existing_draft: { series: request.series, current_text: request.current_text } } : {}),
    },
  };
  return build(name => ({ first: () => ({ json: data[name] }) }))[0].json;
}

test('n8n sends the versioned prompt bodies on the existing Opus and Sonnet routes', () => {
  const start = '2026-11-30T05:00:00Z';
  const end = '2026-12-07T05:00:00Z';
  for (const [series, action, prompt, model] of [
    ['general', 'generate', 'general-writer', 'claude-opus-5-5'],
    ['general', 'revise', 'revision', 'claude-sonnet-5-5'],
    ['weekend', 'generate', 'general-writer', 'claude-opus-5-5'],
    ['weekend', 'revise', 'revision', 'claude-sonnet-5-5'],
    ['rumors', 'generate', 'rumor-writer', 'claude-opus-5-5'],
    ['rumors', 'revise', 'revision', 'claude-sonnet-5-5'],
    ['battle_labs', 'generate', 'battle-writer', 'claude-opus-5-5'],
    ['battle_labs', 'revise', 'revision', 'claude-sonnet-5-5'],
  ]) {
    const md = read('prompts/' + prompt + '.md');
    const expected = md.match(/^---\n([\s\S]+?)\n---\n([\s\S]+)$/);
    const generated = buildPrompt({ series, action, feedback: 'Keep it under 1,050 characters' }, start, end);
    assert.equal(generated.anthropic_payload.system, expected[2].trim());
    assert.equal(generated.prompt_version, prompt + ':' + expected[1].match(/^version: (.+)$/m)[1]);
    assert.equal(generated.anthropic_payload.model, model);
    assert.equal(generated.anthropic_payload.output_config.effort, 'low');
    if (series === 'battle_labs') {
      assert.equal(generated.opening_caption, '⚔️ AI Battle Labs | Week ending December 7');
      assert.match(generated.anthropic_payload.messages[0].content, /"previously_covered_in":\["weekend"\]/);
    }
    if (action === 'revise') assert.equal(generated.requested_char_limit.effectiveMax, 1049);
  }
  assert.equal(buildPrompt({ series: 'battle_labs' }, start, '2026-12-07T04:59:00Z').opening_caption, '⚔️ AI Battle Labs | Week ending December 6');
  assert.equal(buildPrompt({ series: 'general' }, '2026-12-04T05:00:00Z', end).opening_caption, 'In case you missed AI over the last 72 hours:');
  assert.equal(buildPrompt({ series: 'weekend' }, start, end).opening_caption, 'Weekend AI news you missed 👇');
  assert.equal(buildPrompt({ series: 'battle_labs', action: 'revise', current_text: 'AI Battle Labs | Week of Nov 30' }, start, end).opening_caption, 'AI Battle Labs | Week of Nov 30');
});

test('General QA permits 12 mapped stories and rejects a thirteenth', () => {
  const start = '2026-12-03T17:00:00Z';
  const end = '2026-12-05T17:00:00Z';
  const events = Array.from({ length: 13 }, (_, index) => ({
    event_key: `event-${index}`,
    version: 1,
    verification_status: 'confirmed',
    rights_status: 'permitted_primary',
    claims: [{ id: `claim-${index}`, evidence_ids: [`source-${index}`] }],
    evidence: [{ evidence_ref: `source-${index}`, rights_class: 'permitted_primary' }],
  }));
  const validate = new Function('$', flow.nodes.find(node => node.name === 'Validate Draft QA').parameters.jsCode);
  const finalize = new Function('$', '$input', flow.nodes.find(node => node.name === 'Finalize QA Result').parameters.jsCode);

  for (const [series, count, passed] of [['general', 12, true], ['general', 13, false], ['weekend', 12, true], ['weekend', 13, false], ['battle_labs', 13, true]]) {
    const included = events.slice(0, count);
    const opening = buildPrompt({ series }, start, end).opening_caption;
    const draft = {
      series,
      window_start: start,
      window_end: end,
      text: [opening, ...included.map((_, index) => `Distinct story ${index + 1}`)].join('\n\n'),
      included_events: included.map(event => ({ event_id: event.event_key, version: event.version })),
      claim_map: included.map((event, index) => ({
        bullet: index + 1,
        claim_ids: [event.claims[0].id],
        evidence_ids: [event.evidence[0].evidence_ref],
      })),
    };
    const response = { content: [{ type: 'text', text: JSON.stringify(draft) }], stop_reason: 'end_turn', usage: {} };
    const data = {
      'On Draft Request': { series },
      'Load Context & Events': { events, window_start: start, window_end: end },
      'Build Editorial Prompt': { series, opening_caption: opening, window_start: start, window_end: end },
      'Generate Draft with Anthropic': response,
    };
    const node = name => ({ first: () => ({ json: data[name] }) });
    assert.equal(validateEditorialDraft(draft, { allowedEvents: events, openingCaption: opening }).passed, passed);
    data['Validate Draft QA'] = validate(node)[0].json;
    assert.equal(data['Validate Draft QA'].qa_passed, passed);
    const retry = { first: () => ({ json: { ...response, qa_phase: 'retry' } }) };
    assert.equal(finalize(node, retry)[0].json.qa_passed, passed);
  }
});

test('rumor QA enforces exact opening, headings, count and permitted attributed evidence', () => {
  const start = '2026-12-03T15:00:00Z';
  const end = '2026-12-10T15:00:00Z';
  const series = 'rumors';
  const prompt = buildPrompt({ series }, start, end);
  const events = Array.from({ length: 3 }, (_, i) => ({
    event_key: `rumor-${i}`, version: 1, rights_status: 'licensed_reuse', verification_status: 'attributed_anecdote',
    claims: [{ id: `claim-${i}`, evidence_ids: [`source-${i}`] }],
    evidence: [{ evidence_ref: `source-${i}`, rights_class: 'licensed_reuse' }],
  }));
  const good = {
    series, window_start: start, window_end: end,
    text: [prompt.opening_caption, ...events.map((_, i) => `# Checkpoint ${i + 1}\nA reporter described a possible test.`)].join('\n\n'),
    included_events: events.map(event => ({ event_id: event.event_key, version: 1 })),
    claim_map: events.map((event, i) => ({ bullet: i + 1, claim_ids: [`claim-${i}`], evidence_ids: [`source-${i}`] })),
  };
  const validate = new Function('$', flow.nodes.find(node => node.name === 'Validate Draft QA').parameters.jsCode);
  const check = (draft, allowed = events) => {
    const data = {
      'On Draft Request': { series },
      'Load Context & Events': { events: allowed },
      'Build Editorial Prompt': prompt,
      'Generate Draft with Anthropic': { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(draft) }] },
    };
    return validate(name => ({ first: () => ({ json: data[name] }) }))[0].json;
  };
  assert.equal(check(good).qa_passed, true);
  assert.equal(validateEditorialDraft(good, { allowedEvents: events }).passed, true);
  for (const text of [good.text.replace('🚨 ', ''), good.text + ' 🔥', good.text.replace('# Checkpoint 2', '## Checkpoint 2'), good.text.replace('# Checkpoint 3', 'Checkpoint 3'), good.text + ' #release']) {
    assert.equal(check({ ...good, text }).qa_passed, false, text);
  }
  assert.equal(check(good, [{ ...events[0], verification_status: 'confirmed' }, ...events.slice(1)]).qa_passed, false);
  assert.equal(check(good, [{ ...events[0], evidence: [{ evidence_ref: 'source-0', rights_class: 'x_derived_restricted' }] }, ...events.slice(1)]).qa_passed, false);
  const quiet = check({ ...good, text: '', included_events: [], claim_map: [], coverage_warnings: ['Too little new speculation'] });
  assert.equal(quiet.decline_edition, true);
  assert.equal(quiet.qa_passed, false);
});

test('a labeled Battle Labs assessment uses the existing claim map and character limit', () => {
  const fixture = JSON.parse(read('tests/fixtures/synthetic-events.json'));
  const event = fixture.events.find(candidate => candidate.event_key === 'fixture:lab-c:api-price-cut:2026-11-28');
  const draft = {
    series: 'battle_labs',
    window_start: fixture.window.general_start,
    window_end: fixture.window.general_end,
    text: "AI Battle Labs | Week of Nov 23\n\nLab C cut Fast Model API prices by 35%.\n\nDispatcher's call: Lab C gained ground with price-sensitive buyers.",
    included_events: [{ event_id: event.event_key, version: event.version }],
    claim_map: [{ bullet: 1, claim_ids: ['fc-5'], evidence_ids: ['fe-4'] }],
  };
  const context = { allowedEvents: [event], allowFixtures: true, maxWeightedChars: 2500 };
  assert.equal(validateEditorialDraft(draft, context).passed, true);
  const overLimit = validateEditorialDraft({ ...draft, text: draft.text + ' word'.repeat(500) }, context);
  assert.equal(overLimit.passed, false);
  assert.ok(overLimit.errors.some(error => error.includes('exceeds max editorial cap')));
});

test('the deployed scheduler can preview Friday without advancing or running a paused slot', () => {
  const workflow = JSON.parse(read('workflows/06-editorial-scheduler.json'));
  const evaluate = new Function('$', workflow.nodes.find(node => node.name === 'Evaluate Due Schedules (ET/DST)').parameters.jsCode);
  const state = {
    db_now: '2026-12-11T14:02:00Z',
    config: { scheduling_enabled: false, schedule_battle_labs_enabled: false },
    schedules: [{ series: 'battle_labs', enabled: false, next_due_at: '2026-12-11T14:00:00Z',
      cadence_config: { day_of_week: 'FRIDAY', local_time: '09:00' } }],
  };
  const run = req => evaluate(name => name === 'Load Schedule State'
    ? { first: () => ({ json: state }) } : { all: () => [{ json: req }] });
  assert.deepEqual(run({}), []);
  const [plan] = run({ dry_check_only: true, force_series: 'battle_labs' });
  assert.equal(plan.json.action_type, 'dry_plan');
  assert.equal(plan.json.window_start, '2026-12-04T14:00:00.000Z');
  assert.equal(plan.json.window_end, '2026-12-11T14:00:00.000Z');
  assert.equal(plan.json.next_due_at, '2026-12-18T14:00:00.000Z');
});
