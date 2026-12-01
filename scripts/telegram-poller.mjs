/**
 * Local-dev Telegram long-polling forwarder (zero tunnels, zero idle n8n executions).
 *
 * Long-polls Telegram Bot API `getUpdates` (timeout=25s) using TELEGRAM_BOT_TOKEN
 * from gitignored local `.env`, and forwards each update verbatim to local loopback
 * n8n Webhook `http://127.0.0.1:5679/webhook/telegram-inbound`.
 *
 * Offset advances strictly AFTER n8n returns HTTP 2xx, and Postgres `telegram_updates`
 * enforces idempotent deduplication across restarts.
 *
 * Usage: npm run dev:telegram-poll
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
const webhookUrl = env.LOCAL_TELEGRAM_WEBHOOK_URL || 'http://127.0.0.1:5679/webhook/telegram-inbound';

if (!token) {
  console.error('TELEGRAM_BOT_TOKEN is missing from local .env.');
  process.exit(1);
}

const redact = (msg) => String(msg || '').replaceAll(token, '[REDACTED]');

let running = true;
process.on('SIGINT', () => {
  console.log('\nStopping local Telegram poller...');
  running = false;
});
process.on('SIGTERM', () => {
  running = false;
});

async function tgCall(method, params = {}) {
  const url = new URL(`https://api.telegram.org/bot${token}/${method}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  }
  const res = await fetch(url, { signal: AbortSignal.timeout(35000) });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(`Telegram ${method} failed (${res.status}): ${data.description || 'unknown'}`);
  }
  return data.result;
}

async function main() {
  const me = await tgCall('getMe');
  const wh = await tgCall('getWebhookInfo');
  if (wh.url) {
    console.error(`Refusing to start polling: bot @${me.username} has an active webhook (${wh.url}).`);
    process.exit(1);
  }

  console.log(`Polling Telegram @${me.username} -> forwarding to ${webhookUrl}`);
  console.log('Press Ctrl+C to stop.');

  let offset = 0;
  let backoffMs = 1000;

  while (running) {
    try {
      const updates = await tgCall('getUpdates', {
        offset: offset || undefined,
        timeout: 25,
        allowed_updates: JSON.stringify(['message', 'callback_query']),
      });
      backoffMs = 1000;

      for (const update of updates) {
        const res = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(update),
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) {
          const text = await res.text();
          throw new Error(`Local n8n webhook returned ${res.status}: ${text.slice(0, 200)}`);
        }
        offset = update.update_id + 1;
        const kind = update.callback_query ? 'callback_query' : (update.message ? 'message' : 'other');
        console.log(`[${new Date().toISOString()}] Forwarded update_id=${update.update_id} (${kind}) -> HTTP ${res.status}`);
      }
    } catch (err) {
      if (!running) break;
      console.error(`[${new Date().toISOString()}] Poll error: ${redact(err.message || err)}`);
      await new Promise((r) => setTimeout(r, backoffMs));
      backoffMs = Math.min(backoffMs * 2, 15000);
    }
  }
}

main().catch((err) => {
  console.error(redact(err.message || err));
  process.exit(1);
});
