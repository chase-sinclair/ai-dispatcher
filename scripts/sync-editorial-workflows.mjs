import { readFileSync, writeFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const code = path => read(path).replace(/^export /gm, '').trim();

function embed(node, label, body) {
  const start = `// BEGIN ${label}\n`;
  const end = `// END ${label}`;
  const source = node.parameters.jsCode;
  const offset = source.indexOf(start);
  const finish = source.indexOf(end, offset + start.length);
  if (offset < 0 || finish < 0) throw new Error(`Missing ${label} markers in ${node.name}`);
  node.parameters.jsCode = source.slice(0, offset) + start + body + '\n' + source.slice(finish);
}

function updateWorkflow(file, edit) {
  const workflow = JSON.parse(read(file));
  edit(name => workflow.nodes.find(node => node.name === name));
  writeFileSync(new URL('../' + file, import.meta.url), JSON.stringify(workflow, null, 2) + '\n');
}

function prompt(name) {
  const match = read(`prompts/${name}.md`).match(/^---\n([\s\S]+?)\n---\n([\s\S]+)$/);
  return { version: `${name}:${match[1].match(/^version: (.+)$/m)[1]}`, system: match[2].trim() };
}

const format = code('scripts/lib/series-format.mjs');
const separator = '\n\nfunction validateSeriesFormat';
updateWorkflow('workflows/02-draft-pipeline.json', node => {
  const writer = node('Build Editorial Prompt');
  const general = prompt('general-writer');
  embed(writer, 'WRITER PROMPTS', `const generalWriter = ${JSON.stringify(general)};
const writerPrompts = {
  general: generalWriter,
  weekend: generalWriter,
  rumors: ${JSON.stringify(prompt('rumor-writer'))},
  battle_labs: ${JSON.stringify(prompt('battle-writer'))},
  revision: ${JSON.stringify(prompt('revision'))}
};`);
  embed(writer, 'OPENING CAPTION', format.split(separator)[0]);
  for (const name of ['Validate Draft QA', 'Finalize QA Result']) {
    embed(node(name), 'SERIES QA', 'function validateSeriesFormat' + format.split(separator)[1]);
  }
});

updateWorkflow('workflows/06-editorial-scheduler.json', node => {
  const schedule = code('scripts/lib/schedule.mjs');
  const marker = '/**\n * Determine whether a completed';
  embed(node('Evaluate Due Schedules (ET/DST)'), 'EDITORIAL SCHEDULE', schedule.split(marker)[0].trim());
});
