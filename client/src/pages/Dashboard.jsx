import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { TAB_ROOT, filterFromLocation, pathForFilter } from '../lib/appRoutes';
import { addBackLayer, rearmBack, takeOverBackEntry } from '../lib/backLayers';
import { AnimatePresence } from 'motion/react';
import { AlarmClock, Sparkles, Share2, Globe, Hash, Inbox, MoreHorizontal, Pencil, Plus, SearchX, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDialog } from '../context/DialogContext';
import useDebounce from '../hooks/useDebounce';
import Sidebar, { VIEWS } from '../components/dashboard/Sidebar';
import Topbar from '../components/dashboard/Topbar';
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
import MobileFolders from '../components/mobile/MobileFolders';
import MobileLinkRow from '../components/mobile/MobileLinkRow';
import FilterChips from '../components/mobile/FilterChips';
import LinkActionSheet from '../components/mobile/LinkActionSheet';
import ProfileView from '../components/profile/ProfileView';
import DemoBanner from '../components/demo/DemoBanner';
import TodayHome from '../components/today/TodayHome';
import ProgressView from '../components/today/ProgressView';
import RemindDialog from '../components/today/RemindDialog';
import InboxSortDialog from '../components/ai/InboxSortDialog';
import ShareFolderDialog from '../components/share/ShareFolderDialog';
import { useAiEnabled } from '../lib/ai';
import { formatRemind, timeZone } from '../lib/remind';
import BottomSheet, { SheetButton } from '../components/mobile/BottomSheet';
import { folderColor, plural } from '../lib/utils';

const PAGE_SIZE = 24;
const EMPTY_STATS = { total: 0, favorites: 0, archived: 0, broken: 0, addedThisWeek: 0, todo: 0, doing: 0, done: 0, doneThisWeek: 0, inbox: 0, reminders: 0, kinds: {}, mostOpened: [] };
const LIST_VIEWS = ['all', 'favorites', 'unfiled', 'broken', 'archived', 'folder', 'inbox', 'reminders'];
const EMPTY_TEXT = {
  all: 'Nothing saved yet. Add a link and it will show up here.',
  favorites: 'Star a link to keep it here for quick access.',
  unfiled: 'Every link is in a folder. Nicely organised.',
  broken: 'Every link loaded fine the last time it was checked.',
  archived: 'Archived links rest here, out of the way but still searchable.',
  inbox: 'Nothing to sort. Links you share from other apps without a folder land here.',
  reminders: 'No reminders set. Tap the clock on any link to bring it back later.',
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
  if (filter.view === 'inbox') p.set('inbox', 'true');
  if (filter.view === 'reminders') p.set('reminder', 'true');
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

  // which screen: read from the address (/app/profile, /app/folder/12…) so Back, Forward and refresh work
  const location = useLocation();
  const navigate = useNavigate();
  const filter = useMemo(() => filterFromLocation(location.pathname, location.search), [location.pathname, location.search]);
  const searchMode = !!filter.searchMode;
  const depth = location.state?.d ?? 0; // how many app screens deep this history entry is
  const [searchInput, setSearchInput] = useState('');
  const search = useDebounce(searchInput.trim(), 250);
  const [sort, setSortState] = useState('');
  const [page, setPage] = useState(1);
  const [layout, setLayoutState] = useState(() => localStorage.getItem('lv_layout') || 'grid');

  // data
  const [links, setLinks] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [today, setToday] = useState(null);
  const [progressData, setProgressData] = useState(null);
  const [remindLink, setRemindLink] = useState(null);
  const [sortInboxOpen, setSortInboxOpen] = useState(false);
  const [shareFolderId, setShareFolderId] = useState(null);
  const aiEnabled = useAiEnabled();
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
  const [sheetLink, setSheetLink] = useState(null);
  const [sortOpen, setSortOpen] = useState(false);
  const [folderSheetOpen, setFolderSheetOpen] = useState(false);

  // Home-screen app shortcuts open straight into "Add link" or search
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const action = params.get('action');
    if (!action && !params.get('folder')) return;
    if (action === 'add') setAddOpen(true);
    if (action === 'search') setPaletteOpen(true);
    const folderParam = Number(params.get('folder'));
    if (folderParam) { navigate(`/app/folder/${folderParam}`, { replace: true, state: { d: depth } }); return; }
    setParams({}, { replace: true });
  }, [params, setParams]); // eslint-disable-line react-hooks/exhaustive-deps

  // the Folders tab is phone-only; on a big screen show All links instead
  useEffect(() => {
    if (!isMobile && filter.view === 'folders') navigate('/app/links', { replace: true, state: { d: depth } });
  }, [isMobile, filter.view]); // eslint-disable-line react-hooks/exhaustive-deps

  // Remember the path of every history step inside the app, so tab taps can jump back instead of piling up
  useEffect(() => {
    let trail = [];
    try { trail = JSON.parse(sessionStorage.getItem('lv_trail') || '[]'); } catch { /* start fresh */ }
    trail[depth] = location.pathname;
    trail.length = depth + 1;
    sessionStorage.setItem('lv_trail', JSON.stringify(trail));
  }, [location.pathname, depth]);

  /** Go to an address: a new screen adds a history step; the same screen with other filters doesn't. */
  const go = useCallback((path, { replace = false } = {}) => {
    const overSheetEntry = takeOverBackEntry(); // reuse the extra entry a sheet / exit check was holding
    navigate(path, { replace: replace || overSheetEntry, state: { d: replace ? depth : depth + 1 } });
  }, [navigate, depth]);

  /** The ← button: same as swiping back, or Home if this screen was opened directly. */
  const goBack = useCallback(() => {
    if (depth > 0) navigate(-1);
    else go('/app', { replace: true });
  }, [depth, navigate, go]);

  // Searching from Home switches to "All links" so results show up
  const view = filter.view === 'home' && search ? 'all' : filter.view;

  const setFilter = (next) => {
    const f = typeof next === 'function' ? next(filter) : next;
    const path = pathForFilter({ ...f, searchMode: false });
    const samePage = path.split('?')[0] === location.pathname;
    go(path, { replace: samePage });
    setPage(1);
    if (!samePage) window.scrollTo({ top: 0 });
  };

  // phones: leaving the Search tab clears what was typed, so other lists aren't filtered by it
  useEffect(() => {
    if (isMobile && !searchMode) setSearchInput('');
  }, [isMobile, searchMode]);

  // phones: on Home, the first swipe back asks before leaving the app
  useEffect(() => {
    if (!isMobile || filter.view !== 'home' || searchMode) return undefined;
    let timer;
    const stop = addBackLayer(() => {
      toast('Swipe back again to exit');
      timer = setTimeout(rearmBack, 2000);
    });
    return () => { clearTimeout(timer); stop(); };
  }, [isMobile, filter.view, searchMode]); // eslint-disable-line react-hooks/exhaustive-deps
  const setSort = (next) => { setSortState(next); setPage(1); };
  const onSearch = (value) => { setSearchInput(value); setPage(1); };
  const setLayout = (next) => { setLayoutState(next); localStorage.setItem('lv_layout', next); };

  const loadSidebar = useCallback(async () => {
    const [f, t, s] = await Promise.all([api.get('/folders'), api.get('/tags'), api.get('/links/stats')]);
    setFolders(f); setTags(t); setStats(s); setStatsLoaded(true);
  }, []);

  const loadLinks = useCallback(async () => {
    if (view === 'home') {
      setToday(await api.get(`/links/today?tz=${encodeURIComponent(timeZone())}`));
      return;
    }
    if (view === 'progress') {
      setProgressData(await api.get(`/links/progress?tz=${encodeURIComponent(timeZone())}`));
      return;
    }
    if (view === 'folders' || view === 'profile') return;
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

  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible' && (view === 'home' || view === 'progress')) reload(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [view, reload]);

  const shareFolder = folders.find((f) => f.id === shareFolderId) || null;
  const currentFolder = view === 'folder' ? folders.find((f) => f.id === filter.folderId) : null;
  const viewMeta = VIEWS.find((v) => v.id === view);

  // ---------- link actions ----------
  async function handleAction(action, link, value, opts = {}) {
    try {
      if (action === 'progress') {
        const patch = (l) => (l.id === link.id ? { ...l, progress: value } : l);
        setLinks((ls) => ls.map(patch));
        setSheetLink((l) => (l && l.id === link.id ? { ...l, progress: value } : l));
        await api.patch(`/links/${link.id}`, { progress: value });
        if (opts.quiet) {
          // opening the next task marks it as started; refresh once you come back
        } else if (value === 'done') {
          toast('Marked as done', 'success', {
            label: 'Undo',
            onClick: async () => { await api.patch(`/links/${link.id}`, { progress: link.progress }); reload(); },
          });
        } else toast(value === 'doing' ? 'Marked as in progress' : 'Moved back to To do');
        await reload();
        return;
      }
      if (action === 'open') { api.post(`/links/${link.id}/click`).catch(() => {}); return; }
      if (action === 'remind') { setRemindLink(link); return; }
      if (action === 'summarize') {
        toast('AI is reading the page…');
        const r = await api.post(`/ai/links/${link.id}/summarize`);
        setLinks((ls) => ls.map((l) => (l.id === link.id ? r.link : l)));
        toast(r.suggestedTags.length ? `Summary added. AI suggests tags: ${r.suggestedTags.map((t) => `#${t}`).join(' ')}` : 'Summary added', 'success');
        await reload();
        return;
      }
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

  async function setReminder(link, date) {
    try {
      await api.patch(`/links/${link.id}`, { remindAt: date ? date.toISOString() : null });
      toast(date ? `I'll bring it back ${formatRemind(date).replace(/^(Today|Tomorrow)/, (m) => m.toLowerCase())}` : 'Reminder removed', 'success', date ? {
        label: 'Undo',
        onClick: async () => { await api.patch(`/links/${link.id}`, { remindAt: link.remindAt || null }); reload(); },
      } : undefined);
      await reload();
    } catch (err) { toast(err.message, 'error'); }
  }

  async function setGoal(goal) {
    const weeklyGoal = Math.max(1, Math.min(50, goal));
    setProgressData((d) => d && { ...d, weeklyGoal });
    try {
      await api.patch('/auth/me', { weeklyGoal });
    } catch (err) { toast(err.message, 'error'); reload(); }
  }

  async function keepInbox() {
    try {
      const res = await api.get('/links?inbox=true&limit=100');
      if (res.data.length) await api.post('/links/bulk', { ids: res.data.map((l) => l.id), action: 'keep' });
      toast('Inbox cleared. The links stay in Unfiled.');
      setFilter({ view: 'all', folderId: null, tag: null });
      await loadSidebar();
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

  const openShare = () => setShareFolderId(currentFolder.id);

  async function updateShare(patch) {
    try {
      await api.patch(`/folders/${shareFolderId}`, patch);
      if (patch.isPublic === true) toast('Public link is on. Anyone with it can view this folder.');
      if (patch.isPublic === false) toast('Folder is private again');
      if (patch.isListed === true) toast('Now shown on Explore');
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
    const tab = searchMode ? 'search' : ['home', 'progress', 'profile'].includes(view) ? 'home' : (view === 'folders' || view === 'folder') ? 'folders' : 'links';
    /**
     * Tab taps: if that tab is already further back in your trail, jump back to it (dropping what came after);
     * otherwise add it. So Back retraces where you went, each tab appears once, and Home is always last.
     */
    const goTab = (next) => {
      const root = TAB_ROOT[next];
      if (location.pathname === root && !location.search) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
      let trail = [];
      try { trail = JSON.parse(sessionStorage.getItem('lv_trail') || '[]'); } catch { /* none */ }
      for (let i = depth - 1; i >= 0; i--) {
        if (trail[i] === root) { navigate(i - depth); return; }
      }
      go(root);
      setPage(1);
      window.scrollTo({ top: 0 });
    };
    const openFolder = (id) => { setFilter({ view: 'folder', folderId: id, tag: null }); };
    const openTag = (tag) => { setSearchInput(''); setFilter({ view: 'all', folderId: null, tag }); };
    const goView = (v) => { setFilter({ view: v, folderId: null, tag: null }); };
    const header = { user, onAccount: () => goView('profile') };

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
    if (view === 'progress') {
      screen = (
        <>
          <MobileHeader title="Your progress" onBack={goBack} {...header} />
          <div className="mt-2">
            <ProgressView
              data={progressData} isMobile onGoal={setGoal} onAction={handleAction}
              onFilter={(f) => { setFilter({ view: 'all', folderId: null, tag: null, ...f }); }}
            />
          </div>
        </>
      );
    } else if (view === 'profile') {
      screen = (
        <>
          <MobileHeader title="Profile" onBack={goBack} />
          <div className="mt-2">
            <ProfileView
              folders={folders} stats={stats} isMobile onLogout={logout}
              onOpenFolder={(id) => { setFilter({ view: 'folder', folderId: id, tag: null }); }}
              tools={{ stats, onView: goView, onImport: importBookmarks, onExport: exportLinks, onCheckLinks: checkLinks }}
            />
          </div>
        </>
      );
    } else if (tab === 'home') {
      screen = !today ? (
        <div className="pt-16"><div className="h-8 w-2/3 animate-pulse rounded-lg bg-raised" /><div className="mt-8 aspect-[4/3] animate-pulse rounded-[28px] bg-surface" /></div>
      ) : (
        <TodayHome
          user={user} today={today} isMobile emptyVault={statsLoaded && stats.total === 0}
          alertDot={stats.broken > 0}
          onAction={handleAction} onRemind={setRemindLink} onMore={setSheetLink} onAdd={() => setAddOpen(true)}
          onProgress={() => goView('progress')} onAccount={() => goView('profile')}
          onSeeAll={() => { setFilter({ view: 'all', folderId: null, tag: null, progress: 'todo' }); }}
          onInbox={() => goView('inbox')}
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
          <MobileHeader title={currentFolder?.name || 'Folder'} onBack={goBack} {...header}>
            {currentFolder && <div className="flex items-center gap-2 pt-1">
              {currentFolder.emoji ? <span className="text-[18px] leading-none">{currentFolder.emoji}</span> : <span className="size-3 rounded-[4px]" style={{ background: folderColor(currentFolder.color) }} />}
              <button
                type="button" onClick={openShare}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold ${currentFolder.isPublic ? 'bg-ok/12 text-ok' : 'bg-cobalt-soft text-cobalt'}`}
              >
                {currentFolder.isPublic ? <Globe className="size-3.5" /> : <Share2 className="size-3.5" />}
                {currentFolder.isListed ? 'On Explore' : currentFolder.isPublic ? 'Public' : 'Share'}
              </button>
              <button type="button" onClick={() => setFolderSheetOpen(true)} className="ml-auto inline-flex items-center gap-1 rounded-full bg-raised px-3 py-1.5 text-[13px] font-semibold text-ink-soft">
                <MoreHorizontal className="size-4" /> Options
              </button>
            </div>}
          </MobileHeader>
          {list}
        </>
      );
    } else if (view === 'inbox' || view === 'reminders') {
      screen = (
        <>
          <MobileHeader title={view === 'inbox' ? 'Inbox' : 'Reminders'} onBack={goBack} {...header}>
            <p className="pb-1 text-[14px] text-ink-soft">
              {view === 'inbox' ? 'Shared from other apps. Tap ⋮ to move each one into a folder.' : 'These come back to Home at the time you picked.'}
            </p>
            {view === 'inbox' && links.length > 0 && (
              <div className="mb-1 flex flex-wrap gap-2">
                {aiEnabled && folders.length > 0 && (
                  <button type="button" onClick={() => setSortInboxOpen(true)} className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold text-white" style={{ background: 'var(--grad-brand)' }}>
                    <Sparkles className="size-4" /> Sort with AI
                  </button>
                )}
                <button type="button" onClick={keepInbox} className="rounded-full bg-raised px-3.5 py-1.5 text-[13px] font-semibold text-ink-soft">Keep all in Unfiled</button>
              </div>
            )}
          </MobileHeader>
          {list}
        </>
      );
    } else {
      screen = (
        <>
          <MobileHeader title="Links" {...header}>
            {view === 'all' && (stats.inbox > 0 || stats.reminders > 0) && (
              <div className="flex gap-2 pb-1">
                {stats.inbox > 0 && (
                  <button type="button" onClick={() => goView('inbox')} className="inline-flex items-center gap-1.5 rounded-full bg-cobalt-soft px-3.5 py-1.5 text-[14px] font-semibold text-cobalt">
                    <Inbox className="size-4" /> Inbox <span className="rounded-full bg-cobalt px-1.5 text-[12px] text-white">{stats.inbox}</span>
                  </button>
                )}
                {stats.reminders > 0 && (
                  <button type="button" onClick={() => goView('reminders')} className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3.5 py-1.5 text-[14px] font-semibold text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
                    <AlarmClock className="size-4" /> Reminders {stats.reminders}
                  </button>
                )}
              </div>
            )}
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
        <main className="px-4 pb-32"><DemoBanner className="mt-3" />{screen}</main>

        <MobileNav tab={tab} onTab={goTab} onAdd={() => setAddOpen(true)} />

        <LinkActionSheet link={sheetLink} folders={folders} onClose={() => setSheetLink(null)} onAction={handleAction} onMove={moveLink} />
        <RemindDialog link={remindLink} isMobile onClose={() => setRemindLink(null)} onPick={setReminder} />
        <ShareFolderDialog folder={shareFolder} isMobile onClose={() => setShareFolderId(null)} onUpdate={updateShare} toast={toast} />
        <InboxSortDialog
          open={sortInboxOpen} onClose={() => setSortInboxOpen(false)} links={links} folders={folders} isMobile
          onDone={(n) => { toast(`Moved ${plural(n, 'link')} into folders`); reload(); }} onError={(m) => toast(m, 'error')}
        />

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
              <SheetButton icon={Share2} hint={currentFolder.isListed ? 'On Explore' : currentFolder.isPublic ? 'Public' : 'Private'} onClick={() => { setFolderSheetOpen(false); openShare(); }}>
                Share or put on Explore
              </SheetButton>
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
        <DemoBanner className="mx-auto mb-5 max-w-[880px]" />

        <Topbar
          search={searchInput} onSearch={onSearch} sort={sort} onSort={setSort} layout={layout} onLayout={setLayout}
          onAdd={() => setAddOpen(true)} onOpenPalette={() => setPaletteOpen(true)}
          onImport={importBookmarks} onExport={exportLinks} onCheckLinks={checkLinks}
          showListControls={LIST_VIEWS.includes(view)}
          user={user} onProfile={() => setFilter({ view: 'profile', folderId: null, tag: null })} onLogout={logout}
        />

        <div className="mx-auto mt-8 max-w-[1240px]">
          {view === 'home' ? (
            !today ? <Skeleton layout="grid" /> : (
              <TodayHome
                user={user} today={today} emptyVault={statsLoaded && stats.total === 0}
                onAction={handleAction} onRemind={setRemindLink} onAdd={() => setAddOpen(true)}
                onProgress={() => setFilter({ view: 'progress', folderId: null, tag: null })}
                onSeeAll={() => setFilter({ view: 'all', folderId: null, tag: null, progress: 'todo' })}
                onInbox={() => setFilter({ view: 'inbox', folderId: null, tag: null })}
              />
            )
          ) : view === 'profile' ? (
            <ProfileView
              folders={folders} stats={stats} onLogout={logout}
              onOpenFolder={(id) => setFilter({ view: 'folder', folderId: id, tag: null })}
            />
          ) : view === 'progress' ? (
            <>
              <h1 className="mx-auto mb-6 max-w-[880px] text-[30px] leading-tight font-bold tracking-tight">Your progress</h1>
              <ProgressView
                data={progressData} onGoal={setGoal} onAction={handleAction}
                onFilter={(f) => setFilter({ view: 'all', folderId: null, tag: null, ...f })}
              />
            </>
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
                    {view === 'inbox' && links.length > 0 && aiEnabled && folders.length > 0 && (
                      <button type="button" onClick={() => setSortInboxOpen(true)} className="ml-3 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[13px] font-semibold text-white" style={{ background: 'var(--grad-brand)' }}>
                        <Sparkles className="size-3.5" /> Sort with AI
                      </button>
                    )}
                    {view === 'inbox' && links.length > 0 && (
                      <button type="button" onClick={keepInbox} className="ml-2 rounded-md bg-raised px-2 py-0.5 text-[13px] font-semibold text-ink-soft hover:text-ink">Keep all in Unfiled</button>
                    )}
                    {filter.tag && (
                      <button type="button" onClick={() => setFilter((f) => ({ ...f, tag: null }))} className="ml-3 inline-flex items-center gap-1 rounded-md bg-cobalt-soft px-2 py-0.5 text-[13px] font-semibold text-cobalt">
                        #{filter.tag} <X className="size-3.5" aria-label="Remove tag filter" />
                      </button>
                    )}
                  </p>
                </div>

                {currentFolder && (
                  <div className="ml-auto flex flex-wrap items-center gap-2">
                    <button type="button" onClick={openShare} className={`btn btn-sm ${currentFolder.isPublic ? 'bg-ok/12 text-ok hover:bg-ok/20' : 'btn-primary'}`}>
                      {currentFolder.isPublic ? <Globe className="size-4" /> : <Share2 className="size-4" />}
                      {currentFolder.isListed ? 'On Explore' : currentFolder.isPublic ? 'Public link on' : 'Share'}
                    </button>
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
      <RemindDialog link={remindLink} onClose={() => setRemindLink(null)} onPick={setReminder} />
      <ShareFolderDialog folder={shareFolder} onClose={() => setShareFolderId(null)} onUpdate={updateShare} toast={toast} />
      <InboxSortDialog
          open={sortInboxOpen} onClose={() => setSortInboxOpen(false)} links={links} folders={folders}
          onDone={(n) => { toast(`Moved ${plural(n, 'link')} into folders`); reload(); }} onError={(m) => toast(m, 'error')}
        />
      <CommandPalette
        open={paletteOpen} onClose={() => setPaletteOpen(false)} folders={folders} tags={tags}
        onSelectFilter={setFilter} onAdd={() => setAddOpen(true)} onNewFolder={() => setFolderDialog({})}
        onOpenLink={(l) => { handleAction('open', l); window.open(l.url, '_blank', 'noopener'); }}
      />
    </div>
  );
}
