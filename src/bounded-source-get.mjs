// Injected into the n8n Code nodes by scripts/sync-source-retrieval.mjs.
// Resolve once and pin the validated address while retaining hostname TLS verification.
export async function boundedSourceGet(raw, { allowed, accept, headers = {}, maxBytes, timeoutMs = 10000 }, transport) {
  const { URL, resolve4, request, isIPv4 } = transport;
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !allowed(url)) {
    throw new Error('destination_not_allowed');
  }
  const deadline = Date.now() + timeoutMs;
  let timer;
  let addresses;
  try {
    addresses = await Promise.race([
      resolve4(url.hostname),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('dns_timeout')), timeoutMs); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
  function publicAddress(ip) {
    if (!isIPv4(ip)) return false;
    const [a, b, c] = ip.split('.').map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224
      || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && [0, 88, 168].includes(b))
      || (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100)))
      || (a === 203 && b === 0 && c === 113) || (a === 168 && b === 63 && c === 129));
  }
  if (!addresses.length || addresses.some(ip => !publicAddress(ip))) throw new Error('dns_address_not_allowed');
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new Error('retrieval_timeout');

  return new Promise((resolve, reject) => {
    const req = request(url.href, {
      family: 4,
      agent: false,
      lookup: (_host, options, cb) => options.all
        ? cb(null, [{ address: addresses[0], family: 4 }])
        : cb(null, addresses[0], 4),
      headers: { ...headers, 'Accept-Encoding': 'identity' },
    }, res => {
      res.on('error', reject);
      if (res.statusCode === 304) {
        res.destroy();
        resolve({ statusCode: 304, headers: res.headers, data: '' });
        return;
      }
      const type = String(res.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (res.statusCode !== 200 || !accept.includes(type)
          || !['', 'identity'].includes(String(res.headers['content-encoding'] || '').toLowerCase())
          || Number(res.headers['content-length']) > maxBytes) {
        res.destroy();
        reject(new Error('unexpected_response_' + res.statusCode));
        return;
      }
      const chunks = [];
      let bytes = 0;
      res.on('data', chunk => {
        bytes += chunk.length;
        if (bytes > maxBytes) {
          reject(new Error('response_too_large'));
          req.destroy();
        } else chunks.push(chunk);
      });
      res.on('end', () => resolve({ statusCode: 200, headers: res.headers, data: Buffer.concat(chunks).toString('utf8') }));
    });
    const abort = setTimeout(() => req.destroy(new Error('retrieval_timeout')), remaining);
    req.on('error', reject);
    req.on('close', () => clearTimeout(abort));
    req.end();
  });
}
