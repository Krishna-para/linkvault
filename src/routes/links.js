const express = require('express');
const { z } = require('zod');
const db = require('../db');
const { validate } = require('../middleware');
const { asyncHandler, badRequest, notFound, conflict } = require('../utils/errors');
const { normalizeUrl, parseHttpUrl } = require('../utils/normalizeUrl');
const { fetchMetadata } = require('../services/metadata');
const { setLinkTags, addLinkTags } = require('../services/tags');
const { getLinkById, assertFolderOwned, listLinks } = require('../services/links');
const { KINDS } = require('../services/linkTypes');
const { getToday, getProgress, timeZone } = require('../services/today');

const PROGRESS = ['todo', 'doing', 'done'];

const router = express.Router();

const idParam = z.object({ id: z.coerce.number().int().positive() });
const boolString = z.enum(['true', 'false']).transform((v) => v === 'true');

const listQuery = z.object({
  search: z.string().trim().max(200).optional(),
  tag: z.string().trim().max(50).optional(),
  folderId: z.union([z.literal('none'), z.coerce.number().int().positive()]).optional(),
  favorite: boolString.optional(),
  archived: boolString.optional(),
  status: z.enum(['ok', 'broken', 'unknown', 'blocked']).optional(),
  kind: z.enum(KINDS).optional(),
  progress: z.enum(PROGRESS).optional(),
  inbox: boolString.optional(),
  reminder: boolString.optional(),
  sort: z.enum(['newest', 'oldest', 'title', 'popular']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const createSchema = z.object({
  url: z.string().trim().min(1).max(2048),
  title: z.string().trim().max(300).optional(),
  notes: z.string().max(5000).optional(),
  folderId: z.number().int().positive().nullable().optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
  isFavorite: z.boolean().optional(),
  progress: z.enum(PROGRESS).optional(),
  inbox: z.boolean().optional(),
  summary: z.string().trim().max(500).optional(),
});

const updateSchema = z.object({
  title: z.string().trim().max(300).optional(),
  description: z.string().max(1000).nullable().optional(),
  notes: z.string().max(5000).nullable().optional(),
  folderId: z.number().int().positive().nullable().optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
  isFavorite: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  progress: z.enum(PROGRESS).optional(),
  inbox: z.boolean().optional(),
  summary: z.string().trim().max(500).nullable().optional(),
  remindAt: z.string().datetime({ offset: true }).nullable().optional(),
}).refine((obj) => Object.keys(obj).length > 0, 'Provide at least one field to update');

const bulkSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(200),
  action: z.enum(['delete', 'archive', 'unarchive', 'favorite', 'unfavorite', 'move', 'addTags', 'markTodo', 'markDoing', 'markDone', 'keep']),
  folderId: z.number().int().positive().nullable().optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
});

// GET /api/links
router.get('/', validate({ query: listQuery }), asyncHandler(async (req, res) => {
  res.json(await listLinks(req.user.id, req.validatedQuery));
}));

// GET /api/links/stats
router.get('/stats', asyncHandler(async (req, res) => {
  const { rows } = await db.query(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE is_favorite)::int AS favorites,
            COUNT(*) FILTER (WHERE is_archived)::int AS archived,
            COUNT(*) FILTER (WHERE status = 'broken')::int AS broken,
            COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '7 days')::int AS "addedThisWeek",
            COUNT(*) FILTER (WHERE NOT is_archived AND progress = 'todo')::int AS todo,
            COUNT(*) FILTER (WHERE NOT is_archived AND progress = 'doing')::int AS doing,
            COUNT(*) FILTER (WHERE NOT is_archived AND progress = 'done')::int AS done,
            COUNT(*) FILTER (WHERE done_at > NOW() - INTERVAL '7 days')::int AS "doneThisWeek",
            COUNT(*) FILTER (WHERE inbox AND NOT is_archived)::int AS inbox,
            COUNT(*) FILTER (WHERE remind_at IS NOT NULL AND NOT is_archived AND progress <> 'done')::int AS reminders
     FROM links WHERE user_id = $1`,
    [req.user.id],
  );
  const top = await db.query(
    `SELECT id, title, url, favicon, click_count AS "clickCount" FROM links
     WHERE user_id = $1 AND click_count > 0 ORDER BY click_count DESC LIMIT 5`,
    [req.user.id],
  );
  const kinds = await db.query(
    `SELECT kind, COUNT(*)::int AS count FROM links WHERE user_id = $1 AND NOT is_archived GROUP BY kind`,
    [req.user.id],
  );
  res.json({
    ...rows[0],
    kinds: Object.fromEntries(kinds.rows.map((r) => [r.kind, r.count])),
    mostOpened: top.rows,
  });
}));

const tzQuery = z.object({ tz: z.string().max(64).optional() });

// GET /api/links/today — what to do next, for the Home page
router.get('/today', validate({ query: tzQuery }), asyncHandler(async (req, res) => {
  res.json(await getToday(req.user.id, timeZone(req.validatedQuery.tz)));
}));

// GET /api/links/progress — streak, weekly goal, activity and per-folder progress
router.get('/progress', validate({ query: tzQuery }), asyncHandler(async (req, res) => {
  res.json(await getProgress(req.user.id, timeZone(req.validatedQuery.tz)));
}));

// GET /api/links/preview?url= — fetch page info without saving (used by the "Add link" dialog)
router.get(
  '/preview',
  validate({ query: z.object({ url: z.string().trim().min(1).max(2048) }) }),
  asyncHandler(async (req, res) => {
    const url = parseHttpUrl(req.validatedQuery.url);
    if (!url) throw badRequest('Please provide a valid http(s) URL');
    const dup = await db.query(
      'SELECT id FROM links WHERE user_id = $1 AND normalized_url = $2',
      [req.user.id, normalizeUrl(url)],
    );
    const meta = await fetchMetadata(url);
    res.json({
      url, title: meta.title, description: meta.description, favicon: meta.favicon, image: meta.image,
      status: meta.status, kind: meta.kind, meta: meta.meta, alreadySavedId: dup.rows[0]?.id ?? null,
    });
  }),
);

// GET /api/links/:id
router.get('/:id', validate({ params: idParam }), asyncHandler(async (req, res) => {
  const link = await getLinkById(req.user.id, req.params.id);
  if (!link) throw notFound('Link not found');
  res.json(link);
}));

// POST /api/links — saves a link and auto-fetches its metadata
router.post('/', validate({ body: createSchema }), asyncHandler(async (req, res) => {
  const url = parseHttpUrl(req.body.url);
  if (!url) throw badRequest('Please provide a valid http(s) URL');
  const normalized = normalizeUrl(url);

  const dup = await db.query('SELECT id FROM links WHERE user_id = $1 AND normalized_url = $2', [req.user.id, normalized]);
  if (dup.rowCount) {
    throw conflict('You already saved this link', { existingId: dup.rows[0].id });
  }
  await assertFolderOwned(req.user.id, req.body.folderId);

  const meta = await fetchMetadata(url);

  const linkId = await db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO links (user_id, folder_id, url, normalized_url, title, description, favicon, image, notes,
                          is_favorite, status, last_checked_at, kind, meta, progress, done_at, enriched_at, inbox, summary)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW(),$12,$13,$14,$15,NOW(),$16,$17) RETURNING id`,
      [req.user.id, req.body.folderId ?? null, url, normalized, req.body.title || meta.title, meta.description,
        meta.favicon, meta.image, req.body.notes ?? null, req.body.isFavorite ?? false, meta.status,
        meta.kind, JSON.stringify(meta.meta || {}), req.body.progress || 'todo',
        req.body.progress === 'done' ? new Date() : null, Boolean(req.body.inbox) && !req.body.folderId, req.body.summary || null],
    );
    if (req.body.tags) await setLinkTags(client, req.user.id, rows[0].id, req.body.tags);
    return rows[0].id;
  });

  res.status(201).json(await getLinkById(req.user.id, linkId));
}));

// PATCH /api/links/:id
router.patch('/:id', validate({ params: idParam, body: updateSchema }), asyncHandler(async (req, res) => {
  const existing = await getLinkById(req.user.id, req.params.id);
  if (!existing) throw notFound('Link not found');
  if (req.body.folderId !== undefined) await assertFolderOwned(req.user.id, req.body.folderId);

  const columns = {
    title: 'title', description: 'description', notes: 'notes', summary: 'summary',
    folderId: 'folder_id', isFavorite: 'is_favorite', isArchived: 'is_archived',
  };

  await db.withTransaction(async (client) => {
    const sets = [];
    const params = [];
    for (const [key, column] of Object.entries(columns)) {
      if (req.body[key] !== undefined) {
        params.push(req.body[key]);
        sets.push(`${column} = $${params.length}`);
      }
    }
    if (req.body.inbox !== undefined) {
      params.push(req.body.inbox);
      sets.push(`inbox = $${params.length}`);
    } else if (req.body.folderId) {
      sets.push('inbox = FALSE'); // filing a link into a folder takes it out of the Inbox
    }
    if (req.body.remindAt !== undefined) {
      params.push(req.body.remindAt);
      sets.push(`remind_at = $${params.length}::timestamptz`);
    }
    if (req.body.progress !== undefined) {
      params.push(req.body.progress);
      sets.push(`progress = $${params.length}::varchar`);
      sets.push(`done_at = CASE WHEN $${params.length}::varchar = 'done' THEN COALESCE(done_at, NOW()) ELSE NULL END`);
      if (req.body.progress === 'done' && req.body.remindAt === undefined) sets.push('remind_at = NULL');
    }
    if (sets.length) {
      params.push(req.params.id, req.user.id);
      await client.query(
        `UPDATE links SET ${sets.join(', ')}, updated_at = NOW()
         WHERE id = $${params.length - 1} AND user_id = $${params.length}`,
        params,
      );
    }
    if (req.body.tags) await setLinkTags(client, req.user.id, req.params.id, req.body.tags);
  });

  res.json(await getLinkById(req.user.id, req.params.id));
}));

// DELETE /api/links/:id
router.delete('/:id', validate({ params: idParam }), asyncHandler(async (req, res) => {
  const { rowCount } = await db.query('DELETE FROM links WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
  if (!rowCount) throw notFound('Link not found');
  res.status(204).end();
}));

// POST /api/links/:id/refresh — re-fetch metadata
router.post('/:id/refresh', validate({ params: idParam }), asyncHandler(async (req, res) => {
  const link = await getLinkById(req.user.id, req.params.id);
  if (!link) throw notFound('Link not found');
  const meta = await fetchMetadata(link.url);
  await db.query(
    `UPDATE links SET title = COALESCE($1, title), description = COALESCE($2, description),
            favicon = COALESCE($3, favicon), image = COALESCE($4, image),
            status = $5, kind = $8, meta = $9, last_checked_at = NOW(), enriched_at = NOW(), updated_at = NOW()
     WHERE id = $6 AND user_id = $7`,
    [meta.title, meta.description, meta.favicon, meta.image, meta.status, req.params.id, req.user.id,
      meta.kind, JSON.stringify(meta.meta || {})],
  );
  res.json(await getLinkById(req.user.id, req.params.id));
}));

// POST /api/links/:id/click — track opens
router.post('/:id/click', validate({ params: idParam }), asyncHandler(async (req, res) => {
  const { rows } = await db.query(
    'UPDATE links SET click_count = click_count + 1 WHERE id = $1 AND user_id = $2 RETURNING click_count',
    [req.params.id, req.user.id],
  );
  if (!rows[0]) throw notFound('Link not found');
  res.json({ clickCount: rows[0].click_count });
}));

// POST /api/links/bulk — act on many links at once
router.post('/bulk', validate({ body: bulkSchema }), asyncHandler(async (req, res) => {
  const { ids, action, folderId, tags } = req.body;
  const uid = req.user.id;

  const affected = await db.withTransaction(async (client) => {
    const simple = {
      delete: 'DELETE FROM links WHERE user_id = $1 AND id = ANY($2::int[])',
      archive: 'UPDATE links SET is_archived = TRUE, updated_at = NOW() WHERE user_id = $1 AND id = ANY($2::int[])',
      unarchive: 'UPDATE links SET is_archived = FALSE, updated_at = NOW() WHERE user_id = $1 AND id = ANY($2::int[])',
      favorite: 'UPDATE links SET is_favorite = TRUE, updated_at = NOW() WHERE user_id = $1 AND id = ANY($2::int[])',
      unfavorite: 'UPDATE links SET is_favorite = FALSE, updated_at = NOW() WHERE user_id = $1 AND id = ANY($2::int[])',
      markTodo: "UPDATE links SET progress = 'todo', done_at = NULL, updated_at = NOW() WHERE user_id = $1 AND id = ANY($2::int[])",
      markDoing: "UPDATE links SET progress = 'doing', done_at = NULL, updated_at = NOW() WHERE user_id = $1 AND id = ANY($2::int[])",
      keep: 'UPDATE links SET inbox = FALSE, updated_at = NOW() WHERE user_id = $1 AND id = ANY($2::int[])',
      markDone: "UPDATE links SET progress = 'done', done_at = COALESCE(done_at, NOW()), updated_at = NOW() WHERE user_id = $1 AND id = ANY($2::int[])",
    };
    if (simple[action]) return (await client.query(simple[action], [uid, ids])).rowCount;

    if (action === 'move') {
      if (folderId === undefined) throw badRequest('folderId is required for move');
      await assertFolderOwned(uid, folderId, client);
      return (await client.query(
        'UPDATE links SET folder_id = $3, inbox = (inbox AND $3::int IS NULL), updated_at = NOW() WHERE user_id = $1 AND id = ANY($2::int[])',
        [uid, ids, folderId],
      )).rowCount;
    }

    // addTags
    if (!tags?.length) throw badRequest('tags are required for addTags');
    const owned = await client.query('SELECT id FROM links WHERE user_id = $1 AND id = ANY($2::int[])', [uid, ids]);
    for (const { id } of owned.rows) await addLinkTags(client, uid, id, tags);
    return owned.rowCount;
  });

  res.json({ action, affected });
}));

module.exports = router;
