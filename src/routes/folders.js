const express = require('express');
const { z } = require('zod');
const { nanoid } = require('nanoid');
const db = require('../db');
const { validate } = require('../middleware');
const { asyncHandler, notFound, conflict } = require('../utils/errors');

const router = express.Router();

const idParam = z.object({ id: z.coerce.number().int().positive() });
const COLORS = ['indigo', 'sky', 'teal', 'lime', 'amber', 'orange', 'rose', 'violet', 'slate'];
const color = z.enum(COLORS);
// one emoji (may be several code points, e.g. flags or skin tones); empty string clears it
const emoji = z.string().trim().max(16).regex(/^(\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u200d\ufe0f\u{1F3FB}-\u{1F3FF}])*$/u, 'Choose an emoji');
const createSchema = z.object({ name: z.string().trim().min(1).max(100), color: color.optional(), emoji: emoji.optional() });
const updateSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  isPublic: z.boolean().optional(),
  isListed: z.boolean().optional(),
  description: z.string().trim().max(300).nullable().optional(),
  color: color.optional(),
  emoji: emoji.optional(),
}).refine((o) => Object.keys(o).length > 0, 'Provide at least one field to update');

const serialize = (f) => ({
  id: f.id,
  name: f.name,
  color: f.color || 'indigo',
  emoji: f.emoji || null,
  isPublic: f.is_public,
  slug: f.slug,
  publicUrl: f.is_public && f.slug ? `/c/${f.slug}` : null,
  isListed: Boolean(f.is_public && f.is_listed),
  description: f.description || null,
  viewCount: f.view_count ?? 0,
  copyCount: f.copy_count ?? 0,
  copiedFrom: f.copied_from ?? null,
  linkCount: f.link_count ?? 0,
  doneCount: f.done_count ?? 0,
  createdAt: f.created_at,
});

router.get('/', asyncHandler(async (req, res) => {
  const { rows } = await db.query(
    `SELECT f.*, COUNT(l.id) FILTER (WHERE NOT l.is_archived)::int AS link_count,
            COUNT(l.id) FILTER (WHERE NOT l.is_archived AND l.progress = 'done')::int AS done_count
     FROM folders f LEFT JOIN links l ON l.folder_id = f.id
     WHERE f.user_id = $1 GROUP BY f.id ORDER BY lower(f.name)`,
    [req.user.id],
  );
  res.json(rows.map(serialize));
}));

router.post('/', validate({ body: createSchema }), asyncHandler(async (req, res) => {
  try {
    const { rows } = await db.query(
      'INSERT INTO folders (user_id, name, color, emoji) VALUES ($1, $2, $3, $4) RETURNING *',
      [req.user.id, req.body.name, req.body.color || 'indigo', req.body.emoji || null],
    );
    res.status(201).json(serialize(rows[0]));
  } catch (err) {
    if (err.code === '23505') throw conflict('A folder with this name already exists');
    throw err;
  }
}));

// PATCH — rename, recolour, share publicly, list on Explore. Making a folder public generates a share slug.
router.patch('/:id', validate({ params: idParam, body: updateSchema }), asyncHandler(async (req, res) => {
  if (req.user.demo && (req.body.isPublic || req.body.isListed)) {
    return res.status(403).json({ error: 'Public sharing is turned off in the demo. Make your own free account to share lists.', code: 'DEMO' });
  }
  const { rows: found } = await db.query('SELECT * FROM folders WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
  if (!found[0]) throw notFound('Folder not found');

  const f = found[0];
  const name = req.body.name ?? f.name;
  const isPublic = req.body.isPublic ?? f.is_public;
  // listing on Explore needs a public link; making a folder private also takes it off Explore
  const isListed = isPublic && (req.body.isListed ?? f.is_listed);
  const listedAt = isListed ? f.listed_at || new Date() : null;
  const folderColor = req.body.color ?? f.color;
  const folderEmoji = req.body.emoji === undefined ? f.emoji : req.body.emoji || null;
  const description = req.body.description === undefined ? f.description : req.body.description || null;
  const slug = isPublic ? f.slug || nanoid(10) : f.slug;

  try {
    const { rows } = await db.query(
      `UPDATE folders SET name = $1, is_public = $2, slug = $3, color = $4, emoji = $5,
              is_listed = $6, listed_at = $7, description = $8
       WHERE id = $9 RETURNING *`,
      [name, isPublic, slug, folderColor, folderEmoji, isListed, listedAt, description, req.params.id],
    );
    res.json(serialize(rows[0]));
  } catch (err) {
    if (err.code === '23505') throw conflict('A folder with this name already exists');
    throw err;
  }
}));

// DELETE — links inside are kept and become "unfiled" (ON DELETE SET NULL)
router.delete('/:id', validate({ params: idParam }), asyncHandler(async (req, res) => {
  const { rowCount } = await db.query('DELETE FROM folders WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
  if (!rowCount) throw notFound('Folder not found');
  res.status(204).end();
}));

module.exports = router;
