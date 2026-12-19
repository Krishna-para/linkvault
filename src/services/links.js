const db = require('../db');
const { badRequest } = require('../utils/errors');

/** Convert a DB row into the API shape (camelCase). */
function serializeLink(row) {
  return {
    id: row.id,
    url: row.url,
    title: row.title,
    description: row.description,
    favicon: row.favicon,
    image: row.image,
    notes: row.notes,
    summary: row.summary ?? null,
    isFavorite: row.is_favorite,
    isArchived: row.is_archived,
    status: row.status,
    lastCheckedAt: row.last_checked_at,
    clickCount: row.click_count,
    folderId: row.folder_id,
    folderName: row.folder_name ?? null,
    folderColor: row.folder_color ?? null,
    folderEmoji: row.folder_emoji ?? null,
    tags: row.tags ?? [],
    kind: row.kind || 'website',
    meta: row.meta || {},
    progress: row.progress || 'todo',
    doneAt: row.done_at ?? null,
    inbox: Boolean(row.inbox),
    remindAt: row.remind_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const LINK_SELECT = `
  SELECT l.*, f.name AS folder_name, f.color AS folder_color, f.emoji AS folder_emoji,
         COALESCE(array_agg(t.name ORDER BY t.name) FILTER (WHERE t.id IS NOT NULL), '{}') AS tags
  FROM links l
  LEFT JOIN folders f    ON f.id = l.folder_id
  LEFT JOIN link_tags lt ON lt.link_id = l.id
  LEFT JOIN tags t       ON t.id = lt.tag_id
`;

async function getLinkById(userId, linkId, client = db) {
  const { rows } = await client.query(
    `${LINK_SELECT} WHERE l.user_id = $1 AND l.id = $2 GROUP BY l.id, f.id`,
    [userId, linkId],
  );
  return rows[0] ? serializeLink(rows[0]) : null;
}

/** Throws 400 if the folder doesn't exist or belongs to someone else. */
async function assertFolderOwned(userId, folderId, client = db) {
  if (folderId == null) return;
  const { rowCount } = await client.query('SELECT 1 FROM folders WHERE id = $1 AND user_id = $2', [folderId, userId]);
  if (!rowCount) throw badRequest('Folder not found');
}

const SORTS = {
  newest: 'l.created_at DESC',
  oldest: 'l.created_at ASC',
  title: 'lower(l.title) ASC NULLS LAST',
  popular: 'l.click_count DESC, l.created_at DESC',
};

/** List links with filters, full-text search, sorting and pagination. */
async function listLinks(userId, filters) {
  const { search, tag, folderId, favorite, archived, status, kind, progress, inbox, reminder, sort, page, limit } = filters;
  const where = ['l.user_id = $1'];
  const params = [userId];
  const add = (value) => {
    params.push(value);
    return `$${params.length}`;
  };

  where.push(`l.is_archived = ${add(archived ?? false)}`);
  if (favorite !== undefined) where.push(`l.is_favorite = ${add(favorite)}`);
  if (status) where.push(`l.status = ${add(status)}`);
  if (kind) where.push(`l.kind = ${add(kind)}`);
  if (progress) where.push(`l.progress = ${add(progress)}`);
  if (inbox) where.push('l.inbox');
  if (reminder) where.push('l.remind_at IS NOT NULL');
  if (folderId === 'none') where.push('l.folder_id IS NULL');
  else if (folderId !== undefined) where.push(`l.folder_id = ${add(Number(folderId))}`);
  if (tag) {
    where.push(`l.id IN (SELECT lt2.link_id FROM link_tags lt2 JOIN tags t2 ON t2.id = lt2.tag_id
                         WHERE t2.user_id = $1 AND t2.name = ${add(tag.toLowerCase())})`);
  }

  let orderBy = SORTS[sort] || SORTS.newest;
  if (search) {
    const q = add(search);
    const like = add(`%${search.replace(/[%_\\]/g, '\\$&')}%`);
    where.push(`(l.search_vector @@ websearch_to_tsquery('english', ${q}) OR l.title ILIKE ${like} OR l.url ILIKE ${like}
      OR EXISTS (SELECT 1 FROM link_tags lt3 JOIN tags t3 ON t3.id = lt3.tag_id
                 WHERE lt3.link_id = l.id AND t3.name ILIKE ${like}))`);
    if (!sort) orderBy = `ts_rank(l.search_vector, websearch_to_tsquery('english', ${q})) DESC, l.created_at DESC`;
  }

  const whereSql = where.join(' AND ');
  const countRes = await db.query(`SELECT COUNT(*)::int AS total FROM links l WHERE ${whereSql}`, params);

  const limitParam = add(limit);
  const offsetParam = add((page - 1) * limit);
  const { rows } = await db.query(
    `${LINK_SELECT} WHERE ${whereSql} GROUP BY l.id, f.id ORDER BY ${orderBy}
     LIMIT ${limitParam} OFFSET ${offsetParam}`,
    params,
  );

  const total = countRes.rows[0].total;
  return {
    data: rows.map(serializeLink),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

module.exports = { serializeLink, getLinkById, assertFolderOwned, listLinks, LINK_SELECT };
