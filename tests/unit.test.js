const { normalizeUrl, parseHttpUrl } = require('../src/utils/normalizeUrl');
const { isPrivateIP, safeFetch } = require('../src/services/safeFetch');
const { parseMetadata, classifyStatus } = require('../src/services/metadata');
const { parseBookmarksHtml, buildBookmarksHtml } = require('../src/services/bookmarks');
const { cleanTagNames } = require('../src/services/tags');

describe('normalizeUrl', () => {
  test('removes tracking params, www, hash and trailing slash', () => {
    expect(normalizeUrl('https://www.Example.com/post/?utm_source=x&b=2&a=1#top'))
      .toBe('https://example.com/post?a=1&b=2');
  });
  test('treats equivalent URLs as the same', () => {
    expect(normalizeUrl('https://example.com/')).toBe(normalizeUrl('https://www.example.com'));
    expect(normalizeUrl('https://example.com:443/a')).toBe('https://example.com/a');
  });
});

describe('parseHttpUrl', () => {
  test('adds https:// when missing', () => {
    expect(parseHttpUrl('github.com/foo')).toBe('https://github.com/foo');
  });
  test('rejects non-http schemes and garbage', () => {
    expect(parseHttpUrl('javascript:alert(1)')).toBeNull();
    expect(parseHttpUrl('ftp://example.com')).toBeNull();
    expect(parseHttpUrl('not a url')).toBeNull();
  });
});

describe('SSRF protection', () => {
  test.each(['127.0.0.1', '10.0.0.5', '192.168.1.1', '172.20.0.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:127.0.0.1'])(
    '%s is private', (ip) => expect(isPrivateIP(ip)).toBe(true),
  );
  test.each(['8.8.8.8', '140.82.112.3', '2606:4700::1111'])('%s is public', (ip) => expect(isPrivateIP(ip)).toBe(false));

  test('safeFetch refuses loopback and metadata addresses', async () => {
    await expect(safeFetch('http://127.0.0.1:5432')).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });
    await expect(safeFetch('http://169.254.169.254/latest/meta-data')).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });
    await expect(safeFetch('http://localhost:4000')).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });
  });
});

describe('parseMetadata', () => {
  test('prefers Open Graph tags and resolves relative URLs', () => {
    const html = `<html><head>
      <title>Plain title</title>
      <meta property="og:title" content="OG Title">
      <meta name="description" content="  A   description ">
      <meta property="og:image" content="/img/cover.png">
      <link rel="icon" href="/fav.png">
    </head></html>`;
    expect(parseMetadata(html, 'https://site.com/page')).toEqual({
      title: 'OG Title',
      description: 'A description',
      image: 'https://site.com/img/cover.png',
      favicon: 'https://site.com/fav.png',
    });
  });
  test('falls back to <title> and /favicon.ico', () => {
    const meta = parseMetadata('<title>Hello</title>', 'https://a.com/x');
    expect(meta.title).toBe('Hello');
    expect(meta.favicon).toBe('https://a.com/favicon.ico');
  });
});

describe('bookmarks import/export', () => {
  const chromeExport = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<TITLE>Bookmarks</TITLE><H1>Bookmarks</H1>
<DL><p>
  <DT><H3>Bookmarks bar</H3>
  <DL><p>
    <DT><A HREF="https://nodejs.org/" ADD_DATE="1700000000">Node.js</A>
    <DT><H3>Dev</H3>
    <DL><p>
      <DT><A HREF="https://expressjs.com/">Express</A>
      <DT><A HREF="javascript:void(0)">Bookmarklet</A>
    </DL><p>
  </DL><p>
</DL><p>`;

  test('parses links with their folder and skips non-http links', () => {
    const items = parseBookmarksHtml(chromeExport);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ url: 'https://nodejs.org/', title: 'Node.js', folder: null });
    expect(items[0].addedAt.toISOString()).toBe('2023-11-14T22:13:20.000Z');
    expect(items[1]).toMatchObject({ url: 'https://expressjs.com/', title: 'Express', folder: 'Dev' });
  });

  test('export can be re-imported (round trip)', () => {
    const html = buildBookmarksHtml([
      { url: 'https://a.com', title: 'A <b>', folderName: 'Reading', tags: ['x'], createdAt: new Date() },
      { url: 'https://b.com', title: 'B', folderName: null, tags: [], createdAt: new Date() },
    ]);
    expect(html).toContain('A &lt;b&gt;');
    const parsed = parseBookmarksHtml(html);
    expect(parsed.map((p) => [p.url, p.folder])).toEqual([['https://a.com', 'Reading'], ['https://b.com', null]]);
  });
});

test('cleanTagNames lowercases, hyphenates and dedupes', () => {
  expect(cleanTagNames([' Node JS ', 'node-js', 'API', '', 'api'])).toEqual(['node-js', 'api']);
});

test('classifyStatus: bot-protection answers are not broken links', () => {
  expect(classifyStatus(200)).toBe('ok');
  expect(classifyStatus(403)).toBe('ok');   // Cloudflare challenge
  expect(classifyStatus(429)).toBe('ok');   // rate limited
  expect(classifyStatus(404)).toBe('broken');
  expect(classifyStatus(410)).toBe('broken');
  expect(classifyStatus(500)).toBe('broken');
});
