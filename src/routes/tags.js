const express = require('express');
const { z } = require('zod');
const db = require('../db');
const { validate } = require('../middleware');
const { asyncHandler, notFound, conflict } = require('../utils/errors');

const router = express.Router();
const idParam = z.object({ id: z.coerce.number().int().positive() });
const renameSchema = z.object({
  name: z.string().trim().min(1).max(50).transform((n) => n.toLowerCase().replace(/\s+/g, '-')),
});

// GET /api/tags — all tags with usage counts
router.get('/', asyncHandler(async (req, res) => {
  const { rows } = await db.query(
    `SELECT t.id, t.name, COUNT(lt.link_id)::int AS "linkCount"
     FROM tags t LEFT JOIN link_tags lt ON lt.tag_id = t.id
     WHERE t.user_id = $1 GROUP BY t.id ORDER BY "linkCount" DESC, t.name`,
    [req.user.id],
  );
  res.json(rows);
}));

router.patch('/:id', validate({ params: idParam, body: renameSchema }), asyncHandler(async (req, res) => {
  try {
    const { rows } = await db.query(
      'UPDATE tags SET name = $1 WHERE id = $2 AND user_id = $3 RETURNING id, name',
      [req.body.name, req.params.id, req.user.id],
    );
    if (!rows[0]) throw notFound('Tag not found');
    res.json(rows[0]);
  } catch (err) {
    if (err.code === '23505') throw conflict('A tag with this name already exists');
    throw err;
  }
}));

router.delete('/:id', validate({ params: idParam }), asyncHandler(async (req, res) => {
  const { rowCount } = await db.query('DELETE FROM tags WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
  if (!rowCount) throw notFound('Tag not found');
  res.status(204).end();
}));

module.exports = router;
