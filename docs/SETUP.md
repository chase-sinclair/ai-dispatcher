# Local Development Setup Guide

Follow these steps to connect your local n8n environment (`http://localhost:5679`) and prepare for Milestone 2 (Dry-Run Vertical Slice). **Never paste API keys, bot tokens, or passwords into chat or commit them to Git.**

---

## 1. Back Up Your Generated `N8N_ENCRYPTION_KEY`

A unique 256-bit `N8N_ENCRYPTION_KEY` was generated into your gitignored `.env` file during Milestone 1.
- Open `.env` locally and copy `N8N_ENCRYPTION_KEY` into your password manager.
- Losing this key makes encrypted credentials inside the `ai-dispatcher-n8n-data` volume unreadable after a restore.

---

## 2. Initialize Local n8n (`http://localhost:5679`) & Connect Antigravity MCP

1. Open `http://localhost:5679` in your browser and create your local n8n owner account.
2. In n8n, open **Settings → Instance-level MCP** and toggle MCP access **ON**.
3. Copy the full MCP Server URL (it should be `http://localhost:5679/mcp-server/http`).
4. In Antigravity **Plugins / Customizations → n8n → MCP**, verify the URL is `http://localhost:5679/mcp-server/http`, save, and click **Sign in** to authorize OAuth against your new port `5679` instance.

---

## 3. Configure Supabase Postgres Access for n8n (Least Privilege)

Your Supabase project `ai-dispatcher` (`okuxqewwbkgdavswfwea`, `us-west-2`) already has the private `dispatcher` schema, RLS policies, and the non-login `dispatcher_app` role applied.

### Option A (Recommended — Scoped Login User)
Run this once in **Supabase Dashboard → SQL Editor** (replace `<CHOOSE_STRONG_ALPHANUMERIC_PASSWORD>` with a generated password stored in your password manager):

```sql
CREATE ROLE dispatcher_n8n WITH LOGIN PASSWORD '<CHOOSE_STRONG_ALPHANUMERIC_PASSWORD>';
GRANT dispatcher_app TO dispatcher_n8n;
```

Then in n8n (**Credentials → Add Credential → Postgres**), name it `Supabase Dispatcher Postgres` and enter your Supavisor **Session Mode** connection details (IPv4-safe from Docker on Windows):
- **Host:** Copy from Supabase Dashboard → **Connect → Session Pooler** (e.g. `aws-0-us-west-2.pooler.supabase.com`)
- **Port:** `5432`
- **Database:** `postgres`
- **User:** `dispatcher_n8n.okuxqewwbkgdavswfwea`
- **Password:** `<your dispatcher_n8n password>`
- **SSL:** `Require`

### Option B (Quick Dev Fallback)
Use the default Session Pooler user `postgres.okuxqewwbkgdavswfwea` and your Supabase project DB password for M2 dev, then switch to `dispatcher_n8n` before production.

---

## 4. Verify Telegram Bot & Retrieve Your Numeric User ID and Chat ID

1. Paste your BotFather token into your local gitignored `.env` as `TELEGRAM_BOT_TOKEN=...`.
2. Open your bot in Telegram on your phone/desktop and send `/start`.
3. Run the read-only helper script from this repo directory:
   ```powershell
   npm run check:telegram
   ```
   It verifies `getMe`, checks that no conflicting webhook is set, and prints your numeric `TELEGRAM_ALLOWED_USER_ID` and `TELEGRAM_CHAT_ID` without echoing your token.
4. Copy those two numeric IDs into your local `.env`.
5. In n8n (`http://localhost:5679`), create an encrypted **Telegram API** credential named `Telegram Dispatcher Bot` with the same BotFather token.

---

## 5. Verify Gemini API Connectivity & Available Model IDs (Zero Cost)

1. Paste your Gemini API key into local gitignored `.env` as `GEMINI_API_KEY=...`.
2. Run the read-only model discovery check:
   ```powershell
   npm run check:gemini
   ```
   This calls `GET /v1beta/models` (no token generation cost) and lists the exact live Gemini model IDs available on your key.
3. In n8n (`http://localhost:5679`), create an encrypted **Google Gemini (PaLM) API** (or **Header Auth** `x-goog-api-key`) credential named `Gemini Dispatcher API`.

---

## 6. Useful Local Operations Commands

```powershell
# Check both containers (verify signalpulse-n8n on 5678 is untouched)
docker ps --filter "name=n8n"

# Restart only ai-dispatcher-n8n
docker compose -p ai-dispatcher restart n8n

# View recent logs
docker logs --tail 30 ai-dispatcher-n8n

# Run deterministic unit tests & secret scan
npm test
npm run scan:secrets
```
