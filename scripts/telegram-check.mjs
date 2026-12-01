/**
 * Read-only Telegram bot check & numeric user/chat ID helper.
 * Reads TELEGRAM_BOT_TOKEN from local gitignored `.env` (never prints the token).
 *
 * Usage:
 *   1. Add TELEGRAM_BOT_TOKEN=<token> to local `.env`
 *   2. Open your bot in Telegram and tap Start or send `/start`
 *   3. Run: npm run check:telegram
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
const token = env.TELEGRAM_BOT_TOKEN;

if (!token) {
  console.error('TELEGRAM_BOT_TOKEN is not set in local .env.');
  console.error('Add TELEGRAM_BOT_TOKEN to .env (never commit it) and re-run `npm run check:telegram`.');
  process.exit(1);
}

async function tg(method) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`);
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(`Telegram ${method} failed (${res.status}): ${data.description || 'unknown error'}`);
  }
  return data.result;
}

try {
  const me = await tg('getMe');
  console.log(`Bot verified: @${me.username} (id: ${me.id}, name: ${me.first_name})`);

  const webhook = await tg('getWebhookInfo');
  if (webhook.url) {
    console.log(`WARNING: An active webhook is currently configured (${webhook.url}).`);
    console.log('Local getUpdates polling will fail until the webhook is intentionally cleared.');
    process.exit(0);
  }

  const updates = await tg('getUpdates?limit=10');
  if (!updates.length) {
    console.log('No recent updates found yet.');
    console.log(`Open https://t.me/${me.username} in Telegram, send "/start", then re-run this script.`);
    process.exit(0);
  }

  const seen = new Set();
  console.log('\nDetected sender / chat IDs (copy the matching numeric IDs into .env):');
  for (const u of updates) {
    const msg = u.message || u.callback_query?.message;
    const from = u.message?.from || u.callback_query?.from;
    if (!msg || !from) continue;
    const key = `${from.id}:${msg.chat.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    console.log(
      `  TELEGRAM_ALLOWED_USER_ID=${from.id}  |  TELEGRAM_CHAT_ID=${msg.chat.id}  |  chat_type=${msg.chat.type}`
    );
  }
} catch (err) {
  // Never echo the raw token in error messages
  console.error(String(err.message || err).replaceAll(token, '[REDACTED]'));
  process.exit(1);
}
