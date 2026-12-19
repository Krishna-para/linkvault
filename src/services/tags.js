/** Normalize tag names: trim, lowercase, dedupe, drop empties. */
function cleanTagNames(names = []) {
  return [...new Set(names.map((n) => String(n).trim().toLowerCase().replace(/\s+/g, '-')).filter(Boolean))].slice(0, 20);
}

/** Replace all tags on a link with the given names (creating tags as needed). */
async function setLinkTags(client, userId, linkId, names) {
  const tagNames = cleanTagNames(names);
  await client.query('DELETE FROM link_tags WHERE link_id = $1', [linkId]);
  if (!tagNames.length) return [];

  const { rows } = await client.query(
    `INSERT INTO tags (user_id, name)
     SELECT $1, unnest($2::text[])
     ON CONFLICT (user_id, name) DO UPDATE SET name = EXCLUDED.name
     RETURNING id, name`,
    [userId, tagNames],
  );
  await client.query(
    `INSERT INTO link_tags (link_id, tag_id) SELECT $1, unnest($2::int[]) ON CONFLICT DO NOTHING`,
    [linkId, rows.map((r) => r.id)],
  );
  return rows.map((r) => r.name).sort();
}

/** Add tags to a link without removing existing ones. */
async function addLinkTags(client, userId, linkId, names) {
  const tagNames = cleanTagNames(names);
  if (!tagNames.length) return;
  const { rows } = await client.query(
    `INSERT INTO tags (user_id, name)
     SELECT $1, unnest($2::text[])
     ON CONFLICT (user_id, name) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [userId, tagNames],
  );
  await client.query(
    `INSERT INTO link_tags (link_id, tag_id) SELECT $1, unnest($2::int[]) ON CONFLICT DO NOTHING`,
    [linkId, rows.map((r) => r.id)],
  );
}

module.exports = { cleanTagNames, setLinkTags, addLinkTags };
