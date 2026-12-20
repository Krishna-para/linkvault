const express = require('express');
const { z } = require('zod');
const { rateLimit } = require('express-rate-limit');
const config = require('../config');
const db = require('../db');
const { validate } = require('../middleware');
const { asyncHandler, badRequest, notFound } = require('../utils/errors');
const { parseHttpUrl } = require('../utils/normalizeUrl');
const { fetchMetadata } = require('../services/metadata');
const { getLinkById } = require('../services/links');
const ai = require('../services/ai');

const router = express.Router();

// GET /api/ai/status — lets the app hide AI buttons when no key is set
router.get('/status', (req, res) => res.json({ enabled: ai.isEnabled() }));

// Demo accounts share a small AI allowance per network address, so the free Gemini quota stays safe
const demoAiLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: config.isTest ? 1000 : config.demo.aiPerHour,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'The demo has used its AI allowance for this hour. Make your own free account for more.' },
});
router.use((req, res, next) => (req.user.demo && req.path !== '/status' ? demoAiLimiter(req, res, next) : next()));

// Everything below calls Gemini: keep each user inside a fair share of the free quota
router.use(rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: config.isTest ? 1000 : config.ai.requestsPerHour,
  keyGenerator: (req) => `ai:${req.user.id}`,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'You have used AI a lot this hour. Try again a bit later.' },
}));

async function userContext(userId) {
  const [folders, tags] = await Promise.all([
    db.query('SELECT id, name FROM folders WHERE user_id = $1 ORDER BY lower(name)', [userId]),
    db.query(
      `SELECT t.name FROM tags t JOIN link_tags lt ON lt.tag_id = t.id WHERE t.user_id = $1
       GROUP BY t.name ORDER BY COUNT(*) DESC LIMIT 60`,
      [userId],
    ),
  ]);
  return { folders: folders.rows, tags: tags.rows.map((r) => r.name) };
}

// POST /api/ai/suggest { url } — summary, tags and folder for a link you're about to save
router.post('/suggest', validate({ body: z.object({ url: z.string().trim().min(1).max(2048) }) }), asyncHandler(async (req, res) => {
  const url = parseHttpUrl(req.body.url);
  if (!url) throw badRequest('Please provide a valid http(s) URL');
  const [page, ctx] = await Promise.all([fetchMetadata(url), userContext(req.user.id)]);
  res.json(await ai.suggestForLink({ ...page, url }, ctx.folders, ctx.tags));
}));

const idParam = z.object({ id: z.coerce.number().int().positive() });

// POST /api/ai/links/:id/summarize — write a summary for a saved link
router.post('/links/:id/summarize', validate({ params: idParam }), asyncHandler(async (req, res) => {
  const link = await getLinkById(req.user.id, req.params.id);
  if (!link) throw notFound('Link not found');
  const [page, ctx] = await Promise.all([fetchMetadata(link.url), userContext(req.user.id)]);
  const result = await ai.suggestForLink(
    { ...page, url: link.url, title: link.title || page.title, kind: link.kind, meta: { ...page.meta, ...link.meta } },
    ctx.folders, ctx.tags,
  );
  await db.query('UPDATE links SET summary = $1, updated_at = NOW() WHERE id = $2 AND user_id = $3', [result.summary, link.id, req.user.id]);
  res.json({ link: await getLinkById(req.user.id, link.id), suggestedTags: result.tags.filter((t) => !link.tags.includes(t)), suggestedFolderId: result.folderId });
}));

// POST /api/ai/inbox/sort — suggest a folder for each Inbox link (nothing is moved until you confirm)
router.post('/inbox/sort', asyncHandler(async (req, res) => {
  const [{ rows }, ctx] = await Promise.all([
    db.query(
      `SELECT id, url, title, description, kind FROM links
       WHERE user_id = $1 AND inbox AND NOT is_archived ORDER BY created_at DESC LIMIT 25`,
      [req.user.id],
    ),
    userContext(req.user.id),
  ]);
  if (!ctx.folders.length) throw badRequest('Create a folder first, then AI can sort your Inbox into it.');
  res.json({ suggestions: await ai.sortIntoFolders(rows, ctx.folders) });
}));

module.exports = router;
