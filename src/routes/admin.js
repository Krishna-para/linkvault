const express = require('express');
const { z } = require('zod');
const db = require('../db');
const { validate } = require('../middleware');
const { asyncHandler, badRequest, notFound, HttpError } = require('../utils/errors');

const router = express.Router();

/** Only admins get past here. Checked against the database on every request, so removing an admin works at once. */
router.use(asyncHandler(async (req, res, next) => {
  const { rows: [me] } = await db.query('SELECT role, is_blocked FROM users WHERE id = $1', [req.user.id]);
  if (!me || me.role !== 'admin' || me.is_blocked) throw new HttpError(403, 'Admins only');
  next();
}));

// GET /api/admin/stats — numbers for the overview
router.get('/stats', asyncHandler(async (req, res) => {
  const [users, links, folders, daily] = await Promise.all([
    db.query(`SELECT COUNT(*)::int AS total,
                     COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '7 days')::int AS "newThisWeek",
                     COUNT(*) FILTER (WHERE last_login_at > NOW() - INTERVAL '7 days')::int AS "activeThisWeek",
                     COUNT(*) FILTER (WHERE is_blocked)::int AS blocked,
                     COUNT(*) FILTER (WHERE phone IS NOT NULL)::int AS "withPhone",
                     COUNT(*) FILTER (WHERE email IS NOT NULL AND email_verified_at IS NULL)::int AS unverified
              FROM users WHERE email IS DISTINCT FROM 'picks@linkvault.local' AND NOT is_demo`),
    db.query(`SELECT COUNT(*)::int AS total,
                     COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '7 days')::int AS "newThisWeek",
                     COUNT(*) FILTER (WHERE progress = 'done')::int AS done
              FROM links WHERE user_id NOT IN (SELECT id FROM users WHERE is_demo)`),
    db.query(`SELECT COUNT(*) FILTER (WHERE is_public)::int AS public,
                     COUNT(*) FILTER (WHERE is_public AND is_listed)::int AS listed,
                     COALESCE(SUM(copy_count), 0)::int AS copies
              FROM folders`),
    db.query(`SELECT to_char(d, 'YYYY-MM-DD') AS day,
                     (SELECT COUNT(*)::int FROM users WHERE created_at::date = d::date AND NOT is_demo) AS signups,
                     (SELECT COUNT(*)::int FROM links WHERE created_at::date = d::date) AS links
              FROM generate_series(CURRENT_DATE - 29, CURRENT_DATE, INTERVAL '1 day') d ORDER BY d`),
  ]);
  const { rows: [demo] } = await db.query(
    "SELECT COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '7 days')::int AS \"thisWeek\" FROM users WHERE is_demo",
  );
  res.json({ users: users.rows[0], links: links.rows[0], collections: folders.rows[0], daily: daily.rows, demos: demo });
}));

const listQuery = z.object({
  search: z.string().trim().max(100).optional(),
  filter: z.enum(['all', 'admins', 'blocked', 'unverified']).default('all'),
  page: z.coerce.number().int().min(1).default(1),
});

// GET /api/admin/users — everyone, newest first, with how much they've saved
router.get('/users', validate({ query: listQuery }), asyncHandler(async (req, res) => {
  const { search, filter, page } = req.validatedQuery;
  const limit = 25;
  const where = ["u.email IS DISTINCT FROM 'picks@linkvault.local'", 'NOT u.is_demo'];
  const params = [];
  if (search) {
    params.push(`%${search.replace(/[%_\\]/g, '\\$&')}%`);
    where.push(`(u.name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR u.phone ILIKE $${params.length})`);
  }
  if (filter === 'admins') where.push("u.role = 'admin'");
  if (filter === 'blocked') where.push('u.is_blocked');
  if (filter === 'unverified') where.push('u.email IS NOT NULL AND u.email_verified_at IS NULL');
  params.push(limit, (page - 1) * limit);

  const { rows } = await db.query(
    `SELECT u.id, u.name, u.email, u.phone, u.role, u.is_blocked AS "isBlocked",
            u.email_verified_at IS NOT NULL AS "emailVerified", u.created_at AS "createdAt", u.last_login_at AS "lastLoginAt",
            (SELECT COUNT(*)::int FROM links WHERE user_id = u.id) AS "linkCount",
            (SELECT COUNT(*)::int FROM folders WHERE user_id = u.id) AS "folderCount",
            COUNT(*) OVER()::int AS total
     FROM users u WHERE ${where.join(' AND ')}
     ORDER BY u.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  const total = rows[0]?.total ?? 0;
  res.json({ data: rows.map(({ total: _t, ...u }) => u), pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } });
}));

const idParam = z.object({ id: z.coerce.number().int().positive() });

// PATCH /api/admin/users/:id { isBlocked?, role? }
router.patch('/users/:id', validate({
  params: idParam,
  body: z.object({ isBlocked: z.boolean().optional(), role: z.enum(['user', 'admin']).optional() })
    .refine((b) => Object.keys(b).length, 'Nothing to change'),
}), asyncHandler(async (req, res) => {
  if (req.params.id === req.user.id) throw badRequest("You can't block yourself or remove your own admin role.");
  const { rows: [user] } = await db.withTransaction(async (client) => {
    const r = await client.query(
      `UPDATE users SET is_blocked = COALESCE($2, is_blocked), role = COALESCE($3, role)
       WHERE id = $1 RETURNING id, name, email, phone, role, is_blocked AS "isBlocked"`,
      [req.params.id, req.body.isBlocked ?? null, req.body.role ?? null],
    );
    // blocking signs them out everywhere (their current access token runs out within minutes)
    if (req.body.isBlocked) await client.query('DELETE FROM refresh_tokens WHERE user_id = $1', [req.params.id]);
    return r;
  });
  if (!user) throw notFound('User not found');
  res.json(user);
}));

// DELETE /api/admin/users/:id — removes the account and everything in it
router.delete('/users/:id', validate({ params: idParam }), asyncHandler(async (req, res) => {
  if (req.params.id === req.user.id) throw badRequest("You can't delete your own account from here.");
  const { rowCount } = await db.query('DELETE FROM users WHERE id = $1', [req.params.id]);
  if (!rowCount) throw notFound('User not found');
  res.status(204).end();
}));

// GET /api/admin/collections — everything on Explore, so anything inappropriate can be taken off
router.get('/collections', asyncHandler(async (req, res) => {
  const { rows } = await db.query(
    `SELECT f.id, f.name, f.emoji, f.slug, f.description, f.view_count AS "viewCount", f.copy_count AS "copyCount",
            f.listed_at AS "listedAt", u.name AS owner, u.email AS "ownerEmail",
            (SELECT COUNT(*)::int FROM links WHERE folder_id = f.id) AS "linkCount"
     FROM folders f JOIN users u ON u.id = f.user_id
     WHERE f.is_public AND f.is_listed ORDER BY f.listed_at DESC LIMIT 200`,
  );
  res.json({ data: rows });
}));

// POST /api/admin/collections/:id/unlist — take it off Explore (its public link keeps working)
router.post('/collections/:id/unlist', validate({ params: idParam }), asyncHandler(async (req, res) => {
  const { rowCount } = await db.query('UPDATE folders SET is_listed = FALSE, listed_at = NULL WHERE id = $1', [req.params.id]);
  if (!rowCount) throw notFound('Collection not found');
  res.status(204).end();
}));

module.exports = router;
