const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const { z } = require('zod');
const { parsePhoneNumberFromString } = require('libphonenumber-js');
const db = require('../db');
const config = require('../config');
const { validate, requireAuth, notInDemo } = require('../middleware');
const { asyncHandler, unauthorized, conflict, badRequest, HttpError } = require('../utils/errors');
const { createOtp, verifyOtp } = require('../services/otp');
const { sendEmail, sendSms, otpEmail } = require('../services/notify');
const { verifyFirebaseToken, verifyGoogleToken } = require('../services/firebase');
const { createDemoUser } = require('../services/demo');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.isTest ? 1000 : 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts, please try again later' },
});

const email = z.string().trim().toLowerCase().email('Enter a valid email address');
const password = z.string().min(8, 'Password must be at least 8 characters').max(128);
const otpCode = z.string().trim().regex(/^\d{6}$/, 'The code has 6 digits');
const refreshSchema = z.object({ refreshToken: z.string().min(20) });

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const DUMMY_HASH = '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva';

const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  phone: u.phone,
  emailVerified: Boolean(u.email_verified_at),
  hasPassword: Boolean(u.password_hash),
  role: u.role || 'user',
  isDemo: Boolean(u.is_demo),
  weeklyGoal: u.weekly_goal ?? 5,
  createdAt: u.created_at,
});

/** Turn "98765 43210" or "+91 98765-43210" into +919876543210 (E.164), or null if it isn't a phone number. */
function normalizePhone(raw) {
  const p = parsePhoneNumberFromString(String(raw || ''), config.defaultPhoneCountry);
  return p && p.isValid() ? p.number : null;
}

/** Issue a short-lived JWT access token + a random refresh token (stored hashed). */
async function issueTokens(user, client = db) {
  const accessToken = jwt.sign({ sub: String(user.id), email: user.email, ...(user.is_demo && { demo: true }) }, config.jwt.accessSecret, {
    expiresIn: config.jwt.accessTtl,
  });
  const refreshToken = crypto.randomBytes(48).toString('hex');
  await client.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, NOW() + ($3 || ' days')::interval)`,
    [user.id, sha256(refreshToken), String(config.jwt.refreshTtlDays)],
  );
  return { accessToken, refreshToken };
}

/** Log a user in: blocked check, admin list, last login time, tokens. */
async function startSession(user) {
  if (user.is_blocked) throw new HttpError(403, 'This account has been blocked. Contact the site owner if you think this is a mistake.');
  const makeAdmin = (user.email && config.adminEmails.includes(user.email.toLowerCase()))
    || (user.phone && config.adminPhones.map(normalizePhone).includes(user.phone));
  const { rows: [fresh] } = await db.query(
    `UPDATE users SET last_login_at = NOW(), role = CASE WHEN $2 THEN 'admin' ELSE role END
     WHERE id = $1 RETURNING *`,
    [user.id, Boolean(makeAdmin)],
  );
  return { user: publicUser(fresh), ...(await issueTokens(fresh)) };
}

async function sendEmailCode(to, purpose) {
  const code = await createOtp(to, purpose);
  const copy = {
    verify_email: { subject: `${code} is your LinkVault code`, title: 'Confirm your email', intro: 'Enter this code in LinkVault to finish making your account.' },
    email_login: { subject: `${code} is your LinkVault sign-in code`, title: 'Your sign-in code', intro: 'Enter this code in LinkVault to sign in.', footer: "If you didn't try to sign in, you can ignore this email." },
    reset_password: { subject: `${code} is your LinkVault reset code`, title: 'Reset your password', intro: 'Enter this code in LinkVault to choose a new password.', footer: "If you didn't ask for this, you can ignore this email." },
  }[purpose];
  const { text, html } = otpEmail({ ...copy, code });
  try {
    await sendEmail({ to, subject: copy.subject, text, html });
  } catch (err) {
    console.error(`[email] could not send ${purpose} code:`, err.message);
    // let them ask again straight away instead of waiting for the resend cooldown
    await db.query(
      "UPDATE otp_codes SET created_at = NOW() - INTERVAL '1 day', consumed_at = NOW() WHERE destination = $1 AND purpose = $2 AND consumed_at IS NULL",
      [to, purpose],
    );
    throw Object.assign(new HttpError(503, "We couldn't send the email right now. Please try again in a minute."), { code: 'EMAIL_FAILED' });
  }
}

const notVerified = (address) => Object.assign(
  new HttpError(403, 'Please confirm your email first. We sent a 6-digit code to your inbox.'),
  { code: 'EMAIL_NOT_VERIFIED', email: address },
);

// GET /api/auth/options — which sign-in methods this server offers (the app shows only those)
router.get('/options', (req, res) => {
  const provider = config.phoneAuthProvider;
  const firebaseReady = Boolean(config.firebase.apiKey && config.firebase.projectId);
  res.json({
    google: firebaseReady && config.googleSignIn,
    phone: provider === 'off' ? null : provider === 'firebase' ? (firebaseReady ? 'firebase' : null) : provider,
    firebase: firebaseReady ? config.firebase : null,
    defaultCountry: config.defaultPhoneCountry,
  });
});

/* ---------------------------------------------------------------- email + password */

// POST /api/auth/register — makes the account and emails a code; you're logged in after entering it
router.post('/register', authLimiter, validate({ body: z.object({ name: z.string().trim().min(1).max(100), email, password }) }), asyncHandler(async (req, res) => {
  const { name, email: address } = req.body;
  const { rows: [existing] } = await db.query('SELECT * FROM users WHERE email = $1', [address]);
  if (existing?.email_verified_at) throw conflict('An account with this email already exists');

  const passwordHash = await bcrypt.hash(req.body.password, 12);
  if (existing) {
    // signed up before but never confirmed: let them start again with the new details
    await db.query('UPDATE users SET name = $2, password_hash = $3 WHERE id = $1', [existing.id, name, passwordHash]);
  } else {
    await db.query('INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)', [name, address, passwordHash]);
  }
  await sendEmailCode(address, 'verify_email').catch((err) => { if (err.status !== 429) throw err; });
  res.status(201).json({ needsVerification: true, email: address });
}));

// POST /api/auth/verify-email { email, code } — confirms the email and logs you in
router.post('/verify-email', authLimiter, validate({ body: z.object({ email, code: otpCode }) }), asyncHandler(async (req, res) => {
  const { rows: [user] } = await db.query('SELECT * FROM users WHERE email = $1', [req.body.email]);
  if (!user) throw badRequest('This code is no longer valid. Ask for a new one.');
  await verifyOtp(req.body.email, 'verify_email', req.body.code);
  const { rows: [verified] } = await db.query(
    'UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW()) WHERE id = $1 RETURNING *', [user.id],
  );
  res.json(await startSession(verified));
}));

// POST /api/auth/resend-code { email } — another verification code (same answer whether or not the account exists)
router.post('/resend-code', authLimiter, validate({ body: z.object({ email }) }), asyncHandler(async (req, res) => {
  const { rows: [user] } = await db.query('SELECT email_verified_at FROM users WHERE email = $1', [req.body.email]);
  if (user && !user.email_verified_at) await sendEmailCode(req.body.email, 'verify_email');
  res.json({ ok: true });
}));

router.post('/login', authLimiter, validate({ body: z.object({ email, password: z.string().min(1) }) }), asyncHandler(async (req, res) => {
  const { rows: [user] } = await db.query('SELECT * FROM users WHERE email = $1', [req.body.email]);
  // Always run bcrypt to keep timing similar whether or not the user exists
  const ok = await bcrypt.compare(req.body.password, user?.password_hash || DUMMY_HASH);
  if (!user || !ok) throw unauthorized('Invalid email or password');
  if (!user.email_verified_at) {
    await sendEmailCode(user.email, 'verify_email').catch((err) => { if (err.status !== 429) throw err; });
    throw notVerified(user.email);
  }
  res.json(await startSession(user));
}));

// POST /api/auth/forgot-password { email } — emails a reset code (same answer whether or not the account exists)
router.post('/forgot-password', authLimiter, validate({ body: z.object({ email }) }), asyncHandler(async (req, res) => {
  const { rows: [user] } = await db.query('SELECT id, is_blocked FROM users WHERE email = $1', [req.body.email]);
  if (user && !user.is_blocked) await sendEmailCode(req.body.email, 'reset_password');
  res.json({ ok: true });
}));

// POST /api/auth/reset-password { email, code, password } — new password, signs out other devices, logs you in
router.post('/reset-password', authLimiter, validate({ body: z.object({ email, code: otpCode, password }) }), asyncHandler(async (req, res) => {
  const { rows: [user] } = await db.query('SELECT * FROM users WHERE email = $1', [req.body.email]);
  if (!user) throw badRequest('This code is no longer valid. Ask for a new one.');
  await verifyOtp(req.body.email, 'reset_password', req.body.code);
  const hash = await bcrypt.hash(req.body.password, 12);
  const { rows: [updated] } = await db.withTransaction(async (client) => {
    await client.query('DELETE FROM refresh_tokens WHERE user_id = $1', [user.id]);
    // the code arrived in their inbox, so the email is confirmed too
    return client.query(
      'UPDATE users SET password_hash = $2, email_verified_at = COALESCE(email_verified_at, NOW()) WHERE id = $1 RETURNING *',
      [user.id, hash],
    );
  });
  res.json(await startSession(updated));
}));

// POST /api/auth/change-password { currentPassword?, newPassword } — signed in; current password needed if you have one
router.post('/change-password', requireAuth, notInDemo('Changing the password'), validate({
  body: z.object({ currentPassword: z.string().max(128).optional(), newPassword: password }),
}), asyncHandler(async (req, res) => {
  const { rows: [user] } = await db.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
  if (!user) throw unauthorized();
  if (user.password_hash && !(await bcrypt.compare(req.body.currentPassword || '', user.password_hash))) {
    throw badRequest('Your current password is not right.');
  }
  await db.query('UPDATE users SET password_hash = $2 WHERE id = $1', [user.id, await bcrypt.hash(req.body.newPassword, 12)]);
  res.json({ ok: true });
}));

/* ---------------------------------------------------------------- Try the demo */

const demoLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: config.isTest ? 1000 : 10, // per network address, so nobody can create thousands
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many demos from this network. Try again in an hour, or make a free account.' },
});

// POST /api/auth/demo — a fresh, private demo account full of sample links (deleted after 24 hours)
router.post('/demo', demoLimiter, asyncHandler(async (req, res) => {
  if (!config.demo.enabled) throw badRequest('The demo is turned off.');
  const user = await createDemoUser();
  res.status(201).json(await startSession(user));
}));

/* ---------------------------------------------------------------- email code (no password) */

/** A short-lived ticket that lets a new person finish sign-up by giving their name. */
const signupTicket = (claims) => jwt.sign({ ...claims, purpose: 'signup' }, config.jwt.accessSecret, { expiresIn: '15m' });

// POST /api/auth/email/start { email } — emails a sign-in code (same answer whether or not the account exists)
router.post('/email/start', authLimiter, validate({ body: z.object({ email }) }), asyncHandler(async (req, res) => {
  const { rows: [user] } = await db.query('SELECT is_blocked FROM users WHERE email = $1', [req.body.email]);
  if (!user?.is_blocked) await sendEmailCode(req.body.email, 'email_login');
  res.json({ ok: true, email: req.body.email });
}));

// POST /api/auth/email/verify { email, code } — logs in, or asks a new person for their name
router.post('/email/verify', authLimiter, validate({ body: z.object({ email, code: otpCode }) }), asyncHandler(async (req, res) => {
  await verifyOtp(req.body.email, 'email_login', req.body.code);
  const { rows: [user] } = await db.query(
    'UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW()) WHERE email = $1 RETURNING *',
    [req.body.email],
  );
  if (user) return res.json(await startSession(user));
  return res.json({ needsName: true, signupToken: signupTicket({ email: req.body.email }) });
}));

/* ---------------------------------------------------------------- Google */

// POST /api/auth/google { idToken } — Google confirmed the email, so: same email → same account, else a new one
router.post('/google', authLimiter, validate({ body: z.object({ idToken: z.string().min(100).max(5000) }) }), asyncHandler(async (req, res) => {
  if (!config.googleSignIn || !config.firebase.projectId) throw badRequest('Google sign-in is not turned on.');
  const google = await verifyGoogleToken(req.body.idToken);
  const { rows: [existing] } = await db.query(
    'UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW()) WHERE email = $1 RETURNING *',
    [google.email],
  );
  if (existing) return res.json(await startSession(existing));
  const name = (google.name || google.email.split('@')[0]).slice(0, 100);
  const { rows: [user] } = await db.query(
    'INSERT INTO users (name, email, email_verified_at) VALUES ($1, $2, NOW()) RETURNING *',
    [name, google.email],
  );
  return res.status(201).json(await startSession(user));
}));

/* ---------------------------------------------------------------- phone */

/** Phone checked (by our code or by Firebase): log in, or ask a new user for their name. */
async function phoneVerified(phone) {
  const { rows: [user] } = await db.query('SELECT * FROM users WHERE phone = $1', [phone]);
  if (user) {
    if (!user.phone_verified_at) await db.query('UPDATE users SET phone_verified_at = NOW() WHERE id = $1', [user.id]);
    return startSession(user);
  }
  // new number: a short-lived ticket lets them finish sign-up by giving a name
  return { needsName: true, signupToken: signupTicket({ phone }) };
}

const phoneBody = z.object({ phone: z.string().trim().min(6).max(25) });

// POST /api/auth/phone/start { phone } — texts a code (console/twilio providers)
router.post('/phone/start', authLimiter, validate({ body: phoneBody }), asyncHandler(async (req, res) => {
  if (!['console', 'twilio'].includes(config.phoneAuthProvider)) throw badRequest('Phone codes are sent by Firebase on this server.');
  const phone = normalizePhone(req.body.phone);
  if (!phone) throw badRequest('Enter a valid mobile number, like 98765 43210.');
  const code = await createOtp(phone, 'phone_login');
  await sendSms({ to: phone, body: `${code} is your LinkVault code. It expires in ${config.otp.ttlMinutes} minutes.` });
  res.json({ ok: true, phone });
}));

// POST /api/auth/phone/verify { phone, code }
router.post('/phone/verify', authLimiter, validate({ body: phoneBody.extend({ code: otpCode }) }), asyncHandler(async (req, res) => {
  const phone = normalizePhone(req.body.phone);
  if (!phone) throw badRequest('Enter a valid mobile number.');
  await verifyOtp(phone, 'phone_login', req.body.code);
  res.json(await phoneVerified(phone));
}));

// POST /api/auth/phone/firebase { idToken } — Firebase sent and checked the SMS; we check Firebase's signature
router.post('/phone/firebase', authLimiter, validate({ body: z.object({ idToken: z.string().min(100).max(5000) }) }), asyncHandler(async (req, res) => {
  if (config.phoneAuthProvider !== 'firebase') throw badRequest('Firebase phone sign-in is not turned on.');
  const phone = await verifyFirebaseToken(req.body.idToken);
  res.json(await phoneVerified(phone));
}));

// POST /api/auth/complete-signup { signupToken, name } — finish making an account for a new email or phone
async function completeSignup(req, res) {
  let ticket;
  try {
    ticket = jwt.verify(req.body.signupToken, config.jwt.accessSecret);
  } catch {
    throw badRequest('This sign-up took too long. Please start again.');
  }
  if (!['signup', 'phone_signup'].includes(ticket.purpose) || !(ticket.email || ticket.phone)) throw badRequest('Invalid sign-up ticket.');
  const [column, value] = ticket.email ? ['email', ticket.email] : ['phone', ticket.phone];
  const { rows: [existing] } = await db.query(`SELECT * FROM users WHERE ${column} = $1`, [value]);
  if (existing) return res.json(await startSession(existing));
  const { rows: [user] } = await db.query(
    ticket.email
      ? 'INSERT INTO users (name, email, email_verified_at) VALUES ($1, $2, NOW()) RETURNING *'
      : 'INSERT INTO users (name, phone, phone_verified_at) VALUES ($1, $2, NOW()) RETURNING *',
    [req.body.name, value],
  );
  return res.status(201).json(await startSession(user));
}
const completeBody = z.object({ signupToken: z.string().min(20), name: z.string().trim().min(1).max(100) });
router.post('/complete-signup', authLimiter, validate({ body: completeBody }), asyncHandler(completeSignup));
router.post('/phone/complete', authLimiter, validate({ body: completeBody }), asyncHandler(completeSignup));

/* ---------------------------------------------------------------- session */

/** Rotate refresh token: old one is deleted, a new pair is issued. */
router.post('/refresh', authLimiter, validate({ body: refreshSchema }), asyncHandler(async (req, res) => {
  const result = await db.withTransaction(async (client) => {
    const { rows } = await client.query(
      'DELETE FROM refresh_tokens WHERE token_hash = $1 RETURNING user_id, expires_at',
      [sha256(req.body.refreshToken)],
    );
    const token = rows[0];
    if (!token || new Date(token.expires_at) < new Date()) throw unauthorized('Invalid or expired refresh token');
    const userRes = await client.query('SELECT * FROM users WHERE id = $1', [token.user_id]);
    const user = userRes.rows[0];
    if (!user) throw unauthorized('User no longer exists');
    if (user.is_blocked) throw unauthorized('This account has been blocked');
    return { user, tokens: await issueTokens(user, client) };
  });
  res.json({ user: publicUser(result.user), ...result.tokens });
}));

router.post('/logout', validate({ body: refreshSchema }), asyncHandler(async (req, res) => {
  await db.query('DELETE FROM refresh_tokens WHERE token_hash = $1', [sha256(req.body.refreshToken)]);
  res.status(204).end();
}));

router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const { rows } = await db.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
  if (!rows[0]) throw unauthorized();
  res.json({ user: publicUser(rows[0]) });
}));

const updateMeSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  weeklyGoal: z.number().int().min(1).max(50).optional(),
}).refine((o) => Object.keys(o).length > 0, 'Provide at least one field to update');

router.patch('/me', requireAuth, validate({ body: updateMeSchema }), asyncHandler(async (req, res) => {
  const { rows } = await db.query(
    `UPDATE users SET name = COALESCE($2, name), weekly_goal = COALESCE($3, weekly_goal)
     WHERE id = $1 RETURNING *`,
    [req.user.id, req.body.name ?? null, req.body.weeklyGoal ?? null],
  );
  if (!rows[0]) throw unauthorized();
  res.json({ user: publicUser(rows[0]) });
}));

// DELETE /api/auth/me { confirm: 'DELETE', password? } — delete your own account and everything in it
router.delete('/me', requireAuth, validate({
  body: z.object({ confirm: z.literal('DELETE', { message: 'Type DELETE to confirm' }), password: z.string().max(128).optional() }),
}), asyncHandler(async (req, res) => {
  const { rows: [user] } = await db.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
  if (!user) throw unauthorized();
  if (user.password_hash && !(await bcrypt.compare(req.body.password || '', user.password_hash))) {
    throw badRequest('Your password is not right.');
  }
  await db.query('DELETE FROM users WHERE id = $1', [user.id]); // folders, links, tags and sessions go with it
  res.status(204).end();
}));

module.exports = router;
module.exports.normalizePhone = normalizePhone;
