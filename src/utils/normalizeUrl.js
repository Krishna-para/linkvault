const TRACKING_PARAMS = [
  /^utm_/i, /^fbclid$/i, /^gclid$/i, /^mc_cid$/i, /^mc_eid$/i, /^ref$/i, /^ref_src$/i, /^igshid$/i,
];

/**
 * Normalize a URL so duplicates can be detected:
 * lowercase host, drop "www.", remove tracking params, default ports, hash and trailing slash,
 * and sort query params.
 */
function normalizeUrl(input) {
  const url = new URL(input);
  url.hostname = url.hostname.toLowerCase().replace(/^www\./, '');
  url.hash = '';
  if ((url.protocol === 'http:' && url.port === '80') || (url.protocol === 'https:' && url.port === '443')) {
    url.port = '';
  }

  const params = [...url.searchParams.entries()]
    .filter(([key]) => !TRACKING_PARAMS.some((re) => re.test(key)))
    .sort(([a], [b]) => a.localeCompare(b));
  url.search = '';
  for (const [k, v] of params) url.searchParams.append(k, v);
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, '');

  const result = url.toString();
  // "https://site.com/" → "https://site.com"
  return url.pathname === '/' && !url.search ? result.replace(/\/$/, '') : result;
}

/** Validate that a string is an http(s) URL; adds https:// if no scheme was given. */
function parseHttpUrl(input) {
  let value = String(input || '').trim();
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) value = `https://${value}`;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const validHost = url.hostname.includes('.') || url.hostname === 'localhost';
  if (!['http:', 'https:'].includes(url.protocol) || !validHost) {
    return null;
  }
  return url.toString();
}

module.exports = { normalizeUrl, parseHttpUrl };
