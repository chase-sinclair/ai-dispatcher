/**
 * Read-only Gemini API connectivity & available model discovery check (zero generation cost).
 * Reads GEMINI_API_KEY from local gitignored `.env` (never prints the key).
 *
 * Usage: npm run check:gemini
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
const apiKey = env.GEMINI_API_KEY;

if (!apiKey) {
  console.error('GEMINI_API_KEY is not set in local .env.');
  console.error('Add GEMINI_API_KEY to .env (never commit it) and re-run `npm run check:gemini`.');
  process.exit(1);
}

try {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100', {
    headers: { 'x-goog-api-key': apiKey },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Gemini models list failed (${res.status}): ${body.slice(0, 300)}`);
  }
  const data = await res.json();
  const models = (data.models || [])
    .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
    .filter((m) => m.name.includes('gemini'))
    .map((m) => ({
      id: m.name.replace(/^models\//, ''),
      displayName: m.displayName,
      inputTokenLimit: m.inputTokenLimit,
      outputTokenLimit: m.outputTokenLimit,
    }));

  console.log(`Gemini API verified. Found ${models.length} generateContent Gemini models:`);
  for (const m of models) {
    console.log(`  - ${m.id} (${m.displayName || 'n/a'} | in=${m.inputTokenLimit}, out=${m.outputTokenLimit})`);
  }
} catch (err) {
  console.error(String(err.message || err).replaceAll(apiKey, '[REDACTED]'));
  process.exit(1);
}
