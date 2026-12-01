import { createHash } from 'node:crypto';

/**
 * Deterministic canonical JSON serialization (recursive lexicographical key sort).
 * Guarantees identical SHA-256 hashes across JS runtimes and Postgres JSONB round-trips.
 */
export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  const keys = Object.keys(value)
    .filter((k) => value[k] !== undefined)
    .sort();
  const entries = keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`);
  return `{${entries.join(',')}}`;
}

/**
 * Build a canonical publish payload object covering every approval-bound field:
 * series, mode, destination account, text, ordered thread parts, and links.
 */
export function buildCanonicalPayload({
  series,
  mode,
  destinationAccount,
  text,
  parts = null,
  links = [],
}) {
  const normalizedParts = Array.isArray(parts) && parts.length > 0 ? parts : [text];
  return {
    series,
    mode,
    destination_account: destinationAccount,
    text,
    parts: normalizedParts,
    links: [...links],
  };
}

/**
 * Compute 64-character lowercase SHA-256 hex digest of a canonical publish payload.
 */
export function hashPayload(payload) {
  return createHash('sha256').update(canonicalJson(payload), 'utf8').digest('hex');
}
