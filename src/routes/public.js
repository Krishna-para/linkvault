const express = require('express');
const { z } = require('zod');
const db = require('../db');
const { validate } = require('../middleware');
const { asyncHandler, notFound } = require('../utils/errors');

const router = express.Router();
const slugParam = z.object({ slug: z.string().regex(/^[A-Za-z0-9_-]{6,32}$/) });

// GET /api/public/collections/:slug — anyone can view a public folder (no login)
router.get('/collections/:slug', validate({ params: slugParam }), asyncHandler(async (req, res) => {
  const { rows: folders } = await db.query(
    `SELECT f.id, f.name, f.created_at, u.name AS owner
     FROM folders f JOIN users u ON u.id = f.user_id
     WHERE f.slug = $1 AND f.is_public = TRUE`,
    [req.params.slug],
  );
  const folder = folders[0];
  if (!folder) throw notFound('Collection not found');

  // Only expose safe fields — no private notes, click counts or archived links
  const { rows: links } = await db.query(
    `SELECT l.url, l.title, l.description, l.favicon, l.image, l.kind, l.meta, l.created_at AS "createdAt",
            COALESCE(array_agg(t.name ORDER BY t.name) FILTER (WHERE t.id IS NOT NULL), '{}') AS tags
     FROM links l
     LEFT JOIN link_tags lt ON lt.link_id = l.id
     LEFT JOIN tags t ON t.id = lt.tag_id
     WHERE l.folder_id = $1 AND NOT l.is_archived
     GROUP BY l.id ORDER BY l.created_at DESC`,
    [folder.id],
  );

  res.json({ name: folder.name, owner: folder.owner, createdAt: folder.created_at, links });
}));

module.exports = router;
