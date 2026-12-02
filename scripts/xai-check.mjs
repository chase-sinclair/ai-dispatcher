/**
 * Read-only xAI API connectivity & available model discovery check (zero generation cost).
 * Reads XAI_API_KEY from local gitignored `.env` (never prints the key).
 *
 * Usage: npm run check:xai
 */
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

function loadEnvFile(filePath) {
  const vars = {};
  if (!existsSync(filePath)) return vars;
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    vars[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return vars;
}

const env = { ...loadEnvFile(resolve('.env')), ...process.env };
const apiKey = env.XAI_API_KEY;

if (!apiKey) {
  console.error('XAI_API_KEY is not set in local .env.');
  console.error('Add XAI_API_KEY to .env (never commit it) and re-run `npm run check:xai`.');
  process.exit(1);
}

try {
  const res = await fetch('https://api.x.ai/v1/models', {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`xAI models list failed (${res.status}): ${body.slice(0, 300)}`);
  }
  const data = await res.json();
  const models = (data.data || []).map((m) => ({
    id: m.id,
    created: m.created ? new Date(m.created * 1000).toISOString().slice(0, 10) : 'n/a',
    owned_by: m.owned_by || 'xai',
  }));

  console.log(`xAI API verified. Found ${models.length} models:`);
  for (const m of models) {
    console.log(`  - ${m.id} (created=${m.created}, owner=${m.owned_by})`);
  }
} catch (err) {
  console.error(String(err.message || err).replaceAll(apiKey, '[REDACTED]'));
  process.exit(1);
}
