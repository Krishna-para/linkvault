import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence } from 'motion/react';
import { Copy, Globe, Lock, Pencil, Plus, SearchX, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDialog } from '../context/DialogContext';
import useDebounce from '../hooks/useDebounce';
import Sidebar, { VIEWS } from '../components/dashboard/Sidebar';
import Topbar from '../components/dashboard/Topbar';
import MobileNav from '../components/dashboard/MobileNav';
import HomeView from '../components/dashboard/HomeView';
import LinkCard from '../components/dashboard/LinkCard';
import LinkRow from '../components/dashboard/LinkRow';
import AddLinkDialog from '../components/dashboard/AddLinkDialog';
import EditLinkDialog from '../components/dashboard/EditLinkDialog';
import FolderDialog from '../components/dashboard/FolderDialog';
import CommandPalette from '../components/dashboard/CommandPalette';
import Logo from '../components/ui/Logo';
import { folderColor, plural, safeUrl } from '../lib/utils';

const PAGE_SIZE = 24;
const EMPTY_STATS = { total: 0, favorites: 0, archived: 0, broken: 0, addedThisWeek: 0, mostOpened: [] };
const EMPTY_TEXT = {
  all: 'Nothing saved yet. Add a link and it will show up here.',
  favorites: 'Star a link to keep it here for quick access.',
  unfiled: 'Every link is in a folder. Nicely organised.',
  broken: 'Every link loaded fine the last time it was checked.',
  archived: 'Archived links rest here, out of the way but still searchable.',
  folder: 'This folder is empty. Drag a link onto it in the sidebar, or add one now.',
};

function buildQuery({ filter, search, sort, page }) {
  const p = new URLSearchParams({ page, limit: PAGE_SIZE });
  if (search) p.set('search', search);
  if (sort) p.set('sort', sort);
  if (filter.tag) p.set('tag', filter.tag);
  if (filter.view === 'favorites') p.set('favorite', 'true');
  if (filter.view === 'archived') p.set('archived', 'true');
  if (filter.view === 'broken') p.set('status', 'broken');
  if (filter.view === 'unfiled') p.set('folderId', 'none');
  if (filter.view === 'folder') p.set('folderId', filter.folderId);
  return p.toString();
}

function Skeleton({ layout }) {
  if (layout === 'list') {
    return (
      <div className="rounded-xl border border-line bg-surface">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3.5 border-b border-line px-4 py-4 last:border-b-0">
            <div className="size-5 animate-pulse rounded bg-raised" />
            <div className="flex-1"><div className="h-3.5 w-2/3 animate-pulse rounded bg-raised" /><div className="mt-2 h-3 w-1/4 animate-pulse rounded bg-raised" /></div>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,290px),1fr))] gap-x-4 gap-y-5">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-[200px] animate-pulse rounded-xl border border-line bg-surface" />
      ))}
    </div>
  );
}

export default function Dashboard() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const { confirm } = useDialog();

  // filters
  const [filter, setFilterState] = useState({ view: 'home', folderId: null, tag: null });
  const [searchInput, setSearchInput] = useState('');
  const search = useDebounce(searchInput.trim(), 250);
  const [sort, setSortState] = useState('');
  const [page, setPage] = useState(1);
  const [layout, setLayoutState] = useState(() => localStorage.getItem('lv_layout') || 'grid');

  // data
  const [links, setLinks] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [recent, setRecent] = useState([]);
  const [folders, setFolders] = useState([]);
  const [tags, setTags] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [statsLoaded, setStatsLoaded] = useState(false);
  const [loading, setLoading] = useState(true);

  // UI
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [folderDialog, setFolderDialog] = useState(null); // null | { folder? }
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Home-screen app shortcuts open straight into "Add link" or search
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const action = params.get('action');
    if (!action) return;
    if (action === 'add') setAddOpen(true);
    if (action === 'search') setPaletteOpen(true);
    setParams({}, { replace: true });
  }, [params, setParams]);

  // Searching from Home switches to "All links" so results show up
  const view = filter.view === 'home' && search ? 'all' : filter.view;

  const setFilter = (next) => {
    setFilterState(next);
    setPage(1);
    window.scrollTo({ top: 0 });
  };
  const setSort = (next) => { setSortState(next); setPage(1); };
  const onSearch = (value) => { setSearchInput(value); setPage(1); };
  const setLayout = (next) => { setLayoutState(next); localStorage.setItem('lv_layout', next); };

  const loadSidebar = useCallback(async () => {
    const [f, t, s] = await Promise.all([api.get('/folders'), api.get('/tags'), api.get('/links/stats')]);
    setFolders(f); setTags(t); setStats(s); setStatsLoaded(true);
  }, []);

  const loadLinks = useCallback(async () => {
    if (view === 'home') {
      const res = await api.get('/links?limit=6');
      setRecent(res.data);
      return;
    }
    const res = await api.get(`/links?${buildQuery({ filter: { ...filter, view }, search, sort, page })}`);
    setLinks(res.data);
    setPagination(res.pagination);
  }, [filter, view, search, sort, page]);

  const reload = useCallback(async () => {
    try { await Promise.all([loadSidebar(), loadLinks()]); } catch (err) { toast(err.message, 'error'); }
  }, [loadSidebar, loadLinks, toast]);

  useEffect(() => { loadSidebar().catch((err) => toast(err.message, 'error')); }, [loadSidebar, toast]);
  useEffect(() => {
    setLoading(true);
    loadLinks().catch((err) => toast(err.message, 'error')).finally(() => setLoading(false));
  }, [loadLinks, toast]);

  const currentFolder = view === 'folder' ? folders.find((f) => f.id === filter.folderId) : null;
  const viewMeta = VIEWS.find((v) => v.id === view);

  // ---------- link actions ----------
  async function handleAction(action, link) {
    try {
      if (action === 'open') { api.post(`/links/${link.id}/click`).catch(() => {}); return; }
      if (action === 'copy') { await navigator.clipboard.writeText(link.url); toast('Link copied'); return; }
      if (action === 'edit') { setEditing(link); return; }
      if (action === 'favorite') {
        await api.patch(`/links/${link.id}`, { isFavorite: !link.isFavorite });
        toast(link.isFavorite ? 'Removed from favorites' : 'Added to favorites');
      }
      if (action === 'archive') {
        const next = !link.isArchived;
        await api.patch(`/links/${link.id}`, { isArchived: next });
        toast(next ? 'Archived' : 'Moved out of archive', 'success', {
          label: 'Undo',
          onClick: async () => { await api.patch(`/links/${link.id}`, { isArchived: !next }); reload(); },
        });
      }
      if (action === 'delete') {
        const ok = await confirm({
          title: 'Delete this link?',
          message: `“${link.title || link.url}” will be removed permanently. Archive it instead if you might need it later.`,
          confirmLabel: 'Delete link', danger: true,
        });
        if (!ok) return;
        await api.del(`/links/${link.id}`);
        toast('Link deleted');
      }
      await reload();
    } catch (err) { toast(err.message, 'error'); }
  }

  async function moveLink(linkId, folderId) {
    try {
      await api.patch(`/links/${linkId}`, { folderId });
      const folder = folders.find((f) => f.id === folderId);
      toast(folder ? `Moved to ${folder.name}` : 'Moved to Unfiled');
      await reload();
    } catch (err) { toast(err.message, 'error'); }
  }

  // ---------- folder actions ----------
  async function saveFolder({ name, color }) {
    try {
      if (folderDialog?.folder) {
        await api.patch(`/folders/${folderDialog.folder.id}`, { name, color });
        toast('Folder saved');
        await loadSidebar();
      } else {
        const folder = await api.post('/folders', { name, color });
        toast(`Created ${folder.name}`);
        await loadSidebar();
        setFilter({ view: 'folder', folderId: folder.id, tag: null });
      }
    } catch (err) { toast(err.message, 'error'); throw err; }
  }

  async function toggleShare() {
    try {
      const updated = await api.patch(`/folders/${currentFolder.id}`, { isPublic: !currentFolder.isPublic });
      if (updated.isPublic) {
        navigator.clipboard?.writeText(`${window.location.origin}${updated.publicUrl}`).catch(() => {});
        toast('Folder is public. Link copied.');
      } else toast('Folder is private again');
      await loadSidebar();
    } catch (err) { toast(err.message, 'error'); }
  }

  async function deleteFolder() {
    const ok = await confirm({
      title: `Delete “${currentFolder.name}”?`,
      message: `The folder goes away, but its ${plural(currentFolder.linkCount, 'link')} stay in your catalog under Unfiled.`,
      confirmLabel: 'Delete folder', danger: true,
    });
    if (!ok) return;
    await api.del(`/folders/${currentFolder.id}`);
    toast('Folder deleted');
    setFilter({ view: 'all', folderId: null, tag: null });
    await loadSidebar();
  }

  // ---------- tools ----------
  async function importBookmarks(file) {
    const form = new FormData();
    form.append('file', file);
    toast('Importing bookmarks…');
    try {
      const r = await api.post('/transfer/import', form);
      toast(`Imported ${plural(r.imported, 'link')}${r.skipped ? `, skipped ${r.skipped} already saved` : ''}`);
      await reload();
    } catch (err) { toast(err.message, 'error'); }
  }

  async function exportLinks(format) {
    try {
      const res = await api.get(`/transfer/export?format=${format}`, { raw: true });
      if (!res.ok) throw new Error('Export failed. Try again.');
      const blob = await res.blob();
      const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || `linkvault.${format}`;
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (err) { toast(err.message, 'error'); }
  }

  async function checkLinks() {
    toast('Checking your links. This can take a minute.');
    try {
      const r = await api.post('/link-check');
      toast(r.broken ? `${plural(r.broken, 'link')} stopped loading` : `All ${r.checked} links load fine`);
      await reload();
    } catch (err) { toast(err.message, 'error'); }
  }

  const onTagClick = (tag) => setFilter((f) => ({ ...f, view: f.view === 'home' ? 'all' : f.view, tag }));

  // ---------- header for list views ----------
  let heading = viewMeta?.label || 'Links';
  if (currentFolder) heading = currentFolder.name;
  if (search) heading = `Results for “${search}”`;

  return (
    <div className="flex min-h-screen">
      <Sidebar
        stats={stats} folders={folders} tags={tags} filter={{ ...filter, view }} onSelect={setFilter}
        onCreateFolder={() => setFolderDialog({})} onDropLink={moveLink}
        user={user} onLogout={logout} open={menuOpen} onClose={() => setMenuOpen(false)}
      />

      <main className="min-w-0 flex-1 px-4 pt-[max(env(safe-area-inset-top),16px)] pb-28 sm:px-8 lg:pt-6 lg:pb-12">
        <div className="mb-4 flex items-center lg:hidden"><Logo /></div>

        <Topbar
          search={searchInput} onSearch={onSearch} sort={sort} onSort={setSort} layout={layout} onLayout={setLayout}
          onAdd={() => setAddOpen(true)} onOpenPalette={() => setPaletteOpen(true)}
          onImport={importBookmarks} onExport={exportLinks} onCheckLinks={checkLinks}
          showListControls={view !== 'home'}
        />

        <div className="mx-auto mt-8 max-w-[1240px]">
          {view === 'home' ? (
            !statsLoaded ? <Skeleton layout="grid" /> : (
              <HomeView
                user={user} stats={stats} recent={recent} folders={folders}
                onSelect={setFilter} onAdd={() => setAddOpen(true)} onNewFolder={() => setFolderDialog({})}
                onAction={handleAction} onTagClick={onTagClick}
              />
            )
          ) : (
            <>
              <header className="mb-6 flex flex-wrap items-end gap-x-4 gap-y-3">
                <div className="min-w-0">
                  <h1 className="flex items-center gap-3 text-[30px] leading-tight font-bold tracking-tight">
                    {currentFolder && <span className="size-4 shrink-0 rounded-[4px]" style={{ background: folderColor(currentFolder.color) }} />}
                    <span className="truncate">{heading}</span>
                  </h1>
                  <p className="mt-1 text-ink-faint">
                    {plural(pagination.total, 'link')}
                    {filter.tag && (
                      <button type="button" onClick={() => setFilter((f) => ({ ...f, tag: null }))} className="ml-3 inline-flex items-center gap-1 rounded-md bg-cobalt-soft px-2 py-0.5 text-[13px] font-semibold text-cobalt">
                        #{filter.tag} <X className="size-3.5" aria-label="Remove tag filter" />
                      </button>
                    )}
                  </p>
                </div>

                {currentFolder && (
                  <div className="ml-auto flex flex-wrap items-center gap-2">
                    <button type="button" onClick={toggleShare} className={`btn btn-sm ${currentFolder.isPublic ? 'bg-ok/12 text-ok hover:bg-ok/20' : 'btn-quiet'}`}>
                      {currentFolder.isPublic ? <Globe className="size-4" /> : <Lock className="size-4" />}
                      {currentFolder.isPublic ? 'Public' : 'Private'}
                    </button>
                    {currentFolder.isPublic && (
                      <>
                        <a href={safeUrl(`${window.location.origin}${currentFolder.publicUrl}`)} target="_blank" rel="noopener noreferrer" className="btn btn-quiet btn-sm">Open public page</a>
                        <button
                          type="button" className="btn btn-quiet btn-sm"
                          onClick={() => { navigator.clipboard.writeText(`${window.location.origin}${currentFolder.publicUrl}`); toast('Public link copied'); }}
                        >
                          <Copy className="size-4" /> Copy link
                        </button>
                      </>
                    )}
                    <button type="button" className="icon-btn size-8" aria-label="Edit folder" title="Edit folder" onClick={() => setFolderDialog({ folder: currentFolder })}>
                      <Pencil className="size-4" />
                    </button>
                    <button type="button" className="icon-btn size-8 hover:text-danger" aria-label="Delete folder" title="Delete folder" onClick={deleteFolder}>
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                )}
              </header>

              {loading && !links.length ? <Skeleton layout={layout} /> : links.length === 0 ? (
                <div className="mx-auto max-w-sm py-16 text-center">
                  {search ? <SearchX className="mx-auto size-10 text-ink-faint" /> : null}
                  <p className="mt-4 text-lg text-ink-soft">
                    {search ? `No links match “${search}”. Try a word from the title, the site name or your notes.` : EMPTY_TEXT[view]}
                  </p>
                  {!search && view !== 'broken' && view !== 'archived' && (
                    <button type="button" className="btn btn-primary mt-6" onClick={() => setAddOpen(true)}><Plus className="size-4" /> Add a link</button>
                  )}
                </div>
              ) : layout === 'list' ? (
                <ul className="overflow-hidden rounded-xl border border-line bg-surface">
                  <AnimatePresence initial={false}>
                    {links.map((l) => (
                      <LinkRow key={l.id} link={l} query={search} showFolder={view !== 'folder'} onAction={handleAction} onTagClick={onTagClick} />
                    ))}
                  </AnimatePresence>
                </ul>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,290px),1fr))] gap-x-4 gap-y-5">
                  <AnimatePresence initial={false}>
                    {links.map((l) => (
                      <LinkCard key={l.id} link={l} query={search} showFolder={view !== 'folder'} onAction={handleAction} onTagClick={onTagClick} />
                    ))}
                  </AnimatePresence>
                </div>
              )}

              {pagination.totalPages > 1 && (
                <nav className="mt-10 flex items-center justify-center gap-3" aria-label="Pages">
                  <button type="button" className="btn btn-quiet btn-sm" disabled={page <= 1} onClick={() => { setPage(page - 1); window.scrollTo({ top: 0 }); }}>Previous</button>
                  <span className="text-sm text-ink-faint tabular-nums">Page {page} of {pagination.totalPages}</span>
                  <button type="button" className="btn btn-quiet btn-sm" disabled={page >= pagination.totalPages} onClick={() => { setPage(page + 1); window.scrollTo({ top: 0 }); }}>Next</button>
                </nav>
              )}
            </>
          )}
        </div>
      </main>

      <MobileNav
        view={view} onSelect={setFilter} onAdd={() => setAddOpen(true)}
        onSearch={() => setPaletteOpen(true)} onMenu={() => setMenuOpen(true)}
      />

      <AddLinkDialog
        open={addOpen} onClose={() => setAddOpen(false)} folders={folders}
        defaultFolderId={currentFolder?.id} onSaved={reload}
      />
      <EditLinkDialog link={editing} folders={folders} onClose={() => setEditing(null)} onSaved={reload} />
      <FolderDialog open={!!folderDialog} folder={folderDialog?.folder} onClose={() => setFolderDialog(null)} onSubmit={saveFolder} />
      <CommandPalette
        open={paletteOpen} onClose={() => setPaletteOpen(false)} folders={folders} tags={tags}
        onSelectFilter={setFilter} onAdd={() => setAddOpen(true)} onNewFolder={() => setFolderDialog({})}
        onOpenLink={(l) => { handleAction('open', l); window.open(l.url, '_blank', 'noopener'); }}
      />
    </div>
  );
}
