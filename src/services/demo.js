const crypto = require('crypto');
const db = require('../db');
const config = require('../config');
const { normalizeUrl } = require('../utils/normalizeUrl');
const { detectFromUrl } = require('./linkTypes');
const { setLinkTags } = require('./tags');

/**
 * "Try the demo": every visitor gets their own short-lived account filled with sample links,
 * so nobody sees or spoils anyone else's demo. Demo accounts are deleted after DEMO_TTL_HOURS.
 *
 * The sample content comes from a template account you fill yourself in LinkVault
 * (DEMO_TEMPLATE_EMAIL). Without one, the built-in set below is used.
 */

// Built-in sample set: [folder, emoji, colour, links: [url, title, tags, progress, extra meta]]
const SAMPLE = [
  ['DSA practice', '🧩', 'violet', [
    ['https://leetcode.com/problems/two-sum/', 'Two Sum', ['arrays', 'hashing'], 'done', { difficulty: 'Easy' }],
    ['https://leetcode.com/problems/binary-search/', 'Binary Search', ['binary-search'], 'done', { difficulty: 'Easy' }],
    ['https://leetcode.com/problems/koko-eating-bananas/', 'Koko Eating Bananas', ['binary-search'], 'doing', { difficulty: 'Medium' }],
    ['https://leetcode.com/problems/number-of-islands/', 'Number of Islands', ['graphs', 'bfs'], 'todo', { difficulty: 'Medium' }],
    ['https://leetcode.com/problems/lru-cache/', 'LRU Cache', ['design', 'linked-list'], 'todo', { difficulty: 'Medium' }],
    ['https://neetcode.io/roadmap', 'NeetCode roadmap', ['dsa', 'roadmap'], 'todo'],
  ]],
  ['System design', '🏗️', 'sky', [
    ['https://github.com/donnemartin/system-design-primer', 'The System Design Primer', ['system-design'], 'doing'],
    ['https://github.com/ByteByteGoHq/system-design-101', 'System Design 101', ['system-design'], 'todo'],
    ['https://roadmap.sh/system-design', 'System design roadmap', ['roadmap'], 'todo'],
  ]],
  ['Web dev', '🌐', 'teal', [
    ['https://react.dev/learn', 'React: Quick start', ['react'], 'done'],
    ['https://javascript.info/', 'The Modern JavaScript Tutorial', ['javascript'], 'done'],
    ['https://www.postgresql.org/docs/current/tutorial.html', 'PostgreSQL tutorial', ['sql'], 'todo'],
    ['https://learngitbranching.js.org/', 'Learn Git Branching', ['git'], 'done'],
  ]],
  ['Placement prep', '💼', 'orange', [
    ['https://www.techinterviewhandbook.org/resume/', 'Resume guide for software engineers', ['resume'], 'done'],
    ['https://www.techinterviewhandbook.org/behavioral-interview/', 'Behavioural interview guide', ['interview'], 'todo'],
    ['https://github.com/jwasham/coding-interview-university', 'Coding Interview University', ['interview'], 'todo'],
  ]],
];

async function copyFromTemplate(client, userId, templateId) {
  const { rows: folders } = await client.query(
    'SELECT * FROM folders WHERE user_id = $1 ORDER BY id', [templateId],
  );
  const folderMap = new Map();
  for (const f of folders) {
    const { rows: [nf] } = await client.query(
      'INSERT INTO folders (user_id, name, emoji, color, description) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [userId, f.name, f.emoji, f.color, f.description],
    );
    folderMap.set(f.id, nf.id);
  }
  const { rows: links } = await client.query(
    `SELECT l.*, COALESCE(array_agg(t.name) FILTER (WHERE t.id IS NOT NULL), '{}') AS tag_names
     FROM links l LEFT JOIN link_tags lt ON lt.link_id = l.id LEFT JOIN tags t ON t.id = lt.tag_id
     WHERE l.user_id = $1 AND NOT l.is_archived GROUP BY l.id ORDER BY l.created_at LIMIT 200`,
    [templateId],
  );
  return { folderMap, links };
}

/** Make a fresh demo account and fill it. Returns the user row. */
async function createDemoUser() {
  return db.withTransaction(async (client) => {
    const tag = crypto.randomBytes(5).toString('hex');
    const { rows: [user] } = await client.query(
      `INSERT INTO users (name, email, email_verified_at, is_demo, weekly_goal)
       VALUES ('Demo Student', $1, NOW(), TRUE, 5) RETURNING *`,
      [`demo-${tag}@demo.linkvault.local`],
    );

    // sample links: from your template account if there is one, else the built-in set
    let items = [];
    const templateEmail = config.demo.templateEmail;
    const { rows: [template] } = templateEmail
      ? await client.query('SELECT id FROM users WHERE email = $1', [templateEmail])
      : { rows: [] };

    if (template) {
      const { folderMap, links } = await copyFromTemplate(client, user.id, template.id);
      items = links.map((l) => ({
        folderId: l.folder_id ? folderMap.get(l.folder_id) : null,
        url: l.url, title: l.title, description: l.description, favicon: l.favicon, image: l.image,
        summary: l.summary, notes: l.notes, kind: l.kind, meta: l.meta, status: l.status,
        progress: l.progress, tags: l.tag_names, enriched: l.enriched_at, favorite: l.is_favorite,
      }));
    } else {
      for (const [name, emoji, color, links] of SAMPLE) {
        const { rows: [f] } = await client.query(
          'INSERT INTO folders (user_id, name, emoji, color) VALUES ($1,$2,$3,$4) RETURNING id',
          [user.id, name, emoji, color],
        );
        for (const [url, title, tags, progress, extra] of links) {
          const { kind, meta } = detectFromUrl(url);
          items.push({ folderId: f.id, url, title, kind, meta: { ...meta, ...extra }, progress, tags, enriched: null });
        }
      }
    }

    // finished links are spread over the last few days, so the streak and activity grid look alive
    let doneIndex = 0;
    for (const [i, it] of items.entries()) {
      const doneAt = it.progress === 'done' ? `NOW() - INTERVAL '${doneIndex++ % 6} days' - INTERVAL '${i} minutes'` : 'NULL';
      const { rows: [l] } = await client.query(
        `INSERT INTO links (user_id, folder_id, url, normalized_url, title, description, favicon, image, summary, notes,
                            kind, meta, status, progress, done_at, enriched_at, is_favorite, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,COALESCE($13,'unknown'),$14,${doneAt},$15,$16,
                 NOW() - make_interval(mins => $17))
         ON CONFLICT DO NOTHING RETURNING id`,
        [user.id, it.folderId, it.url, normalizeUrl(it.url), it.title, it.description || null, it.favicon || null,
          it.image || null, it.summary || null, it.notes || null, it.kind || 'website', JSON.stringify(it.meta || {}),
          it.status || null, it.progress || 'todo', it.enriched || null, Boolean(it.favorite), (items.length - i) * 7],
      );
      if (l && it.tags?.length) await setLinkTags(client, user.id, l.id, it.tags);
    }
    return user;
  });
}

/** Delete demo accounts older than DEMO_TTL_HOURS (their links and folders go with them). */
async function removeOldDemoUsers() {
  const { rowCount } = await db.query(
    "DELETE FROM users WHERE is_demo AND created_at < NOW() - make_interval(hours => $1)",
    [config.demo.ttlHours],
  );
  return rowCount;
}

module.exports = { createDemoUser, removeOldDemoUsers, SAMPLE };
