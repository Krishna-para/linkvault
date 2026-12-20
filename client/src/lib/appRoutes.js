/**
 * Every screen inside the app has its own address, so Back/Forward, refresh and bookmarks work:
 *
 *   /app                     Today (Home)
 *   /app/links               All links      (?tag= &progress= &kind= narrow it down)
 *   /app/favorites  /app/unfiled  /app/broken  /app/archived  /app/inbox  /app/reminders
 *   /app/folders             Folders tab (phones)
 *   /app/folder/12           One folder
 *   /app/progress  /app/profile
 *   /app/search              Search tab (phones)
 */
const SIMPLE = {
  links: 'all', favorites: 'favorites', unfiled: 'unfiled', broken: 'broken', archived: 'archived',
  inbox: 'inbox', reminders: 'reminders', folders: 'folders', progress: 'progress', profile: 'profile',
};
const PATH_OF = Object.fromEntries(Object.entries(SIMPLE).map(([path, view]) => [view, path]));

/** Address → { view, folderId, tag, progress, kind, searchMode } */
export function filterFromLocation(pathname, search) {
  const q = new URLSearchParams(search);
  const parts = pathname.replace(/^\/app\/?/, '').split('/').filter(Boolean);
  const base = { folderId: null, tag: q.get('tag') || null, progress: q.get('progress') || undefined, kind: q.get('kind') || undefined };
  if (parts[0] === 'search') return { ...base, view: 'all', searchMode: true };
  if (parts[0] === 'folder' && Number(parts[1])) return { ...base, view: 'folder', folderId: Number(parts[1]) };
  if (SIMPLE[parts[0]]) return { ...base, view: SIMPLE[parts[0]] };
  return { ...base, view: 'home' };
}

/** { view, folderId, tag, progress, kind, searchMode } → address */
export function pathForFilter(f) {
  let path = '/app';
  if (f.searchMode) path = '/app/search';
  else if (f.view === 'folder' && f.folderId) path = `/app/folder/${f.folderId}`;
  else if (PATH_OF[f.view]) path = `/app/${PATH_OF[f.view]}`;
  const q = new URLSearchParams();
  if (f.view !== 'home' && f.view !== 'progress' && f.view !== 'profile' && f.view !== 'folders') {
    if (f.tag) q.set('tag', f.tag);
    if (f.progress) q.set('progress', f.progress);
    if (f.kind) q.set('kind', f.kind);
  }
  const qs = q.toString();
  return qs ? `${path}?${qs}` : path;
}

/** Which phone tab an address belongs to, and that tab's own address. */
export function tabOf(pathname) {
  const first = pathname.replace(/^\/app\/?/, '').split('/')[0];
  if (first === 'search') return 'search';
  if (first === 'folders' || first === 'folder') return 'folders';
  if (!first || first === 'progress' || first === 'profile') return 'home';
  return 'links';
}
export const TAB_ROOT = { home: '/app', links: '/app/links', search: '/app/search', folders: '/app/folders' };
