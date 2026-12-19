const cheerio = require('cheerio');
const { safeFetch } = require('./safeFetch');

function absolute(value, base) {
  if (!value) return null;
  try {
    return new URL(value, base).toString();
  } catch {
    return null;
  }
}

function clean(text, max = 500) {
  if (!text) return null;
  const value = text.replace(/\s+/g, ' ').trim();
  return value ? value.slice(0, max) : null;
}

/** Parse title/description/favicon/preview image from an HTML string. */
function parseMetadata(html, pageUrl) {
  const $ = cheerio.load(html);
  const meta = (selector) => $(selector).attr('content');

  const title =
    meta('meta[property="og:title"]') || meta('meta[name="twitter:title"]') || $('title').first().text();
  const description =
    meta('meta[property="og:description"]') || meta('meta[name="description"]') || meta('meta[name="twitter:description"]');
  const image = meta('meta[property="og:image"]') || meta('meta[name="twitter:image"]');
  const icon =
    $('link[rel="icon"]').attr('href') ||
    $('link[rel="shortcut icon"]').attr('href') ||
    $('link[rel="apple-touch-icon"]').attr('href') ||
    '/favicon.ico';

  return {
    title: clean(title, 300),
    description: clean(description, 1000),
    image: absolute(image, pageUrl),
    favicon: absolute(icon, pageUrl),
  };
}

// Sites behind bot protection (Cloudflare etc.) answer 401/403/429/503 with a challenge page.
// The site exists, so it is not "broken" — but the page title ("Just a moment...") is useless.
const BOT_BLOCK_STATUSES = new Set([401, 403, 429, 503]);

/** Map an HTTP status to a link status: only real "gone" answers count as broken. */
function classifyStatus(httpStatus) {
  if (httpStatus < 400 || BOT_BLOCK_STATUSES.has(httpStatus)) return 'ok';
  return 'broken'; // 404, 410, 500, 502…
}

/**
 * Fetch a page and extract metadata. Never throws: if the fetch fails,
 * returns a fallback (hostname as title) and status "broken"/"unknown".
 */
async function fetchMetadata(url) {
  const fallback = {
    title: new URL(url).hostname,
    description: null,
    image: null,
    favicon: absolute('/favicon.ico', url),
  };

  try {
    const res = await safeFetch(url);
    const status = classifyStatus(res.status);
    if (res.status >= 400 || !res.contentType.includes('html')) return { ...fallback, status };
    const parsed = parseMetadata(res.body, res.finalUrl);
    return { ...fallback, ...Object.fromEntries(Object.entries(parsed).filter(([, v]) => v)), status };
  } catch (err) {
    return { ...fallback, status: err.code === 'SSRF_BLOCKED' ? 'blocked' : 'unknown', error: err.message };
  }
}

module.exports = { fetchMetadata, parseMetadata, classifyStatus };
