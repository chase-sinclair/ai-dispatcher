/**
 * Deterministic X API v2 response classification and read-only PUBLISH_UNKNOWN
 * reconciliation helpers (mirrors 04 - Safe Publisher logic for unit testing).
 */

const DEFINITIVE_REJECT_STATUSES = new Set([400, 401, 402, 403, 404, 422, 429]);

/**
 * Classify the outcome of POST https://api.x.com/2/tweets without ever
 * blindly retrying ambiguous writes.
 */
export function classifyXPublishResponse({ statusCode = 0, body = {}, error = null, urlCount = 0 } = {}) {
  const code = Number(statusCode || 0);
  const postId = String(body?.data?.id || '').trim();
  const hasValidId = /^\d{10,22}$/.test(postId);
  const writePriceUsd = Number(urlCount || 0) > 0 ? 0.200 : 0.015;

  if ((code === 201 || code === 200) && hasValidId) {
    return {
      outcome: 'PUBLISHED',
      xPostId: postId,
      reservationState: 'RECONCILED',
      billedWriteUsd: writePriceUsd,
      sanitizedError: null,
    };
  }

  if (DEFINITIVE_REJECT_STATUSES.has(code)) {
    const detail = body?.detail || body?.title || body?.errors?.[0]?.message || error?.message || 'Request rejected';
    return {
      outcome: 'FAILED',
      xPostId: null,
      reservationState: 'RELEASED',
      billedWriteUsd: 0,
      sanitizedError: `X API HTTP ${code}: ${String(detail)}`.slice(0, 300),
    };
  }

  const detail = error?.message || body?.detail || body?.title || `HTTP ${code || 'TIMEOUT_OR_NETWORK'}`;
  return {
    outcome: 'PUBLISH_UNKNOWN',
    xPostId: null,
    reservationState: 'RECONCILED',
    billedWriteUsd: writePriceUsd,
    sanitizedError: `Ambiguous X write outcome (${String(detail)}) — NOT auto-retried`.slice(0, 300),
  };
}

function normalizePostText(text) {
  return String(text || '').normalize('NFC').replace(/\r\n/g, '\n').trim();
}

/**
 * Match an immutable approved payload against recent posts returned by
 * GET /2/users/:id/tweets?tweet.fields=created_at,note_tweet,text.
 */
export function findReconciledXPost({ expectedText, jobCreatedAt, tweets = [], username = 'TheAIDispatcher' }) {
  const target = normalizePostText(expectedText);
  if (!target || !Array.isArray(tweets)) return null;
  const minCreatedMs = jobCreatedAt ? Date.parse(jobCreatedAt) - 120000 : 0;
  const handle = String(username || 'TheAIDispatcher').replace(/^@/, '');

  for (const t of tweets) {
    const candidate = normalizePostText(t?.note_tweet?.text || t?.text || '');
    const createdMs = t?.created_at ? Date.parse(t.created_at) : 0;
    if (candidate === target && (!minCreatedMs || !createdMs || createdMs >= minCreatedMs)) {
      return {
        xPostId: String(t.id),
        xUrl: `https://x.com/${handle}/status/${String(t.id)}`,
        createdAt: t.created_at || null,
      };
    }
  }
  return null;
}
