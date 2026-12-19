import { useState } from 'react';
import ChangePasswordDialog from '../auth/ChangePasswordDialog';
import { useToast } from '../../context/ToastContext';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlarmClock, Archive, ArchiveX, Compass, Crown, Globe, Home, Inbox, KeyRound, Library, LogOut, Plus, Star, TriangleAlert, X,
} from 'lucide-react';
import Logo from '../ui/Logo';
import ThemeToggle from '../ui/ThemeToggle';
import InstallApp from '../ui/InstallApp';
import { cn, folderColor, FOLDER_COLORS, plural } from '../../lib/utils';

/** Each view has its own colour, like app icons on a phone. */
export const VIEWS = [
  { id: 'home', label: 'Today', icon: Home, color: '#7c3aed' },
  { id: 'inbox', label: 'Inbox', icon: Inbox, color: '#5b4bef', count: (s) => s.inbox, onlyIfAny: true },
  { id: 'reminders', label: 'Reminders', icon: AlarmClock, color: '#f59e0b', count: (s) => s.reminders, onlyIfAny: true },
  { id: 'all', label: 'All links', icon: Library, color: '#3b82f6', count: (s) => s.total - s.archived },
  { id: 'favorites', label: 'Favorites', icon: Star, color: '#f59e0b', count: (s) => s.favorites },
  { id: 'unfiled', label: 'Unfiled', icon: ArchiveX, color: '#64748b', dropFolderId: null },
  { id: 'broken', label: 'Not loading', icon: TriangleAlert, color: '#f43f5e', count: (s) => s.broken, alert: true },
  { id: 'archived', label: 'Archive', icon: Archive, color: '#14b8a6', count: (s) => s.archived },
];

const TAG_COLORS = Object.values(FOLDER_COLORS);
const tagColor = (name) => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return TAG_COLORS[h % TAG_COLORS.length];
};

/** Accepts links dragged from cards. folderId null = "Unfiled". */
function useDropTarget(onDropLink, folderId) {
  const [over, setOver] = useState(false);
  if (onDropLink === undefined || folderId === undefined) return [{}, false];
  return [{
    onDragOver: (e) => {
      if (!e.dataTransfer.types.includes('application/x-linkvault-id')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: (e) => {
      e.preventDefault();
      setOver(false);
      const id = Number(e.dataTransfer.getData('application/x-linkvault-id'));
      if (id) onDropLink(id, folderId);
    },
  }, over];
}

/** A coloured rounded square holding an icon or emoji. */
function IconTile({ color, active, children }) {
  return (
    <span
      className={cn('grid size-7 shrink-0 place-items-center rounded-[9px] text-[15px] leading-none transition-colors', active ? 'bg-white/20 text-white' : '')}
      style={active ? undefined : { background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}
    >
      {children}
    </span>
  );
}

function NavItem({ active, onClick, tile, children, count, alert, onDropLink, dropFolderId }) {
  const [dropProps, over] = useDropTarget(onDropLink, dropFolderId);
  return (
    <button
      type="button" onClick={onClick} {...dropProps}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group relative flex w-full items-center gap-3 rounded-[14px] px-2 py-[5px] text-left text-[14px] font-medium transition-all',
        active ? 'text-white shadow-[0_10px_24px_-12px_rgb(91_75_239/0.8)]' : 'text-ink-soft hover:bg-raised hover:text-ink',
        over && 'scale-[1.02] bg-cobalt-soft text-cobalt ring-2 ring-cobalt',
      )}
      style={active && !over ? { background: 'var(--grad-brand)' } : undefined}
    >
      {tile}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {!!count && (
        <span
          className={cn(
            'min-w-6 rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold tabular-nums',
            active ? 'bg-white/25 text-white' : alert ? 'bg-danger/15 text-danger' : 'bg-raised text-ink-faint group-hover:bg-surface',
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
}

function SectionLabel({ children, action }) {
  return (
    <div className="mt-5 mb-1 flex items-center justify-between px-2.5">
      <h2 className="font-sans text-[12px] font-bold tracking-wide text-ink-faint">{children}</h2>
      {action}
    </div>
  );
}

/** "3 of 12 done" with a gradient bar — a little nudge to finish what you saved. */
function ProgressCard({ stats, onClick, active }) {
  const total = (stats.todo || 0) + (stats.doing || 0) + (stats.done || 0);
  if (!total) return null;
  const pct = Math.round(((stats.done || 0) / total) * 100);
  return (
    <button type="button" onClick={onClick} className={cn('relative block w-full overflow-hidden rounded-2xl bg-cobalt-soft p-3.5 text-left transition-shadow hover:ring-2 hover:ring-cobalt/30', active && 'ring-2 ring-cobalt/60')}>
      <div className="flex items-baseline justify-between">
        <span className="text-[13px] font-semibold text-ink">Your progress</span>
        <span className="font-display text-[18px] font-bold text-cobalt tabular-nums">{pct}%</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface/70">
        <motion.div
          className="h-full rounded-full" style={{ background: 'var(--grad-brand)' }}
          initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8, ease: 'easeOut' }}
        />
      </div>
      <p className="mt-1.5 text-[12px] text-ink-soft">
        {stats.done} of {plural(total, 'link')} done{stats.doneThisWeek ? `, ${stats.doneThisWeek} this week` : ''}
      </p>
    </button>
  );
}

function SidebarContent({ stats, folders, tags, filter, onSelect, onCreateFolder, onDropLink, onAdd, user, onLogout, onClose }) {
  const [pwOpen, setPwOpen] = useState(false);
  const toast = useToast();
  const select = (next) => { onSelect(next); onClose?.(); };
  const usedTags = tags.filter((t) => t.linkCount > 0);
  const viewActive = (id) => filter.view === id && !filter.tag && !filter.progress && !filter.kind;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between px-2 pt-1 pb-4">
        <Logo />
        {onClose && (
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close menu"><X className="size-5" /></button>
        )}
      </div>

      {onAdd && (
        <button type="button" onClick={onAdd} className="btn btn-primary mb-3 w-full shrink-0 py-3 text-[15px]" title="Add link (N)">
          <Plus className="size-[18px]" strokeWidth={2.6} /> Add link
          <kbd className="ml-auto rounded-md bg-white/20 px-1.5 py-0.5 text-[11px] font-semibold">N</kbd>
        </button>
      )}

      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-2 [scrollbar-width:thin]">
      <nav className="grid gap-0.5" aria-label="Views">
        {VIEWS.filter((v) => !v.onlyIfAny || v.count(stats) > 0 || filter.view === v.id).map((v) => {
          const active = viewActive(v.id);
          return (
            <NavItem
              key={v.id} active={active}
              tile={<IconTile color={v.color} active={active}><v.icon className="size-4" strokeWidth={2.3} /></IconTile>}
              count={v.count?.(stats)} alert={v.alert}
              onClick={() => select({ view: v.id, folderId: null, tag: null })}
              onDropLink={v.id === 'unfiled' ? onDropLink : undefined}
              dropFolderId={v.id === 'unfiled' ? null : undefined}
            >
              {v.label}
            </NavItem>
          );
        })}
        <Link
          to="/explore" onClick={onClose}
          className="group flex items-center gap-3 rounded-[14px] px-2 py-[5px] text-[14px] font-medium text-ink-soft hover:bg-raised hover:text-ink"
        >
          <IconTile color="#0ea5e9"><Compass className="size-4" strokeWidth={2.3} /></IconTile>
          <span className="flex-1">Explore</span>
          <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-700 dark:bg-sky-400/15 dark:text-sky-300">New</span>
        </Link>
      </nav>

      <SectionLabel action={(
        <button type="button" onClick={onCreateFolder} className="grid size-7 place-items-center rounded-lg text-ink-faint hover:bg-raised hover:text-cobalt" aria-label="New folder" title="New folder">
          <Plus className="size-4" strokeWidth={2.4} />
        </button>
      )}
      >
        Folders
      </SectionLabel>
      <nav className="grid gap-0.5" aria-label="Folders">
        {folders.map((f) => {
          const active = filter.view === 'folder' && filter.folderId === f.id;
          const c = folderColor(f.color);
          return (
            <NavItem
              key={f.id} active={active}
              tile={(
                <span
                  className="grid size-7 shrink-0 place-items-center rounded-[9px] text-[15px] leading-none shadow-sm"
                  style={{ background: active ? 'rgb(255 255 255 / 22%)' : `linear-gradient(145deg, ${c}, color-mix(in srgb, ${c} 70%, #3b0764))` }}
                >
                  {f.emoji || <span className="size-2.5 rounded-full bg-white/90" />}
                </span>
              )}
              count={f.linkCount}
              onClick={() => select({ view: 'folder', folderId: f.id, tag: null })}
              onDropLink={onDropLink} dropFolderId={f.id}
            >
              <span className="inline-flex items-center gap-1.5">
                {f.name}
                {f.isPublic && <Globe className={cn('size-3.5', active ? 'text-white/80' : 'text-ok')} aria-label="Public" />}
              </span>
            </NavItem>
          );
        })}
        {folders.length === 0 && (
          <button type="button" onClick={onCreateFolder} className="mx-1 rounded-2xl border-2 border-dashed border-line-strong px-3 py-3 text-left text-[13px] text-ink-faint hover:border-cobalt hover:text-cobalt">
            Create a folder, then drag links onto it.
          </button>
        )}
      </nav>

      {usedTags.length > 0 && (
        <>
          <SectionLabel>Tags</SectionLabel>
          <div className="flex flex-wrap gap-1.5 px-2">
            {usedTags.slice(0, 24).map((t) => {
              const active = filter.tag === t.name;
              const c = tagColor(t.name);
              return (
                <button
                  key={t.id} type="button"
                  onClick={() => select({ ...filter, view: filter.view === 'home' ? 'all' : filter.view, tag: active ? null : t.name })}
                  className={cn('rounded-full px-2.5 py-1 text-[12px] font-semibold transition-transform hover:-translate-y-px', active && 'text-white shadow-md')}
                  style={active ? { background: c } : { background: `color-mix(in srgb, ${c} 13%, transparent)`, color: `color-mix(in srgb, ${c} 85%, var(--ink))` }}
                >
                  #{t.name} <span className="opacity-60">{t.linkCount}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      </div>

      <div className="grid shrink-0 gap-2.5 border-t border-line pt-3">
        <ProgressCard stats={stats} active={filter.view === 'progress'} onClick={() => select({ view: 'progress', folderId: null, tag: null })} />
        <InstallApp variant="nav" />
        {user?.role === 'admin' && (
          <Link to="/admin" className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-[13px] font-semibold text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-400/10">
            <Crown className="size-4" /> Admin panel
          </Link>
        )}
        <div className="flex items-center gap-2.5 rounded-2xl bg-raised/70 p-2">
          <span className="grid size-10 shrink-0 place-items-center rounded-full p-[2px]" style={{ background: 'var(--grad-brand)' }}>
            <span className="grid size-full place-items-center rounded-full bg-surface font-display text-[15px] font-bold text-cobalt">
              {(user?.name || '?').slice(0, 1).toUpperCase()}
            </span>
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold">{user?.name}</div>
            <div className="truncate text-[12px] text-ink-faint">{user?.email || user?.phone}</div>
          </div>
          <button type="button" className="icon-btn size-8" onClick={() => setPwOpen(true)} aria-label={user?.hasPassword === false ? 'Set a password' : 'Change password'} title={user?.hasPassword === false ? 'Set a password' : 'Change password'}>
            <KeyRound className="size-[17px]" />
          </button>
          <ThemeToggle className="size-8" />
          <button type="button" className="icon-btn size-8 hover:text-danger" onClick={onLogout} aria-label="Log out" title="Log out">
            <LogOut className="size-[17px]" />
          </button>
        </div>
      </div>
      <ChangePasswordDialog open={pwOpen} onClose={() => setPwOpen(false)} hasPassword={user?.hasPassword !== false} toast={toast} />
    </div>
  );
}

export default function Sidebar(props) {
  const { open, onClose } = props;
  return (
    <>
      {/* Desktop: a floating rounded panel with a soft glow at the top */}
      <aside className="sticky top-0 hidden h-screen w-[288px] shrink-0 p-3 lg:block">
        <div className="relative isolate flex h-full flex-col overflow-hidden rounded-[28px] bg-surface px-3 py-4 shadow-card ring-1 ring-line/70">
          <span aria-hidden="true" className="pointer-events-none absolute -top-24 -left-10 -z-10 size-64 rounded-full bg-[#8b5cf6]/15 blur-3xl" />
          <SidebarContent {...props} onClose={undefined} />
        </div>
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <motion.div
              className="absolute inset-0 bg-[#0d121a]/50"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={onClose}
            />
            <motion.aside
              className="absolute inset-y-0 left-0 flex w-[86%] max-w-[320px] flex-col bg-surface px-3 py-5 shadow-lift"
              initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }}
              transition={{ type: 'spring', bounce: 0, duration: 0.3 }}
            >
              <SidebarContent {...props} />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
