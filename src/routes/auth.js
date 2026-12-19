const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const { z } = require('zod');
const db = require('../db');
const config = require('../config');
const { validate, requireAuth } = require('../middleware');
const { asyncHandler, unauthorized, conflict } = require('../utils/errors');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.isTest ? 1000 : 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts, please try again later' },
});

const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});
const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});
const refreshSchema = z.object({ refreshToken: z.string().min(20) });

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, weeklyGoal: u.weekly_goal ?? 5, createdAt: u.created_at });

/** Issue a short-lived JWT access token + a random refresh token (stored hashed). */
async function issueTokens(user, client = db) {
  const accessToken = jwt.sign({ sub: String(user.id), email: user.email }, config.jwt.accessSecret, {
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

router.post('/register', authLimiter, validate({ body: registerSchema }), asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  const existing = await db.query('SELECT 1 FROM users WHERE email = $1', [email]);
  if (existing.rowCount) throw conflict('An account with this email already exists');

  const passwordHash = await bcrypt.hash(password, 12);
  const { rows } = await db.query(
    'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING *',
    [name, email, passwordHash],
  );
  const tokens = await issueTokens(rows[0]);
  res.status(201).json({ user: publicUser(rows[0]), ...tokens });
}));

router.post('/login', authLimiter, validate({ body: loginSchema }), asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const { rows } = await db.query('SELECT * FROM users WHERE email = $1', [email]);
  const user = rows[0];
  // Always run bcrypt to keep timing similar whether or not the user exists
  const ok = await bcrypt.compare(password, user?.password_hash || '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva');
  if (!user || !ok) throw unauthorized('Invalid email or password');

  const tokens = await issueTokens(user);
  res.json({ user: publicUser(user), ...tokens });
}));

/** Rotate refresh token: old one is deleted, a new pair is issued. */
router.post('/refresh', authLimiter, validate({ body: refreshSchema }), asyncHandler(async (req, res) => {
  const result = await db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `DELETE FROM refresh_tokens WHERE token_hash = $1 RETURNING user_id, expires_at`,
      [sha256(req.body.refreshToken)],
    );
    const token = rows[0];
    if (!token || new Date(token.expires_at) < new Date()) throw unauthorized('Invalid or expired refresh token');
    const userRes = await client.query('SELECT * FROM users WHERE id = $1', [token.user_id]);
    if (!userRes.rows[0]) throw unauthorized('User no longer exists');
    return { user: userRes.rows[0], tokens: await issueTokens(userRes.rows[0], client) };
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

module.exports = router;
