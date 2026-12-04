import { readFileSync, writeFileSync } from 'node:fs';
import { boundedSourceGet } from '../src/bounded-source-get.mjs';
import { publicationIndexFeed, sourceArticleAllowed, sourceArticleExcerpt } from '../src/publication-index.mjs';

const file = new URL('../workflows/01-research-engine.json', import.meta.url);
const registry = JSON.parse(readFileSync(new URL('../config/sources.json', import.meta.url)));
const workflow = JSON.parse(readFileSync(file));
const marker = '// END GENERATED RETRIEVAL PRELUDE';
const transport = `const sourceTransport = {
  URL: require('url').URL,
  resolve4: require('dns').promises.resolve4,
  request: require('https').request,
  isIPv4: require('net').isIPv4,
};`;
for (const name of ['Fetch Primary Feed', 'Aggregate & Dedup Feed Items']) {
  const node = workflow.nodes.find(entry => entry.name === name);
  const code = node.parameters.jsCode;
  const start = code.indexOf(marker);
  if (start < 0) throw new Error('Missing generation marker in ' + name);
  const urls = name === 'Fetch Primary Feed'
    ? '\nconst feedUrls = new Set(' + JSON.stringify(registry.sources.filter(source => source.rights_policy === 'public_primary').map(source => source.url)) + ');'
    : '';
  const helpers = name === 'Fetch Primary Feed' ? [publicationIndexFeed] : [sourceArticleAllowed, sourceArticleExcerpt];
  node.parameters.jsCode = [transport + urls, boundedSourceGet, ...helpers, code.slice(start)].join('\n');
}
const formatted = JSON.stringify(workflow, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if (formatted !== readFileSync(file, 'utf8')) throw new Error('Workflow retrieval code needs regeneration');
} else writeFileSync(file, formatted);
