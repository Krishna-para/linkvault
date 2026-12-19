const db = require('../db');
const { LINK_SELECT, serializeLink } = require('./links');

/** Use the browser's time zone for "today" and "this week"; fall back to UTC if it's unknown. */
function timeZone(tz) {
  if (!tz) return 'UTC';
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}

const DAY_MS = 86_400_000;
const toDay = (d) => d.toISOString().slice(0, 10);

/**
 * Current and best streak from a list of local dates (YYYY-MM-DD) on which something was finished.
 * A streak stays alive through today even if nothing is done yet today.
 */
function streaks(days, today) {
  const set = new Set(days);
  const t = new Date(`${today}T00:00:00Z`);
  let cursor = set.has(today) ? t : new Date(t - DAY_MS);
  let current = 0;
  while (set.has(toDay(cursor))) {
    current += 1;
    cursor = new Date(cursor - DAY_MS);
  }
  let best = 0;
  let run = 0;
  let prev = null;
  for (const day of [...set].sort()) {
    const d = new Date(`${day}T00:00:00Z`);
    run = prev && d - prev === DAY_MS ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return { current, best: Math.max(best, current) };
}

/** Streak, this week's done count against the weekly goal, and today's count. */
async function weekSummary(userId, tz) {
  const { rows: [r] } = await db.query(
    `SELECT u.weekly_goal AS "weeklyGoal",
            to_char((NOW() AT TIME ZONE $2)::date, 'YYYY-MM-DD') AS today,
            (SELECT COUNT(*)::int FROM links WHERE user_id = $1 AND done_at IS NOT NULL
               AND (done_at AT TIME ZONE $2) >= date_trunc('week', NOW() AT TIME ZONE $2)) AS "doneThisWeek",
            (SELECT COUNT(*)::int FROM links WHERE user_id = $1 AND done_at IS NOT NULL
               AND (done_at AT TIME ZONE $2)::date = (NOW() AT TIME ZONE $2)::date) AS "doneToday",
            (SELECT COALESCE(array_agg(DISTINCT to_char((done_at AT TIME ZONE $2)::date, 'YYYY-MM-DD')), '{}')
               FROM links WHERE user_id = $1 AND done_at IS NOT NULL) AS days
     FROM users u WHERE u.id = $1`,
    [userId, tz],
  );
  const { current, best } = streaks(r.days, r.today);
  return {
    today: r.today, weeklyGoal: r.weeklyGoal, doneThisWeek: r.doneThisWeek, doneToday: r.doneToday,
    streak: current, bestStreak: best, days: r.days,
  };
}

// Links you can act on now: not done, not archived, loading fine, and not snoozed by a future reminder
const OPEN = `l.user_id = $1 AND NOT l.is_archived AND l.progress <> 'done' AND l.status <> 'broken'
  AND (l.remind_at IS NULL OR l.remind_at <= NOW())`;
const DEADLINE = `CASE WHEN l.kind = 'job' AND l.meta->>'deadline' ~ '^\\d{4}-\\d{2}-\\d{2}'
  THEN (l.meta->>'deadline')::timestamptz END`;
const RANK = `CASE
  WHEN l.remind_at IS NOT NULL AND l.remind_at <= NOW() THEN 0
  WHEN l.progress = 'doing' THEN 1
  WHEN ${DEADLINE} BETWEEN NOW() AND NOW() + INTERVAL '7 days' THEN 2
  ELSE 3 END`;

function reasonFor(link) {
  if (link.remindAt && new Date(link.remindAt) <= new Date()) return 'reminder';
  if (link.progress === 'doing') return 'doing';
  const deadline = link.kind === 'job' && link.meta?.deadline ? new Date(link.meta.deadline) : null;
  if (deadline && deadline > new Date() && deadline - Date.now() <= 7 * DAY_MS) return 'deadline';
  if (link.inbox) return 'new';
  return 'todo';
}

/**
 * Home page: the one thing to do next plus a short list after it.
 * Order: reminders that are due, things in progress, jobs closing within a week, then newest to-dos.
 */
async function getToday(userId, tz) {
  const [{ rows }, count, summary] = await Promise.all([
    db.query(
      `${LINK_SELECT} WHERE ${OPEN} GROUP BY l.id, f.id
       ORDER BY ${RANK},
                CASE WHEN l.remind_at <= NOW() THEN l.remind_at END ASC NULLS LAST,
                CASE WHEN l.progress = 'doing' THEN l.updated_at END DESC NULLS LAST,
                ${DEADLINE} ASC NULLS LAST,
                l.created_at DESC
       LIMIT 6`,
      [userId],
    ),
    db.query(
      `SELECT COUNT(*)::int AS open,
              COUNT(*) FILTER (WHERE l.inbox)::int AS inbox
       FROM links l WHERE ${OPEN}`,
      [userId],
    ),
    weekSummary(userId, tz),
  ]);
  const links = rows.map((r) => ({ ...serializeLink(r), reason: null }));
  links.forEach((l) => { l.reason = reasonFor(l); });
  const { days, ...week } = summary;
  return {
    upNext: links[0] || null,
    next: links.slice(1),
    openCount: count.rows[0].open,
    inboxCount: count.rows[0].inbox,
    ...week,
  };
}

/** Progress page: streak, weekly goal, a 12-week activity grid, and progress by type and folder. */
async function getProgress(userId, tz) {
  const summary = await weekSummary(userId, tz);
  const [activity, kinds, totals, folders, top] = await Promise.all([
    db.query(
      `SELECT to_char((done_at AT TIME ZONE $2)::date, 'YYYY-MM-DD') AS day, COUNT(*)::int AS count
       FROM links WHERE user_id = $1 AND done_at IS NOT NULL
         AND (done_at AT TIME ZONE $2)::date > (NOW() AT TIME ZONE $2)::date - 84
       GROUP BY 1`,
      [userId, tz],
    ),
    db.query(
      `SELECT kind, COUNT(*)::int AS total, COUNT(*) FILTER (WHERE progress = 'done')::int AS done
       FROM links WHERE user_id = $1 AND NOT is_archived GROUP BY kind ORDER BY total DESC`,
      [userId],
    ),
    db.query(
      `SELECT COUNT(*) FILTER (WHERE progress = 'todo')::int AS todo,
              COUNT(*) FILTER (WHERE progress = 'doing')::int AS doing,
              COUNT(*) FILTER (WHERE progress = 'done')::int AS done,
              COUNT(*) FILTER (WHERE (created_at AT TIME ZONE $2) >= date_trunc('week', NOW() AT TIME ZONE $2))::int AS "savedThisWeek"
       FROM links WHERE user_id = $1 AND NOT is_archived`,
      [userId, tz],
    ),
    db.query(
      `SELECT f.id, f.name, f.emoji, f.color,
              COUNT(l.id)::int AS total, COUNT(l.id) FILTER (WHERE l.progress = 'done')::int AS done
       FROM folders f LEFT JOIN links l ON l.folder_id = f.id AND NOT l.is_archived
       WHERE f.user_id = $1 GROUP BY f.id HAVING COUNT(l.id) > 0
       ORDER BY (COUNT(l.id) FILTER (WHERE l.progress = 'done'))::float / COUNT(l.id) DESC, lower(f.name)`,
      [userId],
    ),
    db.query(
      `SELECT id, title, url, favicon, click_count AS "clickCount" FROM links
       WHERE user_id = $1 AND click_count > 0 ORDER BY click_count DESC LIMIT 5`,
      [userId],
    ),
  ]);
  const { days, ...week } = summary;
  return {
    ...week,
    activity: Object.fromEntries(activity.rows.map((r) => [r.day, r.count])),
    kinds: kinds.rows,
    ...totals.rows[0],
    folders: folders.rows,
    mostOpened: top.rows,
  };
}

module.exports = { getToday, getProgress, timeZone, streaks };
