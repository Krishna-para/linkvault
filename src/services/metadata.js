const cheerio = require('cheerio');
const { safeFetch } = require('./safeFetch');
const { analysePage, detectFromUrl, fetchExtras } = require('./linkTypes');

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
 * Fetch a page and extract metadata, plus its smart type (YouTube, LeetCode, GitHub…)
 * and type facts. Never throws: if the fetch fails, returns a fallback (hostname as title)
 * with the type guessed from the URL alone.
 * @returns {{ title, description, image, favicon, status, kind, meta }}
 */
async function fetchMetadata(url) {
  const guess = detectFromUrl(url);
  const fallback = {
    title: new URL(url).hostname,
    description: null,
    image: guess.kind === 'youtube' && guess.meta.videoId ? `https://i.ytimg.com/vi/${guess.meta.videoId}/hqdefault.jpg` : null,
    favicon: absolute('/favicon.ico', url),
    kind: guess.kind,
    meta: guess.meta,
  };

  let result;
  try {
    const isPdf = guess.kind === 'pdf';
    // YouTube pages are large; the facts we need can sit past the first 2 MB
    const res = await safeFetch(url, isPdf ? { method: 'HEAD', readBody: false } : { maxBytes: guess.kind === 'youtube' ? 4 * 1024 * 1024 : undefined });
    const status = classifyStatus(res.status);
    const readable = res.status < 400 && res.contentType.includes('html');
    const page = analysePage({ url, html: readable ? res.body : '', contentType: res.contentType, contentLength: res.contentLength });
    const parsed = readable ? parseMetadata(res.body, res.finalUrl) : {};
    result = {
      ...fallback,
      ...Object.fromEntries(Object.entries(parsed).filter(([, v]) => v)),
      ...(page.image ? { image: page.image } : {}),
      kind: page.kind,
      meta: page.meta,
      status,
      text: readable ? extractText(res.body) : null,
    };
  } catch (err) {
    result = { ...fallback, status: err.code === 'SSRF_BLOCKED' ? 'blocked' : 'unknown', error: err.message };
  }

  // GitHub stars / LeetCode difficulty come from their public APIs
  const extras = await fetchExtras(result.kind, result.meta);
  result.meta = extras.meta;
  if (extras.title && (!result.title || result.title === new URL(url).hostname || /leetcode/i.test(result.title))) result.title = extras.title;
  if (extras.description && !result.description) result.description = extras.description;
  return result;
}

/** The page's readable text (for AI summaries): main/article content, without menus and scripts. */
function extractText(html, max = 6000) {
  const $ = cheerio.load(html);
  $('script, style, noscript, svg, nav, header, footer, aside, form, iframe').remove();
  const root = $('article').first().length ? $('article').first() : $('main').first().length ? $('main').first() : $('body');
  const text = root.find('h1, h2, h3, p, li, pre, td').map((_, el) => $(el).text()).get().join('\n');
  return clean(text || root.text(), max);
}

module.exports = { fetchMetadata, parseMetadata, classifyStatus, extractText };
