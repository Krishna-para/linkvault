/**
 * Background enrichment: fills in smart-type facts (YouTube duration, GitHub stars,
 * LeetCode difficulty, reading time…) for links that haven't been analysed yet —
 * links saved before this feature existed, and imported bookmarks.
 *
 * Runs a few links at a time so it never floods other sites or slows the app.
 * Never overwrites a title or description the user edited; only fills empty fields.
 */
const db = require('../db');
const { fetchMetadata } = require('../services/metadata');

const CONCURRENCY = 3;
const BATCH = 30;
let running = false;

async function enrichOne(link) {
  const m = await fetchMetadata(link.url);
  await db.query(
    `UPDATE links SET
       kind = $2, meta = $3,
       image = COALESCE(image, $4),
       description = COALESCE(description, $5),
       title = CASE WHEN title IS NULL OR title = $6 THEN COALESCE($7, title) ELSE title END,
       enriched_at = NOW()
     WHERE id = $1`,
    [link.id, m.kind, JSON.stringify(m.meta || {}), m.image, m.description, link.host, m.title],
  );
}

/** Process pending links until none are left (or `maxBatches` is reached). */
async function enrichPending({ userId, maxBatches = 1000 } = {}) {
  if (running) return 0;
  running = true;
  let done = 0;
  try {
    for (let batch = 0; batch < maxBatches; batch++) {
      const params = [BATCH];
      let userFilter = '';
      if (userId) { params.push(userId); userFilter = 'AND user_id = $2'; }
      const { rows } = await db.query(
        `SELECT id, url FROM links WHERE enriched_at IS NULL ${userFilter} ORDER BY created_at DESC LIMIT $1`,
        params,
      );
      if (!rows.length) break;

      let index = 0;
      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, rows.length) }, async () => {
        while (index < rows.length) {
          const row = rows[index++];
          try {
            await enrichOne({ ...row, host: new URL(row.url).hostname });
          } catch {
            // mark as attempted so one bad link can't block the queue
            await db.query('UPDATE links SET enriched_at = NOW() WHERE id = $1', [row.id]).catch(() => {});
          }
          done++;
        }
      }));
    }
  } finally {
    running = false;
  }
  if (done) console.log(`[enrich] analysed ${done} link(s)`);
  return done;
}

/** Fire and forget — used after imports and on server start. */
function enrichSoon(options) {
  setTimeout(() => enrichPending(options).catch((err) => console.error('[enrich] failed', err)), 1000);
}

module.exports = { enrichPending, enrichSoon };
