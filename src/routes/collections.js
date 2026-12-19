const express = require('express');
const { z } = require('zod');
const db = require('../db');
const config = require('../config');
const { validate } = require('../middleware');
const { asyncHandler, badRequest, notFound } = require('../utils/errors');
const { setLinkTags } = require('../services/tags');

const router = express.Router();
const slugParam = z.object({ slug: z.string().regex(/^[A-Za-z0-9_-]{6,32}$/) });

/** "DSA roadmap" → "DSA roadmap (2)" if you already have a folder with that name. */
async function freeFolderName(client, userId, name) {
  const { rows } = await client.query('SELECT name FROM folders WHERE user_id = $1', [userId]);
  const taken = new Set(rows.map((r) => r.name.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  for (let i = 2; ; i++) {
    const candidate = `${name.slice(0, 92)} (${i})`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

// POST /api/collections/:slug/copy — copy someone's public collection into a new folder of yours
router.post('/:slug/copy', validate({ params: slugParam }), asyncHandler(async (req, res) => {
  const uid = req.user.id;
  const { rows: found } = await db.query('SELECT * FROM folders WHERE slug = $1 AND is_public', [req.params.slug]);
  const source = found[0];
  if (!source) throw notFound('Collection not found');
  if (source.user_id === uid) throw badRequest('This collection is already yours.');

  const result = await db.withTransaction(async (client) => {
    const { rows: links } = await client.query(
      `SELECT l.*, COALESCE(array_agg(t.name) FILTER (WHERE t.id IS NOT NULL), '{}') AS tag_names
       FROM links l LEFT JOIN link_tags lt ON lt.link_id = l.id LEFT JOIN tags t ON t.id = lt.tag_id
       WHERE l.folder_id = $1 AND NOT l.is_archived GROUP BY l.id ORDER BY l.created_at ASC LIMIT 500`,
      [source.id],
    );
    const { rows: [{ count }] } = await client.query('SELECT COUNT(*)::int AS count FROM links WHERE user_id = $1', [uid]);
    const { rows: mineRows } = await client.query(
      'SELECT normalized_url FROM links WHERE user_id = $1 AND normalized_url = ANY($2)',
      [uid, links.map((l) => l.normalized_url)],
    );
    const already = new Set(mineRows.map((r) => r.normalized_url));
    const fresh = links.filter((l) => !already.has(l.normalized_url));
    if (count + fresh.length > config.maxLinksPerUser) throw badRequest(`Copying would go over your limit of ${config.maxLinksPerUser} links.`);

    const name = await freeFolderName(client, uid, source.name);
    const { rows: [folder] } = await client.query(
      `INSERT INTO folders (user_id, name, color, emoji, description, copied_from)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [uid, name, source.color, source.emoji, source.description, source.id],
    );

    for (const l of fresh) {
      const { rows: [created] } = await client.query(
        `INSERT INTO links (user_id, folder_id, url, normalized_url, title, description, favicon, image, summary,
                            status, last_checked_at, kind, meta, progress, enriched_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'todo',$14) RETURNING id`,
        [uid, folder.id, l.url, l.normalized_url, l.title, l.description, l.favicon, l.image, l.summary,
          l.status, l.last_checked_at, l.kind, JSON.stringify(l.meta || {}), l.enriched_at],
      );
      if (l.tag_names.length) await setLinkTags(client, uid, created.id, l.tag_names);
    }
    await client.query('UPDATE folders SET copy_count = copy_count + 1 WHERE id = $1', [source.id]);
    return { folder, added: fresh.length, skipped: links.length - fresh.length };
  });

  res.status(201).json({
    folder: { id: result.folder.id, name: result.folder.name, emoji: result.folder.emoji },
    added: result.added,
    skipped: result.skipped,
  });
}));

module.exports = router;
