const express = require('express');
const { z } = require('zod');
const db = require('../db');
const { validate, optionalAuth } = require('../middleware');
const { asyncHandler, notFound } = require('../utils/errors');

const router = express.Router();
const slugParam = z.object({ slug: z.string().regex(/^[A-Za-z0-9_-]{6,32}$/) });

/** "Asha Verma" → "Asha V." — Explore and shared pages never show full names or emails. */
const shortName = (name) => {
  const [first, ...rest] = String(name || 'Someone').trim().split(/\s+/);
  return rest.length ? `${first} ${rest.at(-1)[0].toUpperCase()}.` : first;
};

// GET /api/public/collections/:slug — anyone can view a public folder (no login)
router.get('/collections/:slug', optionalAuth, validate({ params: slugParam }), asyncHandler(async (req, res) => {
  const { rows: folders } = await db.query(
    `SELECT f.*, u.name AS owner FROM folders f JOIN users u ON u.id = f.user_id
     WHERE f.slug = $1 AND f.is_public = TRUE`,
    [req.params.slug],
  );
  const folder = folders[0];
  if (!folder) throw notFound('Collection not found');
  const mine = req.user?.id === folder.user_id;
  if (!mine) await db.query('UPDATE folders SET view_count = view_count + 1 WHERE id = $1', [folder.id]);

  // Only expose safe fields — no private notes, progress, click counts or archived links
  const { rows: links } = await db.query(
    `SELECT l.url, l.title, l.description, l.summary, l.favicon, l.image, l.kind, l.meta, l.created_at AS "createdAt",
            COALESCE(array_agg(t.name ORDER BY t.name) FILTER (WHERE t.id IS NOT NULL), '{}') AS tags
     FROM links l
     LEFT JOIN link_tags lt ON lt.link_id = l.id
     LEFT JOIN tags t ON t.id = lt.tag_id
     WHERE l.folder_id = $1 AND NOT l.is_archived
     GROUP BY l.id ORDER BY l.created_at ASC`,
    [folder.id],
  );

  // for a signed-in visitor: which of these links they already have
  let saved = [];
  if (req.user && !mine && links.length) {
    const r = await db.query(
      `SELECT l2.url FROM links l2 JOIN links l1 ON l1.normalized_url = l2.normalized_url
       WHERE l1.folder_id = $1 AND l2.user_id = $2`,
      [folder.id, req.user.id],
    );
    saved = r.rows.map((x) => x.url);
  }

  res.json({
    name: folder.name,
    emoji: folder.emoji,
    color: folder.color,
    description: folder.description,
    owner: shortName(folder.owner),
    createdAt: folder.created_at,
    viewCount: folder.view_count + (mine ? 0 : 1),
    copyCount: folder.copy_count,
    listed: folder.is_listed,
    mine,
    links: links.map((l) => ({ ...l, saved: saved.includes(l.url) })),
  });
}));

const exploreQuery = z.object({
  search: z.string().trim().max(100).optional(),
  sort: z.enum(['popular', 'new']).default('popular'),
  page: z.coerce.number().int().min(1).max(50).default(1),
});

// GET /api/public/explore — collections people chose to list on Explore
router.get('/explore', validate({ query: exploreQuery }), asyncHandler(async (req, res) => {
  const { search, sort, page } = req.validatedQuery;
  const limit = 24;
  const params = [];
  let where = 'f.is_public AND f.is_listed';
  if (search) {
    params.push(`%${search.replace(/[%_\\]/g, '\\$&')}%`);
    where += ` AND (f.name ILIKE $${params.length} OR f.description ILIKE $${params.length}
      OR EXISTS (SELECT 1 FROM links lx JOIN link_tags ltx ON ltx.link_id = lx.id JOIN tags tx ON tx.id = ltx.tag_id
                 WHERE lx.folder_id = f.id AND tx.name ILIKE $${params.length}))`;
  }
  const order = sort === 'new' ? 'f.listed_at DESC' : '(f.copy_count * 5 + f.view_count) DESC, f.listed_at DESC';
  params.push(limit + 1, (page - 1) * limit);

  const { rows } = await db.query(
    `SELECT f.slug, f.name, f.emoji, f.color, f.description, f.copy_count, f.view_count, u.name AS owner,
            COUNT(l.id)::int AS link_count
     FROM folders f
     JOIN users u ON u.id = f.user_id
     JOIN links l ON l.folder_id = f.id AND NOT l.is_archived
     WHERE ${where}
     GROUP BY f.id, u.name
     ORDER BY ${order}
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  const page1 = rows.slice(0, limit);

  // up to three covers per collection for the card mosaic, and how many of each type it has
  const slugs = page1.map((r) => r.slug);
  const kinds = slugs.length ? (await db.query(
    `SELECT f.slug, l.kind, COUNT(*)::int AS n FROM folders f JOIN links l ON l.folder_id = f.id AND NOT l.is_archived
     WHERE f.slug = ANY($1) GROUP BY f.slug, l.kind ORDER BY n DESC`,
    [slugs],
  )).rows : [];
  const covers = slugs.length ? (await db.query(
    `SELECT f.slug, x.url, x.title, x.image, x.kind, x.meta FROM folders f
     CROSS JOIN LATERAL (
       SELECT url, title, image, kind, meta FROM links
       WHERE folder_id = f.id AND NOT is_archived
       ORDER BY (image IS NOT NULL OR kind = 'youtube') DESC, created_at ASC LIMIT 3
     ) x WHERE f.slug = ANY($1)`,
    [slugs],
  )).rows : [];

  res.json({
    data: page1.map((r) => ({
      slug: r.slug,
      name: r.name,
      emoji: r.emoji,
      color: r.color,
      description: r.description,
      owner: shortName(r.owner),
      linkCount: r.link_count,
      copyCount: r.copy_count,
      viewCount: r.view_count,
      kinds: Object.fromEntries(kinds.filter((k) => k.slug === r.slug).map((k) => [k.kind, k.n])),
      covers: covers.filter((c) => c.slug === r.slug).map(({ slug, ...c }) => c),
    })),
    hasMore: rows.length > limit,
  });
}));

module.exports = { router, shortName };
