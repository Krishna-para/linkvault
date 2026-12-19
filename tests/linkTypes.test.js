// Smart link types: page parsing and the GitHub / LeetCode API extras (network is mocked).
jest.mock('../src/services/safeFetch', () => ({ safeFetch: jest.fn() }));
const { safeFetch } = require('../src/services/safeFetch');
const { analysePage, fetchExtras, detectFromUrl } = require('../src/services/linkTypes');

describe('detectFromUrl', () => {
  test.each([
    ['https://youtu.be/dQw4w9WgXcQ', 'youtube'],
    ['https://www.youtube.com/shorts/abc', 'youtube'],
    ['https://leetcode.com/problems/two-sum/description/', 'problem'],
    ['https://codeforces.com/problemset/problem/4/A', 'problem'],
    ['https://github.com/expressjs/express', 'github'],
    ['https://github.com/topics/react', 'website'],
    ['https://www.linkedin.com/jobs/view/3912345678/', 'job'],
    ['https://internshala.com/internship/detail/web-dev-123', 'job'],
    ['https://arxiv.org/pdf/1706.03762.pdf', 'pdf'],
    ['https://medium.com/@me/my-post-1a2b', 'article'],
    ['https://react.dev/learn', 'website'],
    ['not a url', 'website'],
  ])('%s → %s', (url, kind) => expect(detectFromUrl(url).kind).toBe(kind));
});

describe('analysePage', () => {
  test('YouTube: duration, channel and thumbnail', () => {
    const html = `<html><head><meta property="og:title" content="Docker in one shot"></head><body>
      <span itemprop="author"><link itemprop="name" content="Apna College"></span>
      <meta itemprop="duration" content="PT1H2M3S">
      <script>var ytInitialPlayerResponse = {"videoDetails":{"lengthSeconds":"3723","ownerChannelName":"Apna College"}};</script>
    </body></html>`;
    const r = analysePage({ url: 'https://www.youtube.com/watch?v=abc123', html, contentType: 'text/html' });
    expect(r).toEqual({
      kind: 'youtube',
      meta: { videoId: 'abc123', duration: 3723, channel: 'Apna College' },
      image: 'https://i.ytimg.com/vi/abc123/hqdefault.jpg',
    });
  });

  test('job posting found through JSON-LD on any site', () => {
    const job = {
      '@context': 'https://schema.org', '@type': 'JobPosting', title: 'SDE Intern',
      hiringOrganization: { '@type': 'Organization', name: 'Razorpay' },
      jobLocation: { '@type': 'Place', address: { addressLocality: 'Bengaluru', addressRegion: 'KA' } },
      validThrough: '2027-01-31T23:59:00+05:30', employmentType: 'INTERN',
    };
    const html = `<script type="application/ld+json">${JSON.stringify(job)}</script>`;
    const r = analysePage({ url: 'https://careers.example.com/role/42', html, contentType: 'text/html' });
    expect(r.kind).toBe('job');
    expect(r.meta).toMatchObject({ company: 'Razorpay', role: 'SDE Intern', location: 'Bengaluru, KA', employmentType: 'INTERN' });
    expect(r.meta.deadline).toBe('2027-01-31T18:29:00.000Z');
  });

  test('article reading time from the real text, ignoring menus and code', () => {
    const words = Array.from({ length: 920 }, (_, i) => `word${i}`).join(' ');
    const html = `<meta property="og:type" content="article"><nav>${'menu '.repeat(500)}</nav>
      <article><h1>Indexes</h1><p>${words}</p><pre>${'code '.repeat(2000)}</pre></article>`;
    const r = analysePage({ url: 'https://blog.example.com/indexes', html, contentType: 'text/html' });
    expect(r.kind).toBe('article');
    expect(r.meta.readMinutes).toBe(4); // ~921 words / 230 per minute
  });

  test('a short homepage stays a plain website', () => {
    const r = analysePage({ url: 'https://example.com/', html: '<title>Hi</title><p>Hello</p>', contentType: 'text/html' });
    expect(r).toEqual({ kind: 'website', meta: {} });
  });

  test('PDF by content type, with its size', () => {
    const r = analysePage({ url: 'https://example.com/notes', contentType: 'application/pdf', contentLength: 2400000 });
    expect(r).toEqual({ kind: 'pdf', meta: { sizeBytes: 2400000 } });
  });
});

describe('fetchExtras', () => {
  beforeEach(() => safeFetch.mockReset());

  test('GitHub: stars, forks and language from the GitHub API', async () => {
    safeFetch.mockResolvedValue({
      status: 200,
      body: JSON.stringify({ stargazers_count: 65800, forks_count: 16100, language: 'JavaScript', description: 'Fast web framework', archived: false }),
    });
    const r = await fetchExtras('github', { owner: 'expressjs', repo: 'express' });
    expect(safeFetch.mock.calls[0][0]).toBe('https://api.github.com/repos/expressjs/express');
    expect(r).toEqual({
      meta: { owner: 'expressjs', repo: 'express', stars: 65800, forks: 16100, language: 'JavaScript' },
      description: 'Fast web framework',
    });
  });

  test('LeetCode: number, difficulty and topics from LeetCode GraphQL', async () => {
    safeFetch.mockResolvedValue({
      status: 200,
      body: JSON.stringify({ data: { question: { questionFrontendId: '1', title: 'Two Sum', difficulty: 'Easy', topicTags: [{ name: 'Array' }, { name: 'Hash Table' }] } } }),
    });
    const r = await fetchExtras('problem', { platform: 'LeetCode', slug: 'two-sum' });
    expect(JSON.parse(safeFetch.mock.calls[0][1].body).variables).toEqual({ titleSlug: 'two-sum' });
    expect(r).toEqual({
      meta: { platform: 'LeetCode', slug: 'two-sum', number: 1, difficulty: 'Easy', topics: ['Array', 'Hash Table'] },
      title: '1. Two Sum',
    });
  });

  test('API failures never break saving a link', async () => {
    safeFetch.mockRejectedValue(new Error('network down'));
    expect(await fetchExtras('github', { owner: 'a', repo: 'b' })).toEqual({ meta: { owner: 'a', repo: 'b' } });
    safeFetch.mockResolvedValue({ status: 403, body: '' });
    expect(await fetchExtras('problem', { platform: 'LeetCode', slug: 'x' })).toEqual({ meta: { platform: 'LeetCode', slug: 'x' } });
  });
});
