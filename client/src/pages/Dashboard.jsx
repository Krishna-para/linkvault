import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence } from 'motion/react';
import { Copy, ExternalLink, Globe, Hash, Lock, MoreHorizontal, Pencil, Plus, SearchX, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDialog } from '../context/DialogContext';
import useDebounce from '../hooks/useDebounce';
import Sidebar, { VIEWS } from '../components/dashboard/Sidebar';
import Topbar from '../components/dashboard/Topbar';
import HomeView from '../components/dashboard/HomeView';
import LinkCard from '../components/dashboard/LinkCard';
import LinkRow from '../components/dashboard/LinkRow';
import AddLinkDialog from '../components/dashboard/AddLinkDialog';
import EditLinkDialog from '../components/dashboard/EditLinkDialog';
import FolderDialog from '../components/dashboard/FolderDialog';
import CommandPalette from '../components/dashboard/CommandPalette';
import FilterBar from '../components/dashboard/FilterBar';
import { KINDS, PROGRESS } from '../lib/kinds';
import { useIsMobile } from '../hooks/useMediaQuery';
import MobileNav from '../components/mobile/MobileNav';
import MobileHeader from '../components/mobile/MobileHeader';
import MobileHome from '../components/mobile/MobileHome';
import MobileFolders from '../components/mobile/MobileFolders';
import MobileLinkRow from '../components/mobile/MobileLinkRow';
import FilterChips from '../components/mobile/FilterChips';
import LinkActionSheet from '../components/mobile/LinkActionSheet';
import AccountSheet from '../components/mobile/AccountSheet';
import BottomSheet, { SheetButton } from '../components/mobile/BottomSheet';
import { folderColor, plural, safeUrl } from '../lib/utils';

const PAGE_SIZE = 24;
const EMPTY_STATS = { total: 0, favorites: 0, archived: 0, broken: 0, addedThisWeek: 0, todo: 0, doing: 0, done: 0, doneThisWeek: 0, kinds: {}, mostOpened: [] };
const EMPTY_TEXT = {
  all: 'Nothing saved yet. Add a link and it will show up here.',
  favorites: 'Star a link to keep it here for quick access.',
  unfiled: 'Every link is in a folder. Nicely organised.',
  broken: 'Every link loaded fine the last time it was checked.',
  archived: 'Archived links rest here, out of the way but still searchable.',
  folder: 'This folder is empty. Drag a link onto it in the sidebar, or add one now.',
};

function emptyMessage(filter, view) {
  const kind = filter.kind && KINDS[filter.kind].plural.toLowerCase();
  const status = filter.progress && PROGRESS[filter.progress].label;
  if (kind && status) return `No ${kind} marked “${status}” here.`;
  if (kind) return `No ${kind} here yet.`;
  if (status) return `Nothing here is marked “${status}”.`;
  return EMPTY_TEXT[view];
}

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
  if (filter.kind) p.set('kind', filter.kind);
  if (filter.progress) p.set('progress', filter.progress);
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
  const [inProgress, setInProgress] = useState([]);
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

  // phone-only UI
  const isMobile = useIsMobile();
  const [searchMode, setSearchMode] = useState(false);
  const [sheetLink, setSheetLink] = useState(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [folderSheetOpen, setFolderSheetOpen] = useState(false);

  // Home-screen app shortcuts open straight into "Add link" or search
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const action = params.get('action');
    if (!action) return;
    if (action === 'add') setAddOpen(true);
    if (action === 'search') setPaletteOpen(true);
    setParams({}, { replace: true });
  }, [params, setParams]);

  useEffect(() => {
    if (!isMobile && filter.view === 'folders') setFilterState({ view: 'all', folderId: null, tag: null });
  }, [isMobile, filter.view]);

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
      const [res, doing] = await Promise.all([api.get('/links?limit=6'), api.get('/links?progress=doing&limit=4')]);
      setRecent(res.data);
      setInProgress(doing.data);
      return;
    }
    if (view === 'folders') return;
    const res = await api.get(`/links?${buildQuery({ filter: { ...filter, view }, search, sort, page })}`);
    setLinks((prev) => (isMobile && page > 1 ? [...prev, ...res.data] : res.data));
    setPagination(res.pagination);
  }, [filter, view, search, sort, page, isMobile]);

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
  async function handleAction(action, link, value) {
    try {
      if (action === 'progress') {
        const patch = (l) => (l.id === link.id ? { ...l, progress: value } : l);
        setLinks((ls) => ls.map(patch));
        setRecent((ls) => ls.map(patch));
        setSheetLink((l) => (l && l.id === link.id ? { ...l, progress: value } : l));
        await api.patch(`/links/${link.id}`, { progress: value });
        if (value === 'done') {
          toast('Marked as done', 'success', {
            label: 'Undo',
            onClick: async () => { await api.patch(`/links/${link.id}`, { progress: link.progress }); reload(); },
          });
        } else toast(value === 'doing' ? 'Marked as in progress' : 'Moved back to To do');
        await reload();
        return;
      }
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
  async function saveFolder({ name, color, emoji }) {
    try {
      if (folderDialog?.folder) {
        await api.patch(`/folders/${folderDialog.folder.id}`, { name, color, emoji });
        toast('Folder saved');
        await loadSidebar();
      } else {
        const folder = await api.post('/folders', { name, color, emoji });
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


  // ======================= PHONE LAYOUT =======================
  if (isMobile) {
    const tab = searchMode ? 'search' : view === 'home' ? 'home' : (view === 'folders' || view === 'folder') ? 'folders' : 'links';
    const goTab = (next) => {
      setSearchMode(next === 'search');
      if (next !== 'search') setSearchInput('');
      if (next === 'home') setFilter({ view: 'home', folderId: null, tag: null });
      if (next === 'links') setFilter({ view: 'all', folderId: null, tag: null });
      if (next === 'search') setFilter({ view: 'all', folderId: null, tag: null });
      if (next === 'folders') setFilter({ view: 'folders', folderId: null, tag: null });
    };
    const openFolder = (id) => { setSearchMode(false); setFilter({ view: 'folder', folderId: id, tag: null }); };
    const openTag = (tag) => { setSearchMode(false); setSearchInput(''); setFilter({ view: 'all', folderId: null, tag }); };
    const tools = { onImport: importBookmarks, onExport: exportLinks, onCheckLinks: checkLinks };
    const header = { user, onAccount: () => setAccountOpen(true) };

    const list = (
      <>
        {loading && !links.length ? (
          <ul className="-mx-4 divide-y divide-line">
            {Array.from({ length: 6 }).map((_, i) => (
              <li key={i} className="flex items-center gap-3 px-4 py-3">
                <div className="h-[62px] w-[88px] animate-pulse rounded-lg bg-raised" />
                <div className="flex-1"><div className="h-4 w-4/5 animate-pulse rounded bg-raised" /><div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-raised" /></div>
              </li>
            ))}
          </ul>
        ) : links.length === 0 ? (
          <div className="px-4 py-16 text-center">
            {search && <SearchX className="mx-auto size-10 text-ink-faint" />}
            <p className="mt-3 text-ink-soft">
              {search ? `Nothing matches “${search}”. Try a word from the title, the site or your notes.` : emptyMessage(filter, view)}
            </p>
            {!search && view !== 'broken' && view !== 'archived' && (
              <button type="button" className="btn btn-primary mt-6 px-6 py-3" onClick={() => setAddOpen(true)}><Plus className="size-5" /> Add a link</button>
            )}
          </div>
        ) : (
          <>
            <p className="mt-1 mb-2 text-[13px] text-ink-faint">{plural(pagination.total, 'link')}</p>
            <ul className="-mx-4 divide-y divide-line border-y border-line bg-surface">
              <AnimatePresence initial={false}>
                {links.map((l) => (
                  <MobileLinkRow key={l.id} link={l} query={search} showFolder={view !== 'folder'} onAction={handleAction} onMore={setSheetLink} />
                ))}
              </AnimatePresence>
            </ul>
            {page < pagination.totalPages && (
              <button type="button" className="btn btn-quiet mt-5 w-full py-3" onClick={() => setPage(page + 1)} disabled={loading}>
                {loading ? 'Loading…' : `Show more (${pagination.total - links.length} left)`}
              </button>
            )}
          </>
        )}
      </>
    );

    let screen;
    if (tab === 'home') {
      screen = !statsLoaded ? (
        <div className="hero -mx-4 h-64 animate-pulse rounded-b-[32px]" />
      ) : (
        <MobileHome
          user={user} stats={stats} recent={recent} inProgress={inProgress} folders={folders}
          onSelect={(f) => { setSearchMode(false); setFilter(f); }} onOpenFolder={openFolder}
          onAdd={() => setAddOpen(true)} onNewFolder={() => setFolderDialog({})}
          onAction={handleAction} onMore={setSheetLink} onSeeAll={() => goTab('links')}
          onAccount={() => setAccountOpen(true)} tools={tools}
        />
      );
    } else if (tab === 'search') {
      screen = (
        <>
          <MobileHeader title="Search" {...header}>
            <div className="relative mt-1">
              <input
                type="search" autoFocus value={searchInput} onChange={(e) => onSearch(e.target.value)}
                placeholder="Titles, sites, notes, tags…" aria-label="Search your links"
                className="input rounded-full py-3 pl-5 text-base [&::-webkit-search-cancel-button]:hidden"
              />
              {searchInput && (
                <button type="button" onClick={() => onSearch('')} className="absolute top-1/2 right-2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-ink-faint" aria-label="Clear search">
                  <X className="size-5" />
                </button>
              )}
            </div>
          </MobileHeader>
          {search ? list : (
            <div className="mt-4">
              <p className="text-[15px] text-ink-soft">Search finds words in titles, page descriptions, your notes and tags.</p>
              {tags.some((t) => t.linkCount > 0) && (
                <>
                  <h2 className="mt-7 mb-3 text-[17px] font-semibold">Browse by tag</h2>
                  <div className="flex flex-wrap gap-2">
                    {tags.filter((t) => t.linkCount > 0).map((t) => (
                      <button key={t.id} type="button" onClick={() => openTag(t.name)} className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-3.5 py-2 text-[14px] font-medium text-ink-soft active:bg-raised">
                        <Hash className="size-3.5" />{t.name}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </>
      );
    } else if (tab === 'folders' && view === 'folders') {
      screen = (
        <>
          <MobileHeader title="Folders" {...header} />
          <MobileFolders folders={folders} tags={tags} onOpenFolder={openFolder} onNewFolder={() => setFolderDialog({})} onTag={openTag} />
        </>
      );
    } else if (tab === 'folders') {
      screen = (
        <>
          <MobileHeader title={currentFolder?.name || 'Folder'} onBack={() => goTab('folders')} {...header}>
            {currentFolder && <div className="flex items-center gap-2 pt-1">
              {currentFolder.emoji ? <span className="text-[18px] leading-none">{currentFolder.emoji}</span> : <span className="size-3 rounded-[4px]" style={{ background: folderColor(currentFolder.color) }} />}
              <button
                type="button" onClick={toggleShare}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold ${currentFolder.isPublic ? 'bg-ok/12 text-ok' : 'bg-raised text-ink-soft'}`}
              >
                {currentFolder.isPublic ? <Globe className="size-3.5" /> : <Lock className="size-3.5" />}
                {currentFolder.isPublic ? 'Public' : 'Private'}
              </button>
              <button type="button" onClick={() => setFolderSheetOpen(true)} className="ml-auto inline-flex items-center gap-1 rounded-full bg-raised px-3 py-1.5 text-[13px] font-semibold text-ink-soft">
                <MoreHorizontal className="size-4" /> Options
              </button>
            </div>}
          </MobileHeader>
          {list}
        </>
      );
    } else {
      screen = (
        <>
          <MobileHeader title="Links" tools={tools} {...header}>
            <FilterChips
              view={view} stats={stats} tag={filter.tag} sort={sort}
              onView={(v) => setFilter((f) => ({ ...f, view: v, folderId: null }))}
              onClearTag={() => setFilter((f) => ({ ...f, tag: null }))}
              onSort={() => setSortOpen(true)}
              progress={filter.progress} onProgress={(progress) => setFilter((f) => ({ ...f, progress }))}
              kind={filter.kind} onKind={(kind) => setFilter((f) => ({ ...f, kind }))}
            />
          </MobileHeader>
          {list}
        </>
      );
    }

    return (
      <div className="min-h-dvh overflow-x-clip">
        <main className="px-4 pb-32">{screen}</main>

        <MobileNav tab={tab} onTab={goTab} onAdd={() => setAddOpen(true)} />

        <LinkActionSheet link={sheetLink} folders={folders} onClose={() => setSheetLink(null)} onAction={handleAction} onMove={moveLink} />
        <AccountSheet open={accountOpen} onClose={() => setAccountOpen(false)} user={user} onLogout={logout} />

        <BottomSheet open={sortOpen} onClose={() => setSortOpen(false)} label="Sort links">
          <p className="px-5 pt-1 pb-2 text-[15px] font-semibold">Sort by</p>
          {[['', 'Newest first'], ['oldest', 'Oldest first'], ['title', 'Title A–Z'], ['popular', 'Most opened']].map(([value, label]) => (
            <button
              key={value} type="button" onClick={() => { setSort(value); setSortOpen(false); }}
              className={`flex w-full items-center justify-between px-5 py-3.5 text-left text-[16px] active:bg-raised ${sort === value ? 'font-semibold text-cobalt' : ''}`}
            >
              {label}{sort === value && <span className="size-2 rounded-full bg-cobalt" />}
            </button>
          ))}
        </BottomSheet>

        <BottomSheet open={folderSheetOpen && !!currentFolder} onClose={() => setFolderSheetOpen(false)} label="Folder options">
          {currentFolder && (
            <div className="py-1">
              <SheetButton icon={currentFolder.isPublic ? Lock : Globe} onClick={() => { setFolderSheetOpen(false); toggleShare(); }}>
                {currentFolder.isPublic ? 'Make private' : 'Make public and copy link'}
              </SheetButton>
              {currentFolder.isPublic && (
                <>
                  <SheetButton icon={Copy} onClick={() => { setFolderSheetOpen(false); navigator.clipboard.writeText(`${window.location.origin}${currentFolder.publicUrl}`); toast('Public link copied'); }}>
                    Copy public link
                  </SheetButton>
                  <SheetButton icon={ExternalLink} onClick={() => { setFolderSheetOpen(false); window.open(currentFolder.publicUrl, '_blank', 'noopener'); }}>
                    Open public page
                  </SheetButton>
                </>
              )}
              <SheetButton icon={Pencil} onClick={() => { setFolderSheetOpen(false); setFolderDialog({ folder: currentFolder }); }}>Rename or change colour</SheetButton>
              <div className="my-1.5 h-px bg-line" />
              <SheetButton icon={Trash2} danger onClick={() => { setFolderSheetOpen(false); deleteFolder(); }}>Delete folder</SheetButton>
            </div>
          )}
        </BottomSheet>

        <AddLinkDialog open={addOpen} onClose={() => setAddOpen(false)} folders={folders} defaultFolderId={currentFolder?.id} onSaved={reload} />
        <EditLinkDialog link={editing} folders={folders} onClose={() => setEditing(null)} onSaved={reload} />
        <FolderDialog open={!!folderDialog} folder={folderDialog?.folder} onClose={() => setFolderDialog(null)} onSubmit={saveFolder} />
      </div>
    );
  }

  // ======================= DESKTOP LAYOUT =======================
  return (
    <div className="flex min-h-screen">
      <Sidebar
        stats={stats} folders={folders} tags={tags} filter={{ ...filter, view }} onSelect={setFilter}
        onCreateFolder={() => setFolderDialog({})} onDropLink={moveLink} onAdd={() => setAddOpen(true)}
        user={user} onLogout={logout} open={menuOpen} onClose={() => setMenuOpen(false)}
      />

      <main className="min-w-0 flex-1 overflow-x-clip px-8 pt-6 pb-12">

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
                user={user} stats={stats} recent={recent} inProgress={inProgress} folders={folders}
                onSelect={setFilter} onAdd={() => setAddOpen(true)} onNewFolder={() => setFolderDialog({})}
                onAction={handleAction} onTagClick={onTagClick}
              />
            )
          ) : (
            <>
              <header className="mb-6 flex flex-wrap items-end gap-x-4 gap-y-3">
                <div className="min-w-0">
                  <h1 className="flex items-center gap-3 text-[30px] leading-tight font-bold tracking-tight">
                    {currentFolder && (currentFolder.emoji ? <span className="text-[30px] leading-none">{currentFolder.emoji}</span> : <span className="size-4 shrink-0 rounded-[4px]" style={{ background: folderColor(currentFolder.color) }} />)}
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

              <FilterBar
                className="-mt-2 mb-6" stats={stats}
                progress={filter.progress || null} kind={filter.kind || null}
                onProgress={(progress) => setFilter((f) => ({ ...f, progress }))}
                onKind={(kind) => setFilter((f) => ({ ...f, kind }))}
              />

              {loading && !links.length ? <Skeleton layout={layout} /> : links.length === 0 ? (
                <div className="mx-auto max-w-sm py-16 text-center">
                  {search ? <SearchX className="mx-auto size-10 text-ink-faint" /> : null}
                  <p className="mt-4 text-lg text-ink-soft">
                    {search ? `No links match “${search}”. Try a word from the title, the site name or your notes.` : emptyMessage(filter, view)}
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
