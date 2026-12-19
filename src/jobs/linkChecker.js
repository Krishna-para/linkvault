/**
 * Dead-link checker. Runs on a cron schedule and checks links that haven't been
 * checked recently, marking each as "ok" or "broken". Uses limited concurrency
 * so we don't hammer the network or the database.
 */
const cron = require('node-cron');
const db = require('../db');
const config = require('../config');
const { safeFetch } = require('../services/safeFetch');
const { classifyStatus } = require('../services/metadata');

const BATCH_SIZE = 200;
const CONCURRENCY = 5;

async function checkUrl(url) {
  try {
    // Some servers reject HEAD, so fall back to GET without reading the body
    let res = await safeFetch(url, { method: 'HEAD', readBody: false, timeoutMs: 10000 });
    if (res.status === 405 || res.status === 403 || res.status === 501) {
      res = await safeFetch(url, { method: 'GET', readBody: false, timeoutMs: 10000 });
    }
    return classifyStatus(res.status);
  } catch (err) {
    if (err.code === 'SSRF_BLOCKED') return 'blocked';
    return 'broken'; // DNS failure, timeout, connection refused…
  }
}

/** Run a batch of async tasks with a fixed concurrency. */
async function runPool(items, worker, concurrency) {
  let index = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (index < items.length) {
      const item = items[index++];
      await worker(item);
    }
  });
  await Promise.all(runners);
}

/**
 * Check one batch of the least-recently-checked links.
 * @param {{ userId?: number, olderThanHours?: number }} options
 */
async function checkLinks({ userId, olderThanHours = 24 } = {}) {
  const params = [String(olderThanHours), BATCH_SIZE];
  let userFilter = '';
  if (userId) {
    params.push(userId);
    userFilter = `AND user_id = $${params.length}`;
  }
  const { rows } = await db.query(
    `SELECT id, url FROM links
     WHERE (last_checked_at IS NULL OR last_checked_at < NOW() - ($1 || ' hours')::interval) ${userFilter}
     ORDER BY last_checked_at NULLS FIRST LIMIT $2`,
    params,
  );

  const counts = { checked: 0, ok: 0, broken: 0, blocked: 0 };
  await runPool(rows, async (link) => {
    const status = await checkUrl(link.url);
    await db.query('UPDATE links SET status = $1, last_checked_at = NOW() WHERE id = $2', [status, link.id]);
    counts.checked++;
    counts[status]++;
  }, CONCURRENCY);
  return counts;
}

function startLinkCheckerJob() {
  if (!cron.validate(config.linkCheckCron)) {
    console.warn(`Invalid LINK_CHECK_CRON "${config.linkCheckCron}" — dead-link checker disabled`);
    return null;
  }
  let running = false;
  const task = cron.schedule(config.linkCheckCron, async () => {
    if (running) return; // don't overlap runs
    running = true;
    try {
      const result = await checkLinks();
      console.log('[link-checker]', result);
    } catch (err) {
      console.error('[link-checker] failed', err);
    } finally {
      running = false;
    }
  });
  console.log(`⏰ Dead-link checker scheduled: "${config.linkCheckCron}"`);
  return task;
}

module.exports = { checkLinks, checkUrl, startLinkCheckerJob };
