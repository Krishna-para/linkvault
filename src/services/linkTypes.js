/**
 * Smart link types.
 *
 * Works out what a saved link *is* (a YouTube video, a LeetCode problem, a GitHub repo, an article,
 * a PDF, a job posting…) and collects the facts a student cares about for that type:
 *   youtube → duration, channel        problem → difficulty, number, topics
 *   github  → stars, language, forks   article → reading time
 *   pdf     → file size                job     → company, location, apply-by date
 *
 * Detection is in two layers:
 *   1. detectFromUrl(url)  — instant, no network (used for imports and as a fallback)
 *   2. enrich(...)         — reads the fetched page (+ GitHub / LeetCode public APIs)
 */
const cheerio = require('cheerio');
const { safeFetch } = require('./safeFetch');

const KINDS = ['youtube', 'problem', 'github', 'article', 'pdf', 'job', 'website'];

const host = (u) => u.hostname.toLowerCase().replace(/^(www\.|m\.)/, '');
const segments = (u) => u.pathname.split('/').filter(Boolean);

// ---------------------------------------------------------------------------
// 1. URL-only detection
// ---------------------------------------------------------------------------

const GITHUB_RESERVED = new Set([
  'about', 'collections', 'explore', 'features', 'login', 'join', 'marketplace', 'new', 'notifications', 'orgs',
  'organizations', 'pricing', 'pulls', 'issues', 'search', 'settings', 'sponsors', 'topics', 'trending', 'apps',
  'codespaces', 'enterprise', 'security', 'site', 'customer-stories', 'readme', 'team', 'resources',
]);

const JOB_PATTERNS = [
  [/linkedin\.com$/, /^\/jobs\/view\//, 'LinkedIn'],
  [/naukri\.com$/, /^\/job-listings-/, 'Naukri'],
  [/internshala\.com$/, /^\/(internship|job)\/detail\//, 'Internshala'],
  [/(wellfound\.com|angel\.co)$/, /\/jobs?\//, 'Wellfound'],
  [/indeed\.(com|co\.in)$/, /^\/(viewjob|rc\/clk)/, 'Indeed'],
  [/instahyre\.com$/, /^\/job-/, 'Instahyre'],
  [/cutshort\.io$/, /^\/job\//, 'Cutshort'],
  [/foundit\.in$/, /^\/job\//, 'foundit'],
  [/unstop\.com$/, /^\/(jobs|internships)\//, 'Unstop'],
  [/greenhouse\.io$/, /\/jobs\//, 'Greenhouse'],
  [/lever\.co$/, /^\/[^/]+\/[0-9a-f-]{20,}/, 'Lever'],
  [/myworkdayjobs\.com$/, /\/job\//, 'Workday'],
];

const PROBLEM_PATTERNS = [
  [/leetcode\.(com|cn)$/, /^\/problems\/([^/]+)/, 'LeetCode'],
  [/geeksforgeeks\.org$/, /^\/problems\/([^/]+)/, 'GeeksforGeeks'],
  [/codeforces\.com$/, /^\/(problemset\/problem|contest\/\d+\/problem|gym\/\d+\/problem)\//, 'Codeforces'],
  [/hackerrank\.com$/, /^\/(challenges|contests\/[^/]+\/challenges)\/([^/]+)/, 'HackerRank'],
  [/codechef\.com$/, /^\/problems\/([^/]+)/, 'CodeChef'],
  [/atcoder\.jp$/, /^\/contests\/[^/]+\/tasks\//, 'AtCoder'],
  [/naukri\.com$/, /^\/code360\/problems\//, 'Code360'],
  [/interviewbit\.com$/, /^\/problems\//, 'InterviewBit'],
];

const ARTICLE_HOSTS = /(^|\.)(medium\.com|dev\.to|hashnode\.dev|hashnode\.com|substack\.com|freecodecamp\.org|towardsdatascience\.com|geeksforgeeks\.org|baeldung\.com|digitalocean\.com|smashingmagazine\.com|css-tricks\.com|blog\.[^.]+\.\w+)$/;

function youtubeId(u) {
  const h = host(u);
  if (h === 'youtu.be') return segments(u)[0] || null;
  if (!/(^|\.)youtube\.com$/.test(h) && h !== 'music.youtube.com') return null;
  if (u.searchParams.get('v')) return u.searchParams.get('v');
  const [first, second] = segments(u);
  if (['shorts', 'live', 'embed', 'v'].includes(first) && second) return second;
  return null;
}

/** Instant guess from the URL alone. Returns { kind, meta }. */
function detectFromUrl(rawUrl) {
  let u;
  try {
    u = new URL(rawUrl);
  } catch {
    return { kind: 'website', meta: {} };
  }
  const h = host(u);

  const videoId = youtubeId(u);
  if (videoId) return { kind: 'youtube', meta: { videoId: videoId.slice(0, 20) } };
  if (/(^|\.)youtube\.com$/.test(h) && u.searchParams.get('list')) {
    return { kind: 'youtube', meta: { playlist: true } };
  }

  for (const [hostRe, pathRe, platform] of PROBLEM_PATTERNS) {
    const m = hostRe.test(h) && u.pathname.match(pathRe);
    if (m) return { kind: 'problem', meta: { platform, slug: platform === 'LeetCode' ? m[1] : undefined } };
  }

  if (h === 'github.com') {
    const [owner, repo] = segments(u);
    if (owner && repo && !GITHUB_RESERVED.has(owner.toLowerCase())) {
      return { kind: 'github', meta: { owner, repo: repo.replace(/\.git$/, '') } };
    }
  }

  for (const [hostRe, pathRe, platform] of JOB_PATTERNS) {
    if (hostRe.test(h) && pathRe.test(u.pathname)) return { kind: 'job', meta: { platform } };
  }

  if (/\.pdf$/i.test(u.pathname)) return { kind: 'pdf', meta: {} };
  if (ARTICLE_HOSTS.test(h) && segments(u).length > 0) return { kind: 'article', meta: {} };
  return { kind: 'website', meta: {} };
}

// ---------------------------------------------------------------------------
// 2. Reading the page
// ---------------------------------------------------------------------------

/** "PT1H2M3S" → 3723 */
function isoDurationToSeconds(value) {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/.exec(value || '');
  if (!m) return null;
  const [, d, h, min, s] = m.map((x) => Number(x) || 0);
  const total = d * 86400 + h * 3600 + min * 60 + Math.round(s);
  return total > 0 ? total : null;
}

/** All JSON-LD objects on the page, flattened (handles arrays and @graph). */
function jsonLd($) {
  const out = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).contents().text());
      const walk = (node) => {
        if (Array.isArray(node)) node.forEach(walk);
        else if (node && typeof node === 'object') {
          out.push(node);
          if (node['@graph']) walk(node['@graph']);
        }
      };
      walk(data);
    } catch { /* ignore broken JSON-LD */ }
  });
  return out;
}

const typeIs = (node, ...types) => {
  const t = node['@type'];
  return (Array.isArray(t) ? t : [t]).some((x) => types.includes(x));
};

/** Words of real content → minutes at 230 words per minute. */
function readingMinutes($) {
  const root = $('article').first().length ? $('article').first() : $('main').first().length ? $('main').first() : $('body');
  const clone = root.clone();
  clone.find('script, style, noscript, nav, header, footer, aside, form, svg, pre').remove();
  const words = clone.text().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  return { words, minutes: Math.max(1, Math.round(words / 230)) };
}

function jobFromJsonLd(nodes) {
  const job = nodes.find((n) => typeIs(n, 'JobPosting'));
  if (!job) return null;
  const org = job.hiringOrganization;
  const place = Array.isArray(job.jobLocation) ? job.jobLocation[0] : job.jobLocation;
  const addr = place?.address || {};
  const location = [addr.addressLocality, addr.addressRegion].filter(Boolean).join(', ')
    || (job.jobLocationType === 'TELECOMMUTE' ? 'Remote' : null);
  const deadline = job.validThrough && !Number.isNaN(Date.parse(job.validThrough)) ? new Date(job.validThrough).toISOString() : null;
  return {
    company: (typeof org === 'string' ? org : org?.name) || null,
    role: job.title || null,
    location,
    deadline,
    employmentType: Array.isArray(job.employmentType) ? job.employmentType[0] : job.employmentType || null,
  };
}

const compact = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== null && v !== undefined && v !== ''));

/**
 * Combine URL detection with what the page says.
 * @param {{ url: string, html?: string, contentType?: string, contentLength?: number }} page
 * @returns {{ kind: string, meta: object, image?: string }}
 */
function analysePage({ url, html = '', contentType = '', contentLength = null }) {
  const guess = detectFromUrl(url);
  let { kind } = guess;
  let meta = { ...guess.meta };
  let image;

  if (contentType.includes('application/pdf')) {
    return { kind: 'pdf', meta: compact({ sizeBytes: contentLength }) };
  }
  if (!html) return { kind, meta: compact(meta) };

  const $ = cheerio.load(html);
  const ld = jsonLd($);

  if (kind === 'youtube') {
    const seconds = Number(/"lengthSeconds":"(\d+)"/.exec(html)?.[1])
      || isoDurationToSeconds($('meta[itemprop="duration"]').attr('content'))
      || isoDurationToSeconds(ld.find((n) => typeIs(n, 'VideoObject'))?.duration);
    const channel = $('span[itemprop="author"] link[itemprop="name"]').attr('content')
      || /"ownerChannelName":"([^"]+)"/.exec(html)?.[1]
      || /"author":"([^"]+)"/.exec(html)?.[1];
    meta = { ...meta, duration: seconds || null, channel: channel || null };
    if (meta.videoId) image = `https://i.ytimg.com/vi/${meta.videoId}/hqdefault.jpg`;
  } else if (kind === 'job' || ld.some((n) => typeIs(n, 'JobPosting'))) {
    kind = 'job';
    meta = { ...meta, ...jobFromJsonLd(ld) };
  } else if (kind === 'problem') {
    // difficulty is filled from the LeetCode API in fetchExtras; other sites rarely expose it
  } else if (kind === 'website' || kind === 'article') {
    const ogType = $('meta[property="og:type"]').attr('content') || '';
    const articleLd = ld.find((n) => typeIs(n, 'Article', 'BlogPosting', 'NewsArticle', 'TechArticle'));
    const { words, minutes } = readingMinutes($);
    if (kind === 'article' || ogType === 'article' || articleLd || ($('article').length && words > 350)) {
      kind = 'article';
      const author = articleLd?.author;
      meta = {
        ...meta,
        readMinutes: minutes,
        author: (Array.isArray(author) ? author[0]?.name : author?.name || (typeof author === 'string' ? author : null)) || null,
      };
    }
  }

  return { kind, meta: compact(meta), image };
}

// ---------------------------------------------------------------------------
// 3. Public APIs for extra facts (best effort — never throws)
// ---------------------------------------------------------------------------

async function githubRepo({ owner, repo }) {
  const headers = { Accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await safeFetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, { headers, timeoutMs: 6000 });
  if (res.status !== 200) return {};
  const r = JSON.parse(res.body);
  return compact({
    stars: r.stargazers_count, forks: r.forks_count, language: r.language, archived: r.archived || undefined,
    description: r.description,
  });
}

async function leetcodeProblem({ slug }) {
  const query = 'query q($titleSlug: String!) { question(titleSlug: $titleSlug) { questionFrontendId title difficulty topicTags { name } } }';
  const res = await safeFetch('https://leetcode.com/graphql', {
    method: 'POST',
    timeoutMs: 6000,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', Referer: `https://leetcode.com/problems/${slug}/` },
    body: JSON.stringify({ query, variables: { titleSlug: slug } }),
  });
  if (res.status !== 200) return {};
  const q = JSON.parse(res.body)?.data?.question;
  if (!q) return {};
  return compact({
    number: Number(q.questionFrontendId) || undefined,
    difficulty: q.difficulty,
    topics: q.topicTags?.map((t) => t.name).slice(0, 4),
    title: q.questionFrontendId && q.title ? `${q.questionFrontendId}. ${q.title}` : undefined,
  });
}

/** Adds API facts for GitHub repos and LeetCode problems. Returns { meta, title?, description? }. */
async function fetchExtras(kind, meta) {
  try {
    if (kind === 'github' && meta.owner && meta.repo) {
      const { description, ...rest } = await githubRepo(meta);
      return { meta: { ...meta, ...rest }, description };
    }
    if (kind === 'problem' && meta.platform === 'LeetCode' && meta.slug) {
      const { title, ...rest } = await leetcodeProblem(meta);
      return { meta: { ...meta, ...rest }, title };
    }
  } catch { /* best effort */ }
  return { meta };
}

module.exports = { KINDS, detectFromUrl, analysePage, fetchExtras, isoDurationToSeconds, readingMinutes };
