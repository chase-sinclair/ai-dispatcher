import { isIP } from 'node:net';

const STRIP_PARAM_PREFIXES = ['utm_', 'mc_', 'hsa_'];
const STRIP_PARAM_EXACT = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'igshid',
  'si',
  's',
  't',
  'ref',
  'ref_src',
  'ref_url',
  'source',
  'share',
  'feature',
]);

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  'instance-data',
]);

function isPrivateOrReservedIPv4(ip) {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true; // 0.0.0.0/8, 10/8, loopback
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64/10
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata 169.254/16
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16/12
  if (a === 192 && b === 168) return true; // 192.168/16
  if (a === 192 && b === 0) return true; // IETF protocol assignments
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isPrivateOrReservedIPv6(ip) {
  const lower = ip.toLowerCase();
  if (lower === '::1' || lower === '::') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // Unique local fc00::/7
  if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
    return true; // Link-local fe80::/10
  }
  if (lower.startsWith('::ffff:')) {
    const mappedV4 = lower.slice(7);
    if (isIP(mappedV4) === 4) return isPrivateOrReservedIPv4(mappedV4);
  }
  return false;
}

/**
 * Validate a URL against SSRF rules (http/https only; block loopback, RFC1918,
 * link-local/metadata endpoints, local TLDs, and IPv6 private ranges).
 */
export function assertSafeExternalUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid URL: ${rawUrl}`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Disallowed URL scheme: ${parsed.protocol}`);
  }

  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not allowed');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) throw new Error('URL missing hostname');

  if (
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error(`Disallowed internal hostname: ${host}`);
  }

  // Reject integer/octal/hex obfuscated IPv4 literals (e.g. http://2130706433 or http://0x7f000001)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) {
    throw new Error(`Disallowed numeric host literal: ${host}`);
  }

  const ipVersion = isIP(host);
  if (ipVersion === 4 && isPrivateOrReservedIPv4(host)) {
    throw new Error(`Disallowed private/reserved IPv4 address: ${host}`);
  }
  if (ipVersion === 6 && isPrivateOrReservedIPv6(host)) {
    throw new Error(`Disallowed private/reserved IPv6 address: ${host}`);
  }

  return parsed;
}

/**
 * Canonicalize an external URL for deduplication:
 * - Validates SSRF safety first
 * - Lowercases scheme & host, drops default ports & fragments
 * - Removes known tracking query parameters while preserving meaningful ones in sorted order
 * - Strips trailing slash on non-root paths
 */
export function canonicalizeUrl(rawUrl) {
  const parsed = assertSafeExternalUrl(rawUrl);

  parsed.hash = '';
  if ((parsed.protocol === 'http:' && parsed.port === '80') || (parsed.protocol === 'https:' && parsed.port === '443')) {
    parsed.port = '';
  }

  const keptParams = [];
  for (const [key, value] of parsed.searchParams.entries()) {
    const lk = key.toLowerCase();
    if (STRIP_PARAM_EXACT.has(lk)) continue;
    if (STRIP_PARAM_PREFIXES.some((prefix) => lk.startsWith(prefix))) continue;
    keptParams.push([key, value]);
  }
  keptParams.sort(([a], [b]) => a.localeCompare(b));

  parsed.search = '';
  for (const [key, value] of keptParams) {
    parsed.searchParams.append(key, value);
  }

  if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
    parsed.pathname = parsed.pathname.replace(/\/+$/, '');
  }

  return parsed.toString();
}
