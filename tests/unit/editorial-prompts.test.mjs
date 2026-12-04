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
      events: [{ event_id: 'event1', covered_in_general: true }],
      ...(request.action === 'revise' ? { existing_draft: { series: request.series } } : {}),
    },
  };
  return build(name => ({ first: () => ({ json: data[name] }) }))[0].json;
}

test('n8n sends the versioned prompt bodies on the existing Opus and Sonnet routes', () => {
  const start = '2026-11-30T05:00:00Z';
  const end = '2026-12-07T05:00:00Z';
  for (const [series, action, prompt, model] of [
    ['general', 'generate', 'general-writer', 'claude-opus-5-5'],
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
      assert.equal(generated.window_label, 'Week of Nov 30');
      assert.match(generated.anthropic_payload.messages[0].content, /"covered_in_general":true/);
    }
    if (action === 'revise') assert.equal(generated.requested_char_limit.effectiveMax, 1049);
  }
  assert.equal(buildPrompt({ series: 'battle_labs' }, '2026-12-07T04:59:00Z', end).window_label, 'Week of Nov 30');
  assert.equal(buildPrompt({ series: 'general' }, '2026-12-04T05:00:00Z', end).window_label, 'over the last few days');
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
