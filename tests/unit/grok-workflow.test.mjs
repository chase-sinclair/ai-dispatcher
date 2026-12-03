import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const workflow = JSON.parse(readFileSync(new URL('../../workflows/01b-grok-social-intelligence.json', import.meta.url), 'utf8'));
const runNode = (name, data) => new Function('$', workflow.nodes.find(node => node.name === name).parameters.jsCode)(
  key => ({ first: () => ({ json: data[key] }) }),
)[0].json;

function audit(passA) {
  return runNode('Audit X Leads & Plan Web Discovery', {
    'Check Config & Reserve Budget': {},
    'Build Pass A & B Requests': { window: {} },
    'Call Pass A - Curated Watchlist': { usage: { cost_in_usd_ticks: 100000000 }, ...passA },
    'Call Pass B - Community Pulse': { output_text: '{"stories":[]}' },
  });
}

test('Grok pass failures retain usage and successful sibling coverage', () => {
  for (const [response, state] of [
    [{ output_text: '{"unexpected":[]}' }, 'malformed'],
    [{ output_text: '{"stories":[{}]}' }, 'malformed'],
    [{ output_text: 'Prefix {"stories":[]}' }, 'malformed'],
    [{ output_text: '{"stories":[]}' + ' '.repeat(65536) }, 'malformed'],
    [{ status: 'incomplete', output_text: '{"stories":[]}' }, 'incomplete'],
    [{ output: [{ type: 'message', content: [{ type: 'refusal' }] }] }, 'refused'],
    [{ error: { message: 'timeout' } }, 'transport_failure'],
    [{ output_text: ['```json', '{"stories":[]}', '```'].join('\n') }, 'empty'],
  ]) {
    const result = audit(response);
    assert.equal(result.pass_a_state, state);
    assert.equal(result.pass_a_usage.exact_cost_usd, 0.01);
    assert.equal(result.pass_b_ok, true);
    assert.equal(result.pass_b_state, 'empty');
    assert.equal(result.warnings.length, state === 'empty' ? 0 : 1);
  }
});

test('social candidate URLs cannot enter the open-ended fetch branch', () => {
  const result = runNode('Prepare Candidate URL Fetches', {
    'Check Config & Reserve Budget': {},
    'Audit X Leads & Plan Web Discovery': {
      merged_leads: [{ candidate_primary_urls: ['https://example.com/article'] }],
    },
  });
  assert.equal(result.has_urls, false);
  assert.match(result.extra_warnings[0], /retrieval paused/);
});
