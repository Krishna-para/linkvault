const cheerio = require('cheerio');

/**
 * Parse a browser bookmarks export (Netscape Bookmark File format — used by
 * Chrome, Firefox, Edge, Safari). Returns [{ url, title, folder, addedAt }].
 * The folder is the nearest <H3> heading the link sits under.
 */
function parseBookmarksHtml(html) {
  const $ = cheerio.load(html);
  const results = [];

  $('a[href]').each((_, el) => {
    const a = $(el);
    const url = a.attr('href');
    if (!/^https?:\/\//i.test(url)) return; // skip javascript:, place:, chrome:// etc.

    // Walk up <DL> lists to find the folder heading (<DT><H3>Folder</H3><DL>...</DL>)
    let folder = null;
    const parentDl = a.closest('dl');
    if (parentDl.length) {
      const heading = parentDl.prevAll('h3').first().length
        ? parentDl.prevAll('h3').first()
        : parentDl.parent().children('h3').first();
      const name = heading.text().trim();
      if (name && !/^(bookmarks bar|bookmarks toolbar|other bookmarks|bookmarks menu)$/i.test(name)) folder = name;
    }

    const addDate = Number(a.attr('add_date'));
    results.push({
      url,
      title: a.text().trim() || null,
      folder: folder ? folder.slice(0, 100) : null,
      addedAt: addDate ? new Date(addDate * 1000) : null,
    });
  });

  return results;
}

const escapeHtml = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Build a Netscape bookmarks HTML file so users can re-import into any browser. */
function buildBookmarksHtml(links) {
  const byFolder = new Map();
  for (const l of links) {
    const key = l.folderName || '';
    if (!byFolder.has(key)) byFolder.set(key, []);
    byFolder.get(key).push(l);
  }
  const item = (l) =>
    `    <DT><A HREF="${escapeHtml(l.url)}" ADD_DATE="${Math.floor(new Date(l.createdAt).getTime() / 1000)}"${
      l.tags?.length ? ` TAGS="${escapeHtml(l.tags.join(','))}"` : ''
    }>${escapeHtml(l.title || l.url)}</A>`;

  const sections = [];
  for (const [folder, items] of byFolder) {
    if (folder) {
      sections.push(`  <DT><H3>${escapeHtml(folder)}</H3>\n  <DL><p>\n${items.map(item).join('\n')}\n  </DL><p>`);
    } else {
      sections.push(items.map(item).join('\n'));
    }
  }

  return `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>LinkVault Export</TITLE>
<H1>LinkVault Export</H1>
<DL><p>
${sections.join('\n')}
</DL><p>
`;
}

module.exports = { parseBookmarksHtml, buildBookmarksHtml };
