// Integration tests: real Express app + real PostgreSQL (linkvault_test database).
// Metadata fetching is mocked so tests don't depend on the internet.
jest.mock('../src/services/metadata', () => {
  const { detectFromUrl } = jest.requireActual('../src/services/linkTypes');
  return {
    fetchMetadata: jest.fn(async (url) => ({
      title: `Title of ${new URL(url).hostname}`,
      description: 'Mock description about javascript frameworks',
      favicon: `${new URL(url).origin}/favicon.ico`,
      image: null,
      status: 'ok',
      ...detectFromUrl(url),
    })),
  };
});

const request = require('supertest');
const app = require('../src/app');
const db = require('../src/db');
const migrate = require('../src/db/migrate');

let tokens;
let auth;

async function register(email = 'asha@example.com') {
  const res = await request(app).post('/api/auth/register').send({ name: 'Asha', email, password: 'supersecret1' });
  return res.body;
}

beforeAll(async () => {
  await migrate();
});

beforeEach(async () => {
  await db.query('TRUNCATE users, refresh_tokens, folders, links, tags, link_tags RESTART IDENTITY CASCADE');
  tokens = await register();
  auth = { Authorization: `Bearer ${tokens.accessToken}` };
});

afterAll(async () => {
  await db.pool.end();
});

describe('auth', () => {
  test('register returns tokens and hides the password hash', () => {
    expect(tokens.accessToken).toBeDefined();
    expect(tokens.refreshToken).toBeDefined();
    expect(tokens.user).toEqual(expect.objectContaining({ email: 'asha@example.com', name: 'Asha' }));
    expect(tokens.user.password_hash).toBeUndefined();
  });

  test('rejects duplicate email and weak password', async () => {
    const dup = await request(app).post('/api/auth/register').send({ name: 'A', email: 'ASHA@example.com', password: 'supersecret1' });
    expect(dup.status).toBe(409);
    const weak = await request(app).post('/api/auth/register').send({ name: 'B', email: 'b@example.com', password: 'short' });
    expect(weak.status).toBe(400);
    expect(weak.body.details[0].path).toBe('password');
  });

  test('login works with correct password only', async () => {
    const bad = await request(app).post('/api/auth/login').send({ email: 'asha@example.com', password: 'wrongpassword' });
    expect(bad.status).toBe(401);
    const ok = await request(app).post('/api/auth/login').send({ email: 'asha@example.com', password: 'supersecret1' });
    expect(ok.status).toBe(200);
    expect(ok.body.accessToken).toBeDefined();
  });

  test('refresh token rotates and the old one cannot be reused', async () => {
    const first = await request(app).post('/api/auth/refresh').send({ refreshToken: tokens.refreshToken });
    expect(first.status).toBe(200);
    expect(first.body.refreshToken).not.toBe(tokens.refreshToken);
    const reuse = await request(app).post('/api/auth/refresh').send({ refreshToken: tokens.refreshToken });
    expect(reuse.status).toBe(401);
  });

  test('protected routes require a valid token', async () => {
    expect((await request(app).get('/api/links')).status).toBe(401);
    expect((await request(app).get('/api/links').set('Authorization', 'Bearer nope')).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set(auth)).body.user.email).toBe('asha@example.com');
  });
});

describe('links', () => {
  test('creates a link with fetched metadata and tags', async () => {
    const res = await request(app).post('/api/links').set(auth)
      .send({ url: 'expressjs.com/en/guide?utm_source=twitter', tags: ['Node JS', 'backend'], notes: 'read later' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      url: 'https://expressjs.com/en/guide?utm_source=twitter',
      title: 'Title of expressjs.com',
      status: 'ok',
      notes: 'read later',
      tags: ['backend', 'node-js'],
    });
  });

  test('detects duplicates after normalization', async () => {
    const first = await request(app).post('/api/links').set(auth).send({ url: 'https://www.example.com/a/' });
    const dup = await request(app).post('/api/links').set(auth).send({ url: 'https://example.com/a?utm_medium=x' });
    expect(dup.status).toBe(409);
    expect(dup.body.details.existingId).toBe(first.body.id);
  });

  test('rejects invalid URLs', async () => {
    const res = await request(app).post('/api/links').set(auth).send({ url: 'javascript:alert(1)' });
    expect(res.status).toBe(400);
  });

  test('users cannot see or modify each other\'s links', async () => {
    const link = (await request(app).post('/api/links').set(auth).send({ url: 'https://private.com' })).body;
    const other = await register('ravi@example.com');
    const otherAuth = { Authorization: `Bearer ${other.accessToken}` };

    expect((await request(app).get(`/api/links/${link.id}`).set(otherAuth)).status).toBe(404);
    expect((await request(app).patch(`/api/links/${link.id}`).set(otherAuth).send({ title: 'hacked' })).status).toBe(404);
    expect((await request(app).delete(`/api/links/${link.id}`).set(otherAuth)).status).toBe(404);
    expect((await request(app).get('/api/links').set(otherAuth)).body.pagination.total).toBe(0);
  });

  test('update, favorite, archive and delete', async () => {
    const { body: link } = await request(app).post('/api/links').set(auth).send({ url: 'https://a.com' });

    const upd = await request(app).patch(`/api/links/${link.id}`).set(auth)
      .send({ title: 'New title', isFavorite: true, tags: ['one'] });
    expect(upd.body).toMatchObject({ title: 'New title', isFavorite: true, tags: ['one'] });

    await request(app).patch(`/api/links/${link.id}`).set(auth).send({ isArchived: true });
    expect((await request(app).get('/api/links').set(auth)).body.data).toHaveLength(0);
    expect((await request(app).get('/api/links?archived=true').set(auth)).body.data).toHaveLength(1);

    expect((await request(app).delete(`/api/links/${link.id}`).set(auth)).status).toBe(204);
    expect((await request(app).get(`/api/links/${link.id}`).set(auth)).status).toBe(404);
  });

  test('search, tag filter, folder filter and pagination', async () => {
    const { body: folder } = await request(app).post('/api/folders').set(auth).send({ name: 'Reading' });
    await request(app).post('/api/links').set(auth).send({ url: 'https://postgres.org', title: 'PostgreSQL indexing guide', tags: ['db'], folderId: folder.id });
    await request(app).post('/api/links').set(auth).send({ url: 'https://react.dev', title: 'React docs', tags: ['frontend'] });
    await request(app).post('/api/links').set(auth).send({ url: 'https://vuejs.org', title: 'Vue docs', tags: ['frontend'] });

    const search = await request(app).get('/api/links?search=indexing').set(auth);
    expect(search.body.data.map((l) => l.title)).toEqual(['PostgreSQL indexing guide']);

    const byTag = await request(app).get('/api/links?tag=frontend').set(auth);
    expect(byTag.body.pagination.total).toBe(2);

    const byFolder = await request(app).get(`/api/links?folderId=${folder.id}`).set(auth);
    expect(byFolder.body.data[0].folderName).toBe('Reading');

    const unfiled = await request(app).get('/api/links?folderId=none').set(auth);
    expect(unfiled.body.pagination.total).toBe(2);

    const page = await request(app).get('/api/links?limit=2&page=2&sort=title').set(auth);
    expect(page.body.pagination).toMatchObject({ page: 2, totalPages: 2, total: 3 });
    expect(page.body.data[0].title).toBe('Vue docs');
  });

  test('bulk actions', async () => {
    const ids = [];
    for (const u of ['https://1.com', 'https://2.com', 'https://3.com']) {
      ids.push((await request(app).post('/api/links').set(auth).send({ url: u })).body.id);
    }
    const tagRes = await request(app).post('/api/links/bulk').set(auth).send({ ids, action: 'addTags', tags: ['batch'] });
    expect(tagRes.body.affected).toBe(3);
    const fav = await request(app).post('/api/links/bulk').set(auth).send({ ids: ids.slice(0, 2), action: 'favorite' });
    expect(fav.body.affected).toBe(2);
    expect((await request(app).get('/api/links?favorite=true&tag=batch').set(auth)).body.pagination.total).toBe(2);
    await request(app).post('/api/links/bulk').set(auth).send({ ids, action: 'delete' });
    expect((await request(app).get('/api/links').set(auth)).body.pagination.total).toBe(0);
  });

  test('click tracking and stats', async () => {
    const { body: link } = await request(app).post('/api/links').set(auth).send({ url: 'https://popular.com' });
    await request(app).post(`/api/links/${link.id}/click`).set(auth);
    await request(app).post(`/api/links/${link.id}/click`).set(auth);
    const stats = await request(app).get('/api/links/stats').set(auth);
    expect(stats.body).toMatchObject({ total: 1, addedThisWeek: 1 });
    expect(stats.body.mostOpened[0]).toMatchObject({ id: link.id, clickCount: 2 });
  });
});

describe('folders, tags and public sharing', () => {
  test('deleting a folder keeps its links as unfiled', async () => {
    const { body: folder } = await request(app).post('/api/folders').set(auth).send({ name: 'Temp' });
    const { body: link } = await request(app).post('/api/links').set(auth).send({ url: 'https://keep.com', folderId: folder.id });
    await request(app).delete(`/api/folders/${folder.id}`).set(auth);
    const after = await request(app).get(`/api/links/${link.id}`).set(auth);
    expect(after.body.folderId).toBeNull();
  });

  test('cannot put a link into someone else\'s folder', async () => {
    const other = await register('ravi@example.com');
    const { body: theirFolder } = await request(app).post('/api/folders')
      .set({ Authorization: `Bearer ${other.accessToken}` }).send({ name: 'Theirs' });
    const res = await request(app).post('/api/links').set(auth).send({ url: 'https://x.com', folderId: theirFolder.id });
    expect(res.status).toBe(400);
  });

  test('public collection is viewable without login and hides private data', async () => {
    const { body: folder } = await request(app).post('/api/folders').set(auth).send({ name: 'Best of JS' });
    await request(app).post('/api/links').set(auth).send({ url: 'https://js.org', folderId: folder.id, notes: 'secret note' });

    const shared = await request(app).patch(`/api/folders/${folder.id}`).set(auth).send({ isPublic: true });
    expect(shared.body.publicUrl).toMatch(/^\/c\/[\w-]{10}$/);

    const pub = await request(app).get(`/api/public/collections/${shared.body.slug}`);
    expect(pub.status).toBe(200);
    expect(pub.body).toMatchObject({ name: 'Best of JS', owner: 'Asha' });
    expect(pub.body.links).toHaveLength(1);
    expect(pub.body.links[0].notes).toBeUndefined();

    await request(app).patch(`/api/folders/${folder.id}`).set(auth).send({ isPublic: false });
    expect((await request(app).get(`/api/public/collections/${shared.body.slug}`)).status).toBe(404);
  });

  test('tags list with counts, rename and delete', async () => {
    await request(app).post('/api/links').set(auth).send({ url: 'https://a.com', tags: ['js', 'web'] });
    await request(app).post('/api/links').set(auth).send({ url: 'https://b.com', tags: ['js'] });
    const { body: tags } = await request(app).get('/api/tags').set(auth);
    expect(tags[0]).toMatchObject({ name: 'js', linkCount: 2 });

    const renamed = await request(app).patch(`/api/tags/${tags[0].id}`).set(auth).send({ name: 'JavaScript' });
    expect(renamed.body.name).toBe('javascript');
    await request(app).delete(`/api/tags/${tags[0].id}`).set(auth);
    expect((await request(app).get('/api/links?tag=javascript').set(auth)).body.pagination.total).toBe(0);
  });
});

describe('import / export', () => {
  const bookmarks = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<DL><p>
  <DT><H3>Learning</H3>
  <DL><p>
    <DT><A HREF="https://developer.mozilla.org/" ADD_DATE="1700000000">MDN</A>
    <DT><A HREF="https://www.developer.mozilla.org">MDN duplicate</A>
  </DL><p>
  <DT><A HREF="https://news.ycombinator.com/">Hacker News</A>
</DL><p>`;

  test('imports browser bookmarks with folders and skips duplicates', async () => {
    const res = await request(app).post('/api/transfer/import').set(auth)
      .attach('file', Buffer.from(bookmarks), 'bookmarks.html');
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ found: 3, imported: 2, skipped: 1, foldersCreated: 1 });

    const { body: folders } = await request(app).get('/api/folders').set(auth);
    expect(folders[0]).toMatchObject({ name: 'Learning', linkCount: 1 });
  });

  test('exports JSON, CSV and HTML', async () => {
    await request(app).post('/api/links').set(auth).send({ url: 'https://a.com', title: '=HYPERLINK("evil")', tags: ['x'] });

    const json = await request(app).get('/api/transfer/export?format=json').set(auth);
    expect(json.body.count).toBe(1);

    const csv = await request(app).get('/api/transfer/export?format=csv').set(auth);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text).toContain(`"'=HYPERLINK(""evil"")"`); // formula injection neutralized

    const html = await request(app).get('/api/transfer/export?format=html').set(auth);
    expect(html.text).toContain('NETSCAPE-Bookmark-file-1');
  });
});

test('health check', async () => {
  const res = await request(app).get('/api/health');
  expect(res.body.status).toBe('ok');
});

describe('smart types and progress', () => {
  test('saved links get a type from the URL', async () => {
    const yt = await request(app).post('/api/links').set(auth).send({ url: 'https://youtu.be/abc123XYZ' });
    expect(yt.body).toMatchObject({ kind: 'youtube', meta: { videoId: 'abc123XYZ' }, progress: 'todo', doneAt: null });
    const lc = await request(app).post('/api/links').set(auth).send({ url: 'https://leetcode.com/problems/two-sum/' });
    expect(lc.body).toMatchObject({ kind: 'problem', meta: { platform: 'LeetCode', slug: 'two-sum' } });
  });

  test('marking done records when, and undoing clears it', async () => {
    const { body: link } = await request(app).post('/api/links').set(auth).send({ url: 'https://a.com' });
    const done = await request(app).patch(`/api/links/${link.id}`).set(auth).send({ progress: 'done' });
    expect(done.body.progress).toBe('done');
    expect(done.body.doneAt).not.toBeNull();
    const back = await request(app).patch(`/api/links/${link.id}`).set(auth).send({ progress: 'doing' });
    expect(back.body).toMatchObject({ progress: 'doing', doneAt: null });
    const bad = await request(app).patch(`/api/links/${link.id}`).set(auth).send({ progress: 'finished' });
    expect(bad.status).toBe(400);
  });

  test('filter by type and progress, with counts in stats', async () => {
    const ids = [];
    for (const url of ['https://youtu.be/v1', 'https://youtu.be/v2', 'https://github.com/a/b', 'https://x.com/post']) {
      ids.push((await request(app).post('/api/links').set(auth).send({ url })).body.id);
    }
    await request(app).post('/api/links/bulk').set(auth).send({ ids: [ids[0], ids[2]], action: 'markDone' });

    const videos = await request(app).get('/api/links?kind=youtube').set(auth);
    expect(videos.body.pagination.total).toBe(2);
    const doneVideos = await request(app).get('/api/links?kind=youtube&progress=done').set(auth);
    expect(doneVideos.body.data.map((l) => l.id)).toEqual([ids[0]]);
    const todo = await request(app).get('/api/links?progress=todo').set(auth);
    expect(todo.body.pagination.total).toBe(2);

    const { body: stats } = await request(app).get('/api/links/stats').set(auth);
    expect(stats).toMatchObject({ todo: 2, doing: 0, done: 2, doneThisWeek: 2 });
    expect(stats.kinds).toEqual({ youtube: 2, github: 1, website: 1 });

    expect((await request(app).get('/api/links?kind=spaceship').set(auth)).status).toBe(400);
  });

  test('imported bookmarks get their type straight away', async () => {
    const html = '<DL><p><DT><A HREF="https://www.youtube.com/watch?v=zzz">Lecture</A><DT><A HREF="https://github.com/x/y">Repo</A></DL>';
    await request(app).post('/api/transfer/import').set(auth).attach('file', Buffer.from(html), 'b.html');
    const { body } = await request(app).get('/api/links?sort=title').set(auth);
    expect(body.data.map((l) => l.kind)).toEqual(['youtube', 'github']);
  });
});

test('folders can have an emoji, which links show too', async () => {
  const { body: folder } = await request(app).post('/api/folders').set(auth).send({ name: 'Job prep', color: 'orange', emoji: '💼' });
  expect(folder).toMatchObject({ name: 'Job prep', color: 'orange', emoji: '💼' });
  const { body: link } = await request(app).post('/api/links').set(auth).send({ url: 'https://a.com', folderId: folder.id });
  expect(link.folderEmoji).toBe('💼');
  const changed = await request(app).patch(`/api/folders/${folder.id}`).set(auth).send({ emoji: '🇮🇳' });
  expect(changed.body.emoji).toBe('🇮🇳');
  const cleared = await request(app).patch(`/api/folders/${folder.id}`).set(auth).send({ emoji: '' });
  expect(cleared.body.emoji).toBeNull();
  const bad = await request(app).patch(`/api/folders/${folder.id}`).set(auth).send({ emoji: '<script>' });
  expect(bad.status).toBe(400);
});

describe('Today, Inbox, reminders and progress', () => {
  const save = (body) => request(app).post('/api/links').set(auth).send(body).then((r) => r.body);

  test('Up next puts due reminders first, then in progress, then newest to do', async () => {
    const a = await save({ url: 'https://a.com' });
    const b = await save({ url: 'https://b.com', progress: 'doing' });
    const c = await save({ url: 'https://c.com' });
    let { body } = await request(app).get('/api/links/today?tz=Asia/Kolkata').set(auth);
    expect(body.upNext.id).toBe(b.id);
    expect(body.upNext.reason).toBe('doing');
    expect(body.next.map((l) => l.id)).toEqual([c.id, a.id]);
    expect(body.openCount).toBe(3);

    // a reminder in the past jumps to the top
    await request(app).patch(`/api/links/${a.id}`).set(auth).send({ remindAt: new Date(Date.now() - 60_000).toISOString() });
    ({ body } = await request(app).get('/api/links/today').set(auth));
    expect(body.upNext).toMatchObject({ id: a.id, reason: 'reminder' });

    // a reminder in the future hides the link until then
    await request(app).patch(`/api/links/${c.id}`).set(auth).send({ remindAt: new Date(Date.now() + 86_400_000).toISOString() });
    ({ body } = await request(app).get('/api/links/today').set(auth));
    expect([body.upNext.id, ...body.next.map((l) => l.id)]).not.toContain(c.id);
    expect(body.openCount).toBe(2);

    // finishing a link clears its reminder
    const done = await request(app).patch(`/api/links/${a.id}`).set(auth).send({ progress: 'done' });
    expect(done.body.remindAt).toBeNull();
  });

  test('shared links without a folder wait in the Inbox until filed', async () => {
    const link = await save({ url: 'https://share.com', inbox: true });
    const filed = await save({ url: 'https://filed.com', inbox: true, folderId: (await request(app).post('/api/folders').set(auth).send({ name: 'F' })).body.id });
    expect(link.inbox).toBe(true);
    expect(filed.inbox).toBe(false);
    const { body: list } = await request(app).get('/api/links?inbox=true').set(auth);
    expect(list.data.map((l) => l.id)).toEqual([link.id]);
    const { body: stats } = await request(app).get('/api/links/stats').set(auth);
    expect(stats.inbox).toBe(1);
    const moved = await request(app).patch(`/api/links/${link.id}`).set(auth).send({ folderId: filed.folderId });
    expect(moved.body.inbox).toBe(false);
    const again = await save({ url: 'https://keep.com', inbox: true });
    await request(app).post('/api/links/bulk').set(auth).send({ ids: [again.id], action: 'keep' });
    expect((await request(app).get(`/api/links/${again.id}`).set(auth)).body.inbox).toBe(false);
  });

  test('weekly goal can be changed and progress counts this week and the streak', async () => {
    const goal = await request(app).patch('/api/auth/me').set(auth).send({ weeklyGoal: 8 });
    expect(goal.body.user.weeklyGoal).toBe(8);
    expect((await request(app).patch('/api/auth/me').set(auth).send({ weeklyGoal: 0 })).status).toBe(400);

    const a = await save({ url: 'https://a.com', progress: 'done' });
    const b = await save({ url: 'https://b.com' });
    // finished yesterday and the day before too
    await db.query("UPDATE links SET progress = 'done', done_at = NOW() - INTERVAL '1 day' WHERE id = $1", [b.id]);
    const c = await save({ url: 'https://c.com' });
    await db.query("UPDATE links SET progress = 'done', done_at = NOW() - INTERVAL '2 days' WHERE id = $1", [c.id]);

    const { body } = await request(app).get('/api/links/progress?tz=UTC').set(auth);
    expect(body).toMatchObject({ weeklyGoal: 8, doneToday: 1, streak: 3, bestStreak: 3, done: 3, todo: 0 });
    expect(Object.values(body.activity).reduce((s, n) => s + n, 0)).toBe(3);
    expect(a.progress).toBe('done');
  });
});

describe('streak maths', () => {
  const { streaks } = require('../src/services/today');
  test('alive through today, broken by a gap, best kept', () => {
    expect(streaks(['2026-12-17', '2026-12-18'], '2026-12-19')).toEqual({ current: 2, best: 2 });
    expect(streaks(['2026-12-19', '2026-12-18'], '2026-12-19').current).toBe(2);
    expect(streaks(['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-17'], '2026-12-19')).toEqual({ current: 0, best: 3 });
    expect(streaks([], '2026-12-19')).toEqual({ current: 0, best: 0 });
  });
});

describe('Share and Explore', () => {
  async function other(email = 'ravi@example.com', name = 'Ravi Kumar') {
    const res = await request(app).post('/api/auth/register').send({ name, email, password: 'supersecret1' });
    return { Authorization: `Bearer ${res.body.accessToken}` };
  }
  async function sharedFolder({ listed = true } = {}) {
    const { body: folder } = await request(app).post('/api/folders').set(auth).send({ name: 'DSA sheet', emoji: '🧩', color: 'violet' });
    await request(app).post('/api/links').set(auth).send({ url: 'https://leetcode.com/problems/two-sum/', folderId: folder.id, tags: ['arrays'], notes: 'private' });
    await request(app).post('/api/links').set(auth).send({ url: 'https://neetcode.io/roadmap', folderId: folder.id });
    const { body } = await request(app).patch(`/api/folders/${folder.id}`).set(auth)
      .send({ isPublic: true, isListed: listed, description: 'Start here' });
    return body;
  }

  test('Explore shows only collections listed by their owner, with a short owner name', async () => {
    await db.query("UPDATE users SET name = 'Asha Verma'");
    const listed = await sharedFolder();
    expect(listed).toMatchObject({ isPublic: true, isListed: true, description: 'Start here' });
    const { body: hidden } = await request(app).post('/api/folders').set(auth).send({ name: 'Link only' });
    await request(app).post('/api/links').set(auth).send({ url: 'https://a.com', folderId: hidden.id });
    await request(app).patch(`/api/folders/${hidden.id}`).set(auth).send({ isPublic: true });

    const { body } = await request(app).get('/api/public/explore');
    expect(body.data.map((c) => c.name)).toEqual(['DSA sheet']);
    expect(body.data[0]).toMatchObject({ owner: 'Asha V.', linkCount: 2, emoji: '🧩', kinds: { problem: 1, website: 1 } });
    expect(body.data[0].covers).toHaveLength(2);
    expect((await request(app).get('/api/public/explore?search=arrays')).body.data).toHaveLength(1);
    expect((await request(app).get('/api/public/explore?search=zzz')).body.data).toHaveLength(0);

    // making it private takes it off Explore too
    const priv = await request(app).patch(`/api/folders/${listed.id}`).set(auth).send({ isPublic: false });
    expect(priv.body.isListed).toBe(false);
    expect((await request(app).get('/api/public/explore')).body.data).toHaveLength(0);
  });

  test('copy to my vault: new folder, tags kept, notes and progress not copied, duplicates skipped', async () => {
    const shared = await sharedFolder();
    const ravi = await other();
    await request(app).post('/api/links').set(ravi).send({ url: 'https://neetcode.io/roadmap' });
    await request(app).post('/api/folders').set(ravi).send({ name: 'DSA sheet' });

    const before = await request(app).get(`/api/public/collections/${shared.slug}`).set(ravi);
    expect(before.body.mine).toBe(false);
    expect(before.body.links.find((l) => l.url.includes('neetcode')).saved).toBe(true);

    const res = await request(app).post(`/api/collections/${shared.slug}/copy`).set(ravi);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ added: 1, skipped: 1, folder: { name: 'DSA sheet (2)', emoji: '🧩' } });

    const { body: links } = await request(app).get(`/api/links?folderId=${res.body.folder.id}`).set(ravi);
    expect(links.data).toHaveLength(1);
    expect(links.data[0]).toMatchObject({ kind: 'problem', tags: ['arrays'], notes: null, progress: 'todo' });

    const pub = await request(app).get(`/api/public/collections/${shared.slug}`);
    expect(pub.body.copyCount).toBe(1);
    expect(pub.body.viewCount).toBeGreaterThanOrEqual(2);

    // you can't copy your own collection; private ones can't be copied
    expect((await request(app).post(`/api/collections/${shared.slug}/copy`).set(auth)).status).toBe(400);
    await request(app).patch(`/api/folders/${shared.id}`).set(auth).send({ isPublic: false });
    expect((await request(app).post(`/api/collections/${shared.slug}/copy`).set(ravi)).status).toBe(404);
  });

  test('the owner sees their own page as theirs and their views are not counted', async () => {
    const shared = await sharedFolder({ listed: false });
    const { body } = await request(app).get(`/api/public/collections/${shared.slug}`).set(auth);
    expect(body).toMatchObject({ mine: true, viewCount: 0, listed: false });
  });

  test('starter collections for Explore can be seeded twice without duplicates', async () => {
    const { seedExplore, COLLECTIONS } = require('../src/db/seedExplore');
    expect(await seedExplore()).toBe(COLLECTIONS.length);
    expect(await seedExplore()).toBe(0);
    const { body } = await request(app).get('/api/public/explore?sort=new');
    expect(body.data).toHaveLength(COLLECTIONS.length);
    const login = await request(app).post('/api/auth/login').send({ email: 'picks@linkvault.local', password: '' });
    expect(login.status).not.toBe(200);
  });
});
