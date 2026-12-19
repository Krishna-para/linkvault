/**
 * SSRF-safe fetch.
 *
 * Users give us arbitrary URLs and our server fetches them. Without protection, someone
 * could make the server request internal services (http://localhost:6379, cloud metadata
 * at 169.254.169.254, etc.). This module:
 *   - only allows http/https
 *   - resolves DNS and rejects private, loopback, link-local and reserved IPs
 *   - follows redirects manually, re-checking every hop
 *   - enforces a timeout and a maximum response size
 */
const dns = require('dns').promises;
const net = require('net');
const config = require('../config');

const MAX_REDIRECTS = 5;
const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024; // 2 MB

function isPrivateIPv4(ip) {
  const [a, b] = ip.split('.').map(Number);
  return (
    a === 0 || a === 10 || a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) ||            // link-local / cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224                               // multicast + reserved
  );
}

function isPrivateIP(ip) {
  if (net.isIPv4(ip)) return isPrivateIPv4(ip);
  const lower = ip.toLowerCase();
  if (lower.startsWith('::ffff:')) return isPrivateIPv4(lower.slice(7));
  return (
    lower === '::' || lower === '::1' ||
    lower.startsWith('fc') || lower.startsWith('fd') || // unique local
    lower.startsWith('fe80')                             // link-local
  );
}

async function assertPublicHost(hostname) {
  if (config.allowPrivateFetch) return;
  const host = hostname.replace(/^\[|\]$/g, '');
  const addresses = net.isIP(host)
    ? [{ address: host }]
    : await dns.lookup(host, { all: true });
  if (!addresses.length || addresses.some(({ address }) => isPrivateIP(address))) {
    const err = new Error('Blocked: URL resolves to a private or reserved address');
    err.code = 'SSRF_BLOCKED';
    throw err;
  }
}

async function readLimited(response, maxBytes) {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) {
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * @returns {Promise<{status:number, finalUrl:string, contentType:string, body:string}>}
 */
async function safeFetch(inputUrl, {
  method = 'GET', timeoutMs = DEFAULT_TIMEOUT_MS, maxBytes = DEFAULT_MAX_BYTES, readBody = true, headers = {}, body,
} = {}) {
  let currentUrl = inputUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const url = new URL(currentUrl);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only http/https URLs are allowed');
    await assertPublicHost(url.hostname);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetch(url, {
        method,
        redirect: 'manual',
        signal: controller.signal,
        body: hop === 0 ? body : undefined,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; LinkVaultBot/1.0; +https://github.com/Krishna-para/linkvault)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          ...headers,
        },
      });

      if (response.status >= 300 && response.status < 400 && response.headers.get('location')) {
        currentUrl = new URL(response.headers.get('location'), url).toString();
        await response.body?.cancel();
        continue;
      }

      const contentType = response.headers.get('content-type') || '';
      const contentLength = Number(response.headers.get('content-length')) || null;
      const text = readBody && method !== 'HEAD' ? await readLimited(response, maxBytes) : '';
      if (!readBody) await response.body?.cancel();
      return { status: response.status, finalUrl: url.toString(), contentType, contentLength, body: text };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Too many redirects');
}

module.exports = { safeFetch, isPrivateIP };
