import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const SECRET_PATTERNS = [
  { name: 'Google / Gemini API key', regex: /AIza[0-9A-Za-z_-]{35}/g },
  { name: 'OpenAI API key', regex: /sk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{24,}/g },
  { name: 'Anthropic API key', regex: /sk-ant-[A-Za-z0-9_-]{20,}/g },
  { name: 'xAI API key', regex: /xai-[A-Za-z0-9_-]{20,}/g },
  { name: 'Telegram Bot token', regex: /\b\d{8,11}:[A-Za-z0-9_-]{30,}\b/g },
  { name: 'Supabase service/secret key', regex: /\b(?:sb_secret_|sbp_)[A-Za-z0-9_-]{20,}\b/g },
  { name: 'JWT token', regex: /eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/g },
  { name: 'Private key block', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { name: 'Postgres URL with literal password', regex: /postgres(?:ql)?:\/\/[^:\s]+:(?!<|\[|\$\{)[^@\s]{8,}@/gi },
];

const IGNORE_FILES = new Set(['scripts/secret-scan.mjs']);

function getFilesToScan() {
  try {
    const out = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
      encoding: 'utf8',
    });
    return out
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

const files = getFilesToScan();
const findings = [];

for (const relPath of files) {
  if (IGNORE_FILES.has(relPath)) continue;
  const fullPath = resolve(relPath);
  if (!existsSync(fullPath)) continue;

  const content = readFileSync(fullPath, 'utf8');
  for (const { name, regex } of SECRET_PATTERNS) {
    regex.lastIndex = 0;
    const match = regex.exec(content);
    if (match) {
      findings.push({ file: relPath, pattern: name });
    }
  }
}

if (findings.length > 0) {
  console.error('SECRET SCAN FAILED! Potential secrets detected:');
  for (const f of findings) {
    console.error(`  - ${f.file}: matched ${f.pattern}`);
  }
  process.exit(1);
}

console.log(`Secret scan clean (${files.length} tracked/unignored files checked).`);
