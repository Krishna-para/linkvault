// Email codes, password reset, phone sign-in (our codes and Firebase), blocking, and the admin panel.
const request = require('supertest');
const { generateKeyPair, SignJWT, exportJWK, createLocalJWKSet } = require('jose');
const app = require('../src/app');
const db = require('../src/db');
const migrate = require('../src/db/migrate');
const config = require('../src/config');
const { useKeysForTesting } = require('../src/services/firebase');
const { signUp, lastCode, outbox } = require('./helpers');

const bearer = (t) => ({ Authorization: `Bearer ${t.accessToken}` });

beforeAll(async () => { await migrate(); });
beforeEach(async () => {
  await db.query('TRUNCATE users, refresh_tokens, folders, links, tags, link_tags, otp_codes RESTART IDENTITY CASCADE');
  outbox.length = 0;
  config.phoneAuthProvider = 'console';
  config.adminEmails = [];
});
afterAll(async () => { await db.pool.end(); });

describe('email verification', () => {
  test('sign up sends a code; no login until it is entered', async () => {
    const reg = await request(app).post('/api/auth/register').send({ name: 'Asha', email: 'Asha@Example.com', password: 'supersecret1' });
    expect(reg.status).toBe(201);
    expect(reg.body).toEqual({ needsVerification: true, email: 'asha@example.com' });
    expect(reg.body.accessToken).toBeUndefined();
    expect(outbox.at(-1)).toMatchObject({ type: 'email', to: 'asha@example.com' });

    const login = await request(app).post('/api/auth/login').send({ email: 'asha@example.com', password: 'supersecret1' });
    expect(login.status).toBe(403);
    expect(login.body.code).toBe('EMAIL_NOT_VERIFIED');

    const wrong = await request(app).post('/api/auth/verify-email').send({ email: 'asha@example.com', code: '000000' === lastCode('asha@example.com') ? '111111' : '000000' });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error).toMatch(/4 tries left/);

    const ok = await request(app).post('/api/auth/verify-email').send({ email: 'asha@example.com', code: lastCode('asha@example.com') });
    expect(ok.status).toBe(200);
    expect(ok.body.user).toMatchObject({ email: 'asha@example.com', emailVerified: true, role: 'user' });
    expect(ok.body.accessToken).toBeDefined();

    // a code works only once
    const again = await request(app).post('/api/auth/verify-email').send({ email: 'asha@example.com', code: lastCode('asha@example.com') });
    expect(again.status).toBe(400);
  });

  test('codes stop working after too many wrong tries, and resending has a cooldown', async () => {
    await request(app).post('/api/auth/register').send({ name: 'A', email: 'a@x.com', password: 'supersecret1' });
    const code = lastCode('a@x.com');
    const bad = code === '123456' ? '654321' : '123456';
    for (let i = 0; i < config.otp.maxAttempts; i++) {
      await request(app).post('/api/auth/verify-email').send({ email: 'a@x.com', code: bad });
    }
    const locked = await request(app).post('/api/auth/verify-email').send({ email: 'a@x.com', code });
    expect(locked.body.error).toMatch(/Too many wrong tries/);

    const resend = await request(app).post('/api/auth/resend-code').send({ email: 'a@x.com' });
    expect(resend.status).toBe(429);
    expect(resend.body.retryAfter).toBeGreaterThan(0);
  });

  test('codes are stored hashed and expire', async () => {
    await request(app).post('/api/auth/register').send({ name: 'A', email: 'a@x.com', password: 'supersecret1' });
    const code = lastCode('a@x.com');
    const { rows: [row] } = await db.query('SELECT code_hash FROM otp_codes');
    expect(row.code_hash).not.toContain(code);
    await db.query("UPDATE otp_codes SET expires_at = NOW() - INTERVAL '1 minute'");
    const res = await request(app).post('/api/auth/verify-email').send({ email: 'a@x.com', code });
    expect(res.body.error).toMatch(/expired/);
  });

  test('an existing verified email cannot be registered again', async () => {
    await signUp(app);
    const dup = await request(app).post('/api/auth/register').send({ name: 'X', email: 'asha@example.com', password: 'supersecret1' });
    expect(dup.status).toBe(409);
  });
});

describe('forgot password', () => {
  test('reset with an emailed code, other devices signed out, old password stops working', async () => {
    const session = await signUp(app);
    const unknown = await request(app).post('/api/auth/forgot-password').send({ email: 'nobody@x.com' });
    expect(unknown.body).toEqual({ ok: true }); // same answer, so emails can't be guessed
    expect(outbox.filter((m) => m.to === 'nobody@x.com')).toHaveLength(0);

    await request(app).post('/api/auth/forgot-password').send({ email: 'asha@example.com' });
    const code = lastCode('asha@example.com');
    const res = await request(app).post('/api/auth/reset-password').send({ email: 'asha@example.com', code, password: 'brandnewpass1' });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();

    expect((await request(app).post('/api/auth/refresh').send({ refreshToken: session.refreshToken })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: 'asha@example.com', password: 'supersecret1' })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: 'asha@example.com', password: 'brandnewpass1' })).status).toBe(200);
  });

  test('change password needs the current one', async () => {
    const s = await signUp(app);
    const bad = await request(app).post('/api/auth/change-password').set(bearer(s)).send({ currentPassword: 'nope', newPassword: 'anotherpass1' });
    expect(bad.status).toBe(400);
    const ok = await request(app).post('/api/auth/change-password').set(bearer(s)).send({ currentPassword: 'supersecret1', newPassword: 'anotherpass1' });
    expect(ok.status).toBe(200);
  });
});

describe('phone sign-in', () => {
  test('console provider: code by SMS, new number asks for a name, then normal logins', async () => {
    const start = await request(app).post('/api/auth/phone/start').send({ phone: '98765 43210' });
    expect(start.body).toEqual({ ok: true, phone: '+919876543210' });
    expect(outbox.at(-1)).toMatchObject({ type: 'sms', to: '+919876543210' });

    const verify = await request(app).post('/api/auth/phone/verify').send({ phone: '+91 98765-43210', code: lastCode('+919876543210') });
    expect(verify.body.needsName).toBe(true);
    const done = await request(app).post('/api/auth/phone/complete').send({ signupToken: verify.body.signupToken, name: 'Ravi' });
    expect(done.status).toBe(201);
    expect(done.body.user).toMatchObject({ name: 'Ravi', phone: '+919876543210', email: null, hasPassword: false });

    await db.query("UPDATE otp_codes SET created_at = NOW() - INTERVAL '2 minutes'"); // skip the resend cooldown
    await request(app).post('/api/auth/phone/start').send({ phone: '9876543210' });
    const again = await request(app).post('/api/auth/phone/verify').send({ phone: '9876543210', code: lastCode('+919876543210') });
    expect(again.body.user.id).toBe(done.body.user.id);
    expect(again.body.accessToken).toBeDefined();
  });

  test('bad numbers are refused', async () => {
    const res = await request(app).post('/api/auth/phone/start').send({ phone: '12345' });
    expect(res.status).toBe(400);
  });

  test('firebase provider: a token signed by the right project logs in, others are refused', async () => {
    config.phoneAuthProvider = 'firebase';
    config.firebase = { ...config.firebase, projectId: 'linkvault-test', apiKey: 'k' };
    const { publicKey, privateKey } = await generateKeyPair('RS256');
    useKeysForTesting(createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' }] }));
    const token = (aud = 'linkvault-test') => new SignJWT({ phone_number: '+919812345678' })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setIssuer(`https://securetoken.google.com/${aud}`).setAudience(aud).setSubject('firebase-uid')
      .setIssuedAt().setExpirationTime('1h').sign(privateKey);

    expect((await request(app).get('/api/auth/options')).body.phone).toBe('firebase');
    const wrongProject = await request(app).post('/api/auth/phone/firebase').send({ idToken: await token('someone-else') });
    expect(wrongProject.status).toBe(401);
    const res = await request(app).post('/api/auth/phone/firebase').send({ idToken: await token() });
    expect(res.body.needsName).toBe(true);
    expect((await request(app).post('/api/auth/phone/start').send({ phone: '9812345678' })).status).toBe(400);
  });
});

describe('admin', () => {
  test('emails in ADMIN_EMAILS become admins; others get 403', async () => {
    config.adminEmails = ['boss@x.com'];
    const boss = await signUp(app, { email: 'boss@x.com', name: 'Boss' });
    const asha = await signUp(app, { email: 'asha@x.com', name: 'Asha' });
    expect(boss.user.role).toBe('admin');
    expect((await request(app).get('/api/admin/stats').set(bearer(asha))).status).toBe(403);

    const stats = await request(app).get('/api/admin/stats').set(bearer(boss));
    expect(stats.body.users.total).toBe(2);
    expect(stats.body.daily).toHaveLength(30);

    const users = await request(app).get('/api/admin/users?search=asha').set(bearer(boss));
    expect(users.body.data.map((u) => u.email)).toEqual(['asha@x.com']);
    expect(users.body.data[0].password_hash).toBeUndefined();
  });

  test('blocking signs the user out and stops logins; admins cannot block themselves', async () => {
    config.adminEmails = ['boss@x.com'];
    const boss = await signUp(app, { email: 'boss@x.com', name: 'Boss' });
    const asha = await signUp(app, { email: 'asha@x.com', name: 'Asha' });
    const { body: list } = await request(app).get('/api/admin/users').set(bearer(boss));
    const ashaId = list.data.find((u) => u.email === 'asha@x.com').id;

    expect((await request(app).patch(`/api/admin/users/${boss.user.id}`).set(bearer(boss)).send({ isBlocked: true })).status).toBe(400);
    const blocked = await request(app).patch(`/api/admin/users/${ashaId}`).set(bearer(boss)).send({ isBlocked: true });
    expect(blocked.body.isBlocked).toBe(true);
    expect((await request(app).post('/api/auth/refresh').send({ refreshToken: asha.refreshToken })).status).toBe(401);
    const login = await request(app).post('/api/auth/login').send({ email: 'asha@x.com', password: 'supersecret1' });
    expect(login.status).toBe(403);
    expect(login.body.error).toMatch(/blocked/);

    expect((await request(app).delete(`/api/admin/users/${ashaId}`).set(bearer(boss))).status).toBe(204);
    expect((await db.query('SELECT 1 FROM users WHERE id = $1', [ashaId])).rowCount).toBe(0);
  });

  test('admin can take a collection off Explore', async () => {
    config.adminEmails = ['boss@x.com'];
    const boss = await signUp(app, { email: 'boss@x.com', name: 'Boss' });
    const asha = await signUp(app, { email: 'asha@x.com', name: 'Asha' });
    const { body: f } = await request(app).post('/api/folders').set(bearer(asha)).send({ name: 'Spam' });
    await request(app).post('/api/links').set(bearer(asha)).send({ url: 'https://a.com', folderId: f.id });
    await request(app).patch(`/api/folders/${f.id}`).set(bearer(asha)).send({ isPublic: true, isListed: true });

    const { body } = await request(app).get('/api/admin/collections').set(bearer(boss));
    expect(body.data.map((c) => c.name)).toEqual(['Spam']);
    await request(app).post(`/api/admin/collections/${f.id}/unlist`).set(bearer(boss));
    expect((await request(app).get('/api/public/explore')).body.data).toHaveLength(0);
  });
});

test('the page is allowed to load reCAPTCHA and reach Firebase (phone sign-in)', async () => {
  const res = await request(app).get('/api/health');
  const csp = res.headers['content-security-policy'];
  expect(csp).toMatch(/script-src[^;]*https:\/\/www\.google\.com\/recaptcha\//);
  expect(csp).toMatch(/frame-src[^;]*https:\/\/\*\.firebaseapp\.com/);
  expect(csp).toMatch(/connect-src[^;]*https:\/\/identitytoolkit\.googleapis\.com/);
  expect(csp).toMatch(/default-src 'self'/); // everything else still locked down
});

test('you can delete your own account with your password and the word DELETE', async () => {
  const s = await signUp(app);
  await request(app).post('/api/links').set(bearer(s)).send({ url: 'https://a.com' });
  expect((await request(app).delete('/api/auth/me').set(bearer(s)).send({ confirm: 'yes', password: 'supersecret1' })).status).toBe(400);
  expect((await request(app).delete('/api/auth/me').set(bearer(s)).send({ confirm: 'DELETE', password: 'wrong' })).status).toBe(400);
  expect((await request(app).delete('/api/auth/me').set(bearer(s)).send({ confirm: 'DELETE', password: 'supersecret1' })).status).toBe(204);
  expect((await db.query('SELECT COUNT(*)::int AS n FROM links')).rows[0].n).toBe(0);
  expect((await request(app).post('/api/auth/login').send({ email: 'asha@example.com', password: 'supersecret1' })).status).toBe(401);
});

describe('Brevo email API (works where email ports are blocked)', () => {
  const { sendWithBrevo, parseFrom } = require('../src/services/notify');
  const realFetch = global.fetch;
  afterEach(() => { global.fetch = realFetch; config.email.brevoKey = ''; });

  test('reads the sender name and address from MAIL_FROM', () => {
    expect(parseFrom('LinkVault <me@gmail.com>')).toEqual({ name: 'LinkVault', email: 'me@gmail.com' });
    expect(parseFrom('me@gmail.com').email).toBe('me@gmail.com');
  });

  test('sends over HTTPS with the API key, and reports Brevo errors', async () => {
    config.email.brevoKey = 'test-key';
    global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ messageId: 'x' }) }));
    await sendWithBrevo({ to: 'a@x.com', subject: 'Hi', text: 'code 123456', html: '<b>123456</b>' });
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(opts.headers['api-key']).toBe('test-key');
    expect(JSON.parse(opts.body)).toMatchObject({ to: [{ email: 'a@x.com' }], subject: 'Hi', textContent: 'code 123456' });

    global.fetch = jest.fn(async () => ({ ok: false, status: 401, json: async () => ({ message: 'Key not found' }) }));
    await expect(sendWithBrevo({ to: 'a@x.com', subject: 'Hi', text: 't' })).rejects.toThrow('Brevo 401: Key not found');
  });
});

describe('the two ways in: Google, or any email with a code', () => {
  test('email code: new email asks for a name, then the same email logs straight in', async () => {
    const start = await request(app).post('/api/auth/email/start').send({ email: 'New@Outlook.com' });
    expect(start.body).toEqual({ ok: true, email: 'new@outlook.com' });
    expect(outbox.at(-1).subject).toMatch(/sign-in code/);

    const first = await request(app).post('/api/auth/email/verify').send({ email: 'new@outlook.com', code: lastCode('new@outlook.com') });
    expect(first.body.needsName).toBe(true);
    const made = await request(app).post('/api/auth/complete-signup').send({ signupToken: first.body.signupToken, name: 'Neha' });
    expect(made.status).toBe(201);
    expect(made.body.user).toMatchObject({ name: 'Neha', email: 'new@outlook.com', emailVerified: true, hasPassword: false });

    await db.query("UPDATE otp_codes SET created_at = NOW() - INTERVAL '2 minutes'");
    await request(app).post('/api/auth/email/start').send({ email: 'new@outlook.com' });
    const again = await request(app).post('/api/auth/email/verify').send({ email: 'new@outlook.com', code: lastCode('new@outlook.com') });
    expect(again.body.user.id).toBe(made.body.user.id);
  });

  test('email code also logs into an account made with a password, and confirms its email', async () => {
    await request(app).post('/api/auth/register').send({ name: 'Asha', email: 'asha@x.com', password: 'supersecret1' });
    await db.query("UPDATE otp_codes SET created_at = NOW() - INTERVAL '2 minutes'");
    await request(app).post('/api/auth/email/start').send({ email: 'asha@x.com' });
    const res = await request(app).post('/api/auth/email/verify').send({ email: 'asha@x.com', code: lastCode('asha@x.com') });
    expect(res.body.user).toMatchObject({ name: 'Asha', emailVerified: true, hasPassword: true });
  });

  test('a code for signing in cannot be used to reset a password', async () => {
    await signUp(app, { email: 'a@x.com' });
    await request(app).post('/api/auth/email/start').send({ email: 'a@x.com' });
    const res = await request(app).post('/api/auth/reset-password').send({ email: 'a@x.com', code: lastCode('a@x.com'), password: 'hijacked123' });
    expect(res.status).toBe(400);
  });

  describe('Google', () => {
    let privateKey;
    beforeAll(async () => {
      const keys = await generateKeyPair('RS256');
      privateKey = keys.privateKey;
      useKeysForTesting(createLocalJWKSet({ keys: [{ ...(await exportJWK(keys.publicKey)), kid: 'g1', alg: 'RS256' }] }));
    });
    beforeEach(() => { config.firebase = { ...config.firebase, projectId: 'linkvault-test', apiKey: 'k' }; config.googleSignIn = true; });
    const token = (claims, provider = 'google.com') => new SignJWT({ firebase: { sign_in_provider: provider }, ...claims })
      .setProtectedHeader({ alg: 'RS256', kid: 'g1' })
      .setIssuer('https://securetoken.google.com/linkvault-test').setAudience('linkvault-test').setSubject('uid-1')
      .setIssuedAt().setExpirationTime('1h').sign(privateKey);

    test('first time makes an account with the Google name; an existing email gets the same account', async () => {
      expect((await request(app).get('/api/auth/options')).body.google).toBe(true);
      const fresh = await request(app).post('/api/auth/google').send({ idToken: await token({ email: 'Ravi@gmail.com', email_verified: true, name: 'Ravi Kumar' }) });
      expect(fresh.status).toBe(201);
      expect(fresh.body.user).toMatchObject({ name: 'Ravi Kumar', email: 'ravi@gmail.com', emailVerified: true, hasPassword: false });

      const existing = await signUp(app, { email: 'asha@gmail.com', name: 'Asha' });
      const same = await request(app).post('/api/auth/google').send({ idToken: await token({ email: 'asha@gmail.com', email_verified: true, name: 'Someone Else' }) });
      expect(same.body.user).toMatchObject({ id: existing.user.id, name: 'Asha' });
    });

    test('admins by email, and refusals: unconfirmed email, not Google, Google turned off', async () => {
      config.adminEmails = ['boss@gmail.com'];
      const boss = await request(app).post('/api/auth/google').send({ idToken: await token({ email: 'boss@gmail.com', email_verified: true }) });
      expect(boss.body.user.role).toBe('admin');
      expect((await request(app).post('/api/auth/google').send({ idToken: await token({ email: 'x@gmail.com', email_verified: false }) })).status).toBe(401);
      expect((await request(app).post('/api/auth/google').send({ idToken: await token({ email: 'x@gmail.com', email_verified: true }, 'phone') })).status).toBe(401);
      config.googleSignIn = false;
      expect((await request(app).post('/api/auth/google').send({ idToken: await token({ email: 'x@gmail.com', email_verified: true }) })).status).toBe(400);
    });
  });
});

test('Google sign-in popups are allowed to talk back to the page', async () => {
  const res = await request(app).get('/api/ping');
  expect(res.headers['cross-origin-opener-policy']).toBe('same-origin-allow-popups');
});

describe('Try the demo', () => {
  const demoLogin = () => request(app).post('/api/auth/demo');

  test('each visitor gets their own account full of sample links, with progress and a streak', async () => {
    const a = await demoLogin();
    const b = await demoLogin();
    expect(a.status).toBe(201);
    expect(a.body.user).toMatchObject({ isDemo: true, name: 'Demo Student' });
    expect(a.body.user.id).not.toBe(b.body.user.id);

    const { body: links } = await request(app).get('/api/links?limit=100').set(bearer(a.body));
    expect(links.data.length).toBeGreaterThan(10);
    expect(links.data.some((l) => l.kind === 'problem' && l.meta.difficulty)).toBe(true);
    const { body: folders } = await request(app).get('/api/folders').set(bearer(a.body));
    expect(folders.map((f) => f.emoji)).toContain('🧩');
    const { body: progress } = await request(app).get('/api/links/progress?tz=UTC').set(bearer(a.body));
    expect(progress.streak).toBeGreaterThan(1);
    expect(progress.done).toBeGreaterThan(3);

    // changes in one demo don't touch the other
    await request(app).delete(`/api/links/${links.data[0].id}`).set(bearer(a.body));
    const { body: other } = await request(app).get('/api/links?limit=100').set(bearer(b.body));
    expect(other.data.length).toBe(links.data.length);
  });

  test('public sharing and password changes are locked; admin numbers leave demos out', async () => {
    const d = await demoLogin();
    const { body: folders } = await request(app).get('/api/folders').set(bearer(d.body));
    const share = await request(app).patch(`/api/folders/${folders[0].id}`).set(bearer(d.body)).send({ isPublic: true });
    expect(share.status).toBe(403);
    expect(share.body.code).toBe('DEMO');
    const rename = await request(app).patch(`/api/folders/${folders[0].id}`).set(bearer(d.body)).send({ name: 'Mine now' });
    expect(rename.status).toBe(200);
    expect((await request(app).post('/api/auth/change-password').set(bearer(d.body)).send({ newPassword: 'whatever123' })).status).toBe(403);

    config.adminEmails = ['boss@x.com'];
    const boss = await signUp(app, { email: 'boss@x.com', name: 'Boss' });
    const stats = await request(app).get('/api/admin/stats').set(bearer(boss));
    expect(stats.body.users.total).toBe(1);
    expect(stats.body.demos.thisWeek).toBe(1);
  });

  test('the demo copies your template account when DEMO_TEMPLATE_EMAIL is set', async () => {
    const t = await signUp(app, { email: 'template@x.com', name: 'Template' });
    const { body: f } = await request(app).post('/api/folders').set(bearer(t)).send({ name: 'My best links', emoji: '⭐' });
    await request(app).post('/api/links').set(bearer(t)).send({ url: 'https://example.com/a', folderId: f.id, tags: ['picked'], progress: 'done' });
    config.demo.templateEmail = 'template@x.com';
    try {
      const d = await demoLogin();
      const { body: folders } = await request(app).get('/api/folders').set(bearer(d.body));
      expect(folders.map((x) => x.name)).toEqual(['My best links']);
      const { body: links } = await request(app).get('/api/links').set(bearer(d.body));
      expect(links.data[0]).toMatchObject({ tags: ['picked'], progress: 'done' });
    } finally { config.demo.templateEmail = ''; }
  });

  test('demo accounts older than a day are deleted with everything in them', async () => {
    const { removeOldDemoUsers } = require('../src/services/demo');
    const d = await demoLogin();
    expect(await removeOldDemoUsers()).toBe(0);
    await db.query("UPDATE users SET created_at = NOW() - INTERVAL '25 hours' WHERE id = $1", [d.body.user.id]);
    expect(await removeOldDemoUsers()).toBe(1);
    expect((await db.query('SELECT COUNT(*)::int AS n FROM links WHERE user_id = $1', [d.body.user.id])).rows[0].n).toBe(0);
  });
});
