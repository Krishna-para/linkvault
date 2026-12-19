const express = require('express');
const multer = require('multer');
const config = require('../config');
const { z } = require('zod');
const db = require('../db');
const { validate } = require('../middleware');
const { asyncHandler, badRequest } = require('../utils/errors');
const { normalizeUrl } = require('../utils/normalizeUrl');
const { parseBookmarksHtml, buildBookmarksHtml } = require('../services/bookmarks');
const { LINK_SELECT, serializeLink } = require('../services/links');
const { detectFromUrl } = require('../services/linkTypes');
const { enrichSoon } = require('../jobs/enrich');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

const MAX_IMPORT = 5000;

// POST /api/transfer/import — upload a browser bookmarks .html file (field name: "file")
router.post('/import', upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) throw badRequest('Upload a bookmarks HTML file in the "file" field');
  const bookmarks = parseBookmarksHtml(req.file.buffer.toString('utf8')).slice(0, MAX_IMPORT);
  if (!bookmarks.length) throw badRequest('No bookmarks found in this file');

  const uid = req.user.id;
  const summary = await db.withTransaction(async (client) => {
    // Create any folders that don't exist yet
    const folderNames = [...new Set(bookmarks.map((b) => b.folder).filter(Boolean))];
    const folderIds = new Map();
    if (folderNames.length) {
      const { rows } = await client.query(
        `INSERT INTO folders (user_id, name) SELECT $1, unnest($2::text[])
         ON CONFLICT (user_id, name) DO UPDATE SET name = EXCLUDED.name RETURNING id, name`,
        [uid, folderNames],
      );
      rows.forEach((r) => folderIds.set(r.name, r.id));
    }

    let imported = 0;
    let skipped = 0;
    for (const b of bookmarks) {
      let normalized;
      try {
        normalized = normalizeUrl(b.url);
      } catch {
        skipped++;
        continue;
      }
      const { rowCount } = await client.query(
        `INSERT INTO links (user_id, folder_id, url, normalized_url, title, favicon, created_at, kind, meta)
         VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, NOW()), $8, $9)
         ON CONFLICT (user_id, normalized_url) DO NOTHING`,
        [uid, b.folder ? folderIds.get(b.folder) : null, b.url, normalized,
          b.title || new URL(b.url).hostname, `${new URL(b.url).origin}/favicon.ico`, b.addedAt,
          detectFromUrl(b.url).kind, JSON.stringify(detectFromUrl(b.url).meta)],
      );
      if (rowCount) imported++;
      else skipped++;
    }
    return { found: bookmarks.length, imported, skipped, foldersCreated: folderNames.length };
  });

  // fill in video lengths, stars, reading times… in the background
  if (summary.imported && !config.isTest) enrichSoon({ userId: uid });
  res.status(201).json(summary);
}));

// GET /api/transfer/export?format=json|csv|html
router.get(
  '/export',
  validate({ query: z.object({ format: z.enum(['json', 'csv', 'html']).default('json') }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await db.query(
      `${LINK_SELECT} WHERE l.user_id = $1 GROUP BY l.id, f.id ORDER BY l.created_at DESC`,
      [req.user.id],
    );
    const links = rows.map(serializeLink);
    const stamp = new Date().toISOString().slice(0, 10);
    const { format } = req.validatedQuery;

    if (format === 'json') {
      res.setHeader('Content-Disposition', `attachment; filename="linkvault-${stamp}.json"`);
      return res.json({ exportedAt: new Date().toISOString(), count: links.length, links });
    }

    if (format === 'csv') {
      const esc = (v) => {
        let s = v == null ? '' : String(v);
        if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // prevent CSV/formula injection in Excel
        return `"${s.replace(/"/g, '""')}"`;
      };
      const header = ['url', 'title', 'description', 'notes', 'folder', 'tags', 'type', 'progress', 'favorite', 'archived', 'status', 'created_at'];
      const lines = links.map((l) => [l.url, l.title, l.description, l.notes, l.folderName, l.tags.join(';'),
        l.kind, l.progress, l.isFavorite, l.isArchived, l.status, new Date(l.createdAt).toISOString()].map(esc).join(','));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="linkvault-${stamp}.csv"`);
      return res.send([header.join(','), ...lines].join('\n'));
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="linkvault-${stamp}.html"`);
    return res.send(buildBookmarksHtml(links));
  }),
);

module.exports = router;
