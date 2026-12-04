import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { isIPv4 } from 'node:net';
import { createRequire } from 'node:module';
import { boundedSourceGet } from '../../src/bounded-source-get.mjs';
import { publicationIndexFeed, sourceArticleAllowed, sourceArticleExcerpt } from '../../src/publication-index.mjs';

const require = createRequire(import.meta.url);
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const workflow = name => JSON.parse(readFileSync(new URL('../../workflows/' + name + '.json', import.meta.url)));
const js = (flow, name) => flow.nodes.find(node => node.name === name).parameters.jsCode;
async function run(flow, name, data) {
  const $ = key => ({
    all: () => key in data ? [{json:data[key]}] : [],
    first: () => {
      if (!(key in data)) throw new Error('Node did not execute');
      return {json:data[key]};
    },
  });
  return (await new AsyncFunction('$', 'require', js(flow, name))($, require))[0].json;
}

test('bounded source retrieval pins DNS, rejects private resolutions and does not follow redirects', async () => {
  const options = {allowed: url => url.hostname === 'example.org', accept: ['text/xml'], maxBytes: 16};
  let sockets = 0;
  let status = 200;
  let contentType = 'text/xml';
  let bytes = '<feed/>';
  const transport = {
    URL, isIPv4, resolve4: async () => ['93.184.215.14'],
    request(url, config, cb) {
      sockets++;
      assert.equal(new URL(url).hostname, 'example.org');
      config.lookup('ignored', {all: true}, (error, resolved) => {
        assert.ifError(error);
        assert.deepEqual(resolved, [{address:'93.184.215.14',family:4}]);
      });
      const req = new EventEmitter();
      const res = new EventEmitter();
      req.destroy = res.destroy = () => req.emit('close');
      req.end = () => {
        res.statusCode = status;
        res.headers = {'content-type':contentType, location:'https://other.example/'};
        cb(res);
        res.emit('data', Buffer.from(bytes));
        res.emit('end');
        req.emit('close');
      };
      return req;
    },
  };
  await assert.rejects(boundedSourceGet('https://example.org/feed', options, {
    ...transport, resolve4: async () => ['93.184.215.14', '10.0.0.14'],
  }), /dns_address_not_allowed/);
  assert.equal(sockets, 0);
  assert.equal((await boundedSourceGet('https://example.org/feed', options, transport)).data, '<feed/>');
  status = 302;
  await assert.rejects(boundedSourceGet('https://example.org/feed', options, transport), /unexpected_response/);
  assert.equal(sockets, 2);
  status = 200;
  contentType = 'text/html';
  await assert.rejects(boundedSourceGet('https://example.org/feed', options, transport), /unexpected_response/);
  contentType = 'text/xml';
  bytes = 'x'.repeat(17);
  await assert.rejects(boundedSourceGet('https://example.org/feed', options, transport), /response_too_large/);
});

test('official verifier rejects unknown dates and missing associations and keeps thin and unassessed distinct', async () => {
  const flow = workflow('01-research-engine');
  const item = {item_id:'si-1',source_id:'feed', canonical_url:'https://example.org/report',
    title:'Synthetic benchmark',published_at:'2026-12-01T12:00:00Z',summary_excerpt:'Evidence prose. '.repeat(10)};
  const thin = {...item,item_id:'si-2',summary_excerpt:''};
  const event = {event_key:'synthetic-benchmark', verification_status:'confirmed', occurred_at:item.published_at,
    source_item_ids:['si-1'],claims:[{text:'The report presents a benchmark.',source_item_ids:['si-1']}]};
  const data = {
    'Aggregate & Dedup Feed Items': {run_id:1, has_new_items:true, selected_items:[item], staged_items:[item,thin],
      source_updates:[{source_id:'feed',ok:true,etag:'new'}], stats:{}},
  };
  async function assess(result, reason='STOP') {
    return run(flow,'Validate & Normalize Events',{...data,'Verify & Rank Events with Gemini':{
      candidates:[{finishReason:reason,content:{parts:[{text:JSON.stringify(result)}]}}],usageMetadata:{promptTokenCount:100},
    }});
  }
  for (const ev of [
    {...event,occurred_at:'2026-12-01T15:00:00Z'}, {...event,verification_status:'unknown'},
    {...event,claims:[{text:'No evidence reference'}]},
  ]) {
    const row = await assess({events:[ev],skipped_items:[]});
    assert.deepEqual(JSON.parse(row.events_json), []);
    assert.deepEqual(JSON.parse(row.source_items_json).map(item=>item.status), ['INVALID_MAPPING','INSUFFICIENT_EVIDENCE']);
    assert.equal(JSON.parse(row.source_updates_json)[0].etag,null);
    assert.ok(row.cost_usd > 0);
  }
  const incomplete = await assess({events:[event],skipped_items:[]}, 'MAX_TOKENS');
  assert.equal(JSON.parse(incomplete.source_items_json)[0].status, 'UNASSESSED');
  const valid = await assess({events:[event],skipped_items:[]});
  assert.equal(JSON.parse(valid.source_items_json)[0].status, 'PROCESSED');
  assert.deepEqual(JSON.parse(valid.evidence_json)[0].supported_claim_ids, ['synthetic-benchmark-c1']);
});

test('publisher indexes normalize dated first-party entries and reject unusable pages', () => {
  const fixtures = [
    ['anthropic-news', 'https://www.anthropic.com/news', '/news/report', 'Announcement',
      '<article><a href="/news/report"><h2>Announcement</h2></a><time>Dec 2, 2026</time><p>Publisher excerpt</p></article>'],
    ['anthropic-research', 'https://www.anthropic.com/research', '/research/report', 'Research',
      '<li><h3><a href="/research/report">Research</a></h3><time>Dec 2, 2026</time><p>Publisher excerpt</p></li>'],
    ['xai-news', 'https://spacexsi.com/news', '/news/report', 'Grok report',
      '<li><time dateTime="2026-12-02">Dec 2, 2026</time><h2>Grok report</h2><a href="/news/report">Read it</a></li>'],
    ['deepseek-news', 'https://www.deepseek.com/en/news/', '/en/news/report/', 'Report',
      '<a href="/en/news/report/"><span>Dec 2, 2026</span><h3>Report</h3><p>Publisher excerpt</p></a>'],
    ['metr-updates', 'https://metr.org/blog/', '/blog/2026-12-02-report/', 'Test & Results',
      '<a href="/blog/2026-12-02-report/"><div class="card-title">Test &amp; Results</div><div class="card-date">Dec 2, 2026</div><div class="card-description">Publisher excerpt</div></a>'],
  ];
  for (const [id, base, path, title, card] of fixtures) {
    const feed = publicationIndexFeed(id, base, card.repeat(2));
    assert.equal(feed.match(/<item>/g).length, 1);
    assert.ok(feed.includes('<link>' + new URL(path, base).href + '</link>'));
    assert.ok(feed.includes('<title>' + title.replace('&', '&amp;') + '</title>'));
    assert.match(feed, /<pubDate>2026-12-02T00:00:00.000Z<\/pubDate>/);
    if (id !== 'xai-news') assert.match(feed, /<description>Publisher excerpt<\/description>/);
    assert.throws(() => publicationIndexFeed(id, base, card.replace(path, '//unregistered.example/path')), /publication_index_empty/);
  }
  const originalText = 'The publisher describes the methodology, measurements, and limitations of its own model evaluation.';
  assert.equal(sourceArticleExcerpt('xai-news', '<h1>Announcement</h1><p>' + originalText + '</p>', text => text), originalText);
  assert.equal(sourceArticleAllowed('mistral-news', new URL('https://mistral.ai/news/test/')), true);
  assert.equal(sourceArticleAllowed('mistral-news', new URL('https://example.org/news/test/')), false);
});

test('official aggregation filters routine noise before constructing the verifier prompt', async () => {
  const flow = workflow('01-research-engine');
  const sources = [
    {source_id:'openai-codex-releases', name:'Codex', source_type:'github_releases'},
    {source_id:'openai-news', name:'OpenAI', source_type:'rss'},
    {source_id:'simon-willison', name:'Simon Willison', source_type:'atom'},
    {source_id:'eff-ai', name:'EFF', source_type:'rss'},
  ];
  const pubDate = '2026-12-02T12:00:00Z';
  const item = (title, link, category = '') => ({title, link, pubDate, category, description:'Publisher evidence. '.repeat(8)});
  const feeds = [
    [item('Codex alpha', 'https://github.com/openai/codex/releases/tag/rust-v0.175.0-alpha.27'),
      item('Codex stable', 'https://github.com/openai/codex/releases/tag/rust-v0.175.0')],
    [item('Customer profile', 'https://openai.com/business/customer-stories/acme/'),
      item('Acme and OpenAI build a new tool', 'https://openai.com/business/customer-stories/acme-tool/'),
      item('New business partnership', 'https://openai.com/index/acme-partnership/')],
    [item('A new SQL playground', 'https://simonwillison.net/2026/Dec/2/sql/'),
      item('Practical model testing', 'https://simonwillison.net/2026/Dec/2/test/', {$:{term:'llm'}})],
    [item('Holiday merch for AI fans', 'https://www.eff.org/deeplinks/merch'),
      item('AI accountability', 'https://www.eff.org/deeplinks/ai-accountability')],
  ];
  const sourceItems = sources.map(json => ({json}));
  const data = {
    'Start Run & Load Sources': {first: () => ({json:{window_start:'2026-12-02',window_end:'2026-12-03'}})},
    'Prepare Source Requests': {all: () => sourceItems, itemMatching: index => sourceItems[index]},
    'Fetch Primary Feed': {all: () => sources.map(() => ({json:{statusCode:200}}))},
  };
  const input = {all: () => feeds.map(item => ({json:{rss:{channel:{item}}}}))};
  const [result] = await new AsyncFunction('$', '$input', 'require', js(flow, 'Aggregate & Dedup Feed Items'))(key => data[key], input, require);
  assert.equal(result.json.stats.items_filtered_before_verification, 4);
  assert.deepEqual(result.json.selected_items.map(item => item.title), [
    'Codex stable', 'Acme and OpenAI build a new tool', 'New business partnership', 'Practical model testing', 'AI accountability',
  ]);
  assert.doesNotMatch(result.json.verifier_prompt, /Codex alpha|Customer profile|Holiday merch|SQL playground/);
});

test('synthetic restricted social markers stay outside editorial workflow output', async () => {
  const flow = workflow('01b-grok-social-intelligence');
  const marker = 'SYNTHETIC_RESTRICTED_TEXT_MARKER';
  const lead = {lead_id:'lead-1',headline:marker,companies:[marker],signal_type:'independent_benchmark',
    candidate_primary_urls:['https://example.org/report'],distinct_handles:['first','second'],
    valid_x_refs:[{url:'https://x.com/first/status/12345678912345'}]};
  const data = {
    'Check Config & Reserve Budget': {run_id:12},
    'Build Pass A & B Requests': {window:{}},
    'Audit X Leads & Plan Web Discovery': {merged_leads:[lead],pass_a_ok:true,pass_b_ok:true},
  };
  data['Prepare Candidate URL Fetches'] = await run(flow,'Prepare Candidate URL Fetches',data);
  data['Audit Fetched Pages & Build Verifier'] = await run(flow,'Audit Fetched Pages & Build Verifier',data);
  const result = await run(flow,'Normalize & Reconcile Results',data);
  assert.match(result.restricted_leads_json, new RegExp(marker));
  assert.ok(!JSON.stringify({...result,restricted_leads_json:null}).includes(marker));
  assert.ok(!flow.nodes.some(node => /gemini|candidate web page/i.test(node.name) && node.type.includes('http')));
  assert.equal(JSON.parse(result.coverage_summary_json).coverage_complete, false);
});

test('X POST success requires matching readback and every failure remains non-retryable', async () => {
  const flow = workflow('04-publisher');
  const id = '1998765432101234567';
  const data = {
    'Claim Queued Job': {job_id:1,payload:{text:'Approved long text.'}},
    'Prepare Live Verification': {}, 'Check Hash & Reserve X Budget': {},
    'Check Identity & Entitlement': {x_user_id:'123456'},
    'Publish Post to X': {statusCode:201,body:{data:{id}}},
  };
  const post = {id,author_id:'123456',text:'Truncated',note_tweet:{text:'Approved long text.'}};
  for (const [readback,outcome] of [
    [post,'PUBLISHED'], [{...post,author_id:'234567'},'PUBLISH_UNKNOWN'],
    [{...post,id:'2888888888888888888'},'PUBLISH_UNKNOWN'],
    [{...post,note_tweet:undefined},'PUBLISH_UNKNOWN'],
    [null,'PUBLISH_UNKNOWN'],
  ]) {
    const result = await run(flow,'Classify X API Response',{
      ...data, 'Read Back X Post': readback ? {statusCode:200,body:{data:readback}} : {statusCode:503},
    });
    assert.equal(result.outcome,outcome);
  }
  assert.equal(flow.nodes.find(node=>node.name==='Publish Post to X').retryOnFail,false);
  assert.equal(flow.connections['Final X Authorization Passed?'].main[0][0].node,'Publish Post to X');
});
