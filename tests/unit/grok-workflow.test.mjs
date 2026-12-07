import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const workflow = JSON.parse(readFileSync(new URL('../../workflows/01b-grok-social-intelligence.json', import.meta.url), 'utf8'));
const config = JSON.parse(readFileSync(new URL('../../config/grok-research.json', import.meta.url), 'utf8'));
const runNode = (name, data) => new Function('$', workflow.nodes.find(node => node.name === name).parameters.jsCode)(
  key => ({ first: () => {
    if (!Object.hasOwn(data, key)) throw new Error('Node has not executed: ' + key);
    return { json: data[key] };
  } }),
)[0].json;

function audit(passA) {
  return runNode('Audit X Leads & Plan Web Discovery', {
    'Check Config & Reserve Budget': {},
    'Build Pass A & B Requests': { window: {}, run_curated: true },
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

test('Rumors exploratory pass asks for attributable single-source leads from a week', () => {
  const result = runNode('Build Pass A & B Requests', {
    'Check Config & Reserve Budget': {
      research_focus: 'rumors', run_curated: false,
      window_start: '2026-12-03T15:00:00Z', window_end: '2026-12-10T15:00:00Z',
    },
  });
  assert.equal(result.window.windowHours, 168);
  assert.equal(result.pass_a_payload, null);
  assert.deepEqual(result.pass_b_payload.tools.map(tool => tool.type), ['x_search']);
  assert.match(result.pass_b_payload.input[0].content, /single-source report/);
  assert.match(result.pass_b_payload.input[0].content, /Do not require official or independent confirmation/);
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

test('an uncalled second pass preserves the curated result without creating unknown billing', () => {
  const request = { window: {}, run_curated: true };
  const auditResult = runNode('Audit X Leads & Plan Web Discovery', {
    'Check Config & Reserve Budget': { run_web_discovery: true },
    'Build Pass A & B Requests': request,
    'Call Pass A - Curated Watchlist': { output_text: '{"stories":[]}' },
    'Record Grok a Usage': { billing_reported: true },
  });
  assert.equal(auditResult.pass_a_state, 'empty');
  assert.equal(auditResult.pass_b_state, 'not_called');

  const result = runNode('Normalize & Reconcile Results', {
    'Check Config & Reserve Budget': { run_id: 1 },
    'Build Pass A & B Requests': request,
    'Audit X Leads & Plan Web Discovery': auditResult,
    'Audit Fetched Pages & Build Verifier': {},
  });
  const coverage = JSON.parse(result.coverage_summary_json);
  assert.equal(coverage.billing_unknown, false);
  assert.equal(coverage.discovery_complete, false);
});

const windowContext = {
  window_start: '2026-12-01T16:00:00Z',
  window_end: '2026-12-03T16:00:00Z',
};

test('the exploratory default uses the broader industry brief and bypasses curated search', () => {
  const ctx = { ...windowContext, run_web_discovery: true, config: {
    grok_pass_b_focus_areas: config.pass_b_focus_areas,
  } };
  const request = runNode('Build Pass A & B Requests', { 'Check Config & Reserve Budget': ctx });
  assert.equal(config.curated_search_enabled, false);
  assert.equal(request.run_curated, false);
  assert.equal(request.pass_a_payload, null);
  assert.equal(request.pass_b_payload.tools[0].allowed_x_handles, undefined);
  assert.equal(workflow.connections['Run Curated Pass?'].main[1][0].node, 'Checkpoint Grok b');
  const [system, user] = request.pass_b_payload.input.map(message => message.content);
  for (const focus of config.pass_b_focus_areas) assert.ok(system.includes(focus), focus);
  assert.match(system, /widely discussed major industry news/);
  assert.doesNotMatch(system + user, /smaller developers|especially original benchmarks/);
  assert.match(user, /spanning the focus areas above/);
  const migration = readFileSync(new URL('../../database/migrations/012_launch_editorial_focus.sql', import.meta.url), 'utf8');
  assert.deepEqual(JSON.parse(migration.match(/'(\[[\s\S]*?\])'::jsonb/)[1]), config.pass_b_focus_areas);

  const auditResult = runNode('Audit X Leads & Plan Web Discovery', {
    'Check Config & Reserve Budget': ctx,
    'Build Pass A & B Requests': request,
    'Call Pass B - Community Pulse': { output_text: '{"stories":[]}' },
    'Record Grok b Usage': { billing_reported: true },
  });
  assert.equal(auditResult.pass_a_state, 'not_called');
  assert.deepEqual(auditResult.warnings, []);

  const result = runNode('Normalize & Reconcile Results', {
    'Check Config & Reserve Budget': ctx,
    'Build Pass A & B Requests': request,
    'Audit X Leads & Plan Web Discovery': auditResult,
    'Audit Fetched Pages & Build Verifier': {},
  });
  const coverage = JSON.parse(result.coverage_summary_json);
  assert.equal(coverage.billing_unknown, false);
  assert.equal(coverage.discovery_complete, true);
});

test('exploratory leads still qualify for optional web discovery when billing is reported', () => {
  const ctx = { ...windowContext, run_web_discovery: true };
  const request = runNode('Build Pass A & B Requests', { 'Check Config & Reserve Budget': ctx });
  const statusId = (BigInt(Date.parse('2026-12-02T12:00:00Z') - 1288834974657) << 22n).toString();
  const ref = 'https://x.com/Example/status/' + statusId;
  const story = {
    headline: 'A new model release',
    signal_type: 'model_release_or_improvement',
    product: 'Example',
    origin_claim_handle: 'Example',
    uncertainty_notes: '',
    are_x_refs_independent: false,
    companies: ['Ecosystem'],
    entity_keywords: [],
    primary_urls: [],
    x_refs: [ref],
  };
  for (const billingReported of [true, false]) {
    const auditResult = runNode('Audit X Leads & Plan Web Discovery', {
      'Check Config & Reserve Budget': ctx,
      'Build Pass A & B Requests': request,
      'Call Pass B - Community Pulse': {
        citations: [ref],
        output_text: JSON.stringify({ stories: [story] }),
      },
      'Record Grok b Usage': { billing_reported: billingReported },
    });
    assert.equal(auditResult.merged_leads.length, 1);
    assert.equal(auditResult.needs_web_discovery, billingReported);
  }
});

test('curated opt-in applies the same v2 handles in the repo, migration, and workflow fallback', () => {
  const handles = config.watchlist.filter(account => account.enabled).map(account => account.handle);
  assert.equal(new Set(handles.map(handle => handle.toLowerCase())).size, 20);
  const migration = readFileSync(new URL('../../database/migrations/010_grok_watchlist_v2.sql', import.meta.url), 'utf8');
  assert.deepEqual(JSON.parse(migration.match(/'grok_watchlist', '(\[.*\])'::jsonb/)[1]), handles);

  const request = runNode('Build Pass A & B Requests', {
    'Check Config & Reserve Budget': { ...windowContext, run_curated: true },
  });
  assert.equal(workflow.connections['Run Curated Pass?'].main[0][0].node, 'Checkpoint Grok a');
  assert.deepEqual(request.pass_a_payload.tools[0], {
    type: 'x_search',
    from_date: '2026-12-01',
    to_date: '2026-12-03',
    allowed_x_handles: handles,
    enable_image_understanding: false,
    enable_video_understanding: false,
  });
  assert.equal(request.pass_a_payload.store, false);
});
