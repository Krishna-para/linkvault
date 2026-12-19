import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Archive, Globe, Home, Inbox, Library, LogOut, Plus, Star, TriangleAlert, X,
} from 'lucide-react';
import Logo from '../ui/Logo';
import ThemeToggle from '../ui/ThemeToggle';
import InstallApp from '../ui/InstallApp';
import { cn, folderColor } from '../../lib/utils';

export const VIEWS = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'all', label: 'All links', icon: Library, count: (s) => s.total - s.archived },
  { id: 'favorites', label: 'Favorites', icon: Star, count: (s) => s.favorites },
  { id: 'unfiled', label: 'Unfiled', icon: Inbox, dropFolderId: null },
  { id: 'broken', label: 'Not loading', icon: TriangleAlert, count: (s) => s.broken, alert: true },
  { id: 'archived', label: 'Archive', icon: Archive, count: (s) => s.archived },
];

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

function NavItem({ active, onClick, icon: Icon, dot, emoji, children, count, alert, onDropLink, dropFolderId }) {
  const [dropProps, over] = useDropTarget(onDropLink, dropFolderId);
  return (
    <button
      type="button" onClick={onClick} {...dropProps}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[14px] transition-colors',
        active ? 'bg-surface font-semibold text-ink shadow-card' : 'text-ink-soft hover:bg-surface/70 hover:text-ink',
        over && 'bg-cobalt-soft text-cobalt ring-2 ring-cobalt',
      )}
    >
      {Icon && <Icon className={cn('size-[18px] shrink-0', active ? 'text-cobalt' : 'text-ink-faint group-hover:text-ink-soft')} />}
      {emoji ? <span className="w-[18px] shrink-0 text-center text-[16px] leading-none">{emoji}</span>
        : dot && <span className="ml-[5px] size-2.5 shrink-0 rounded-[3px]" style={{ background: dot }} />}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {!!count && (
        <span className={cn('text-[12px] tabular-nums', alert ? 'font-semibold text-danger' : 'text-ink-faint')}>{count}</span>
      )}
    </button>
  );
}

function SidebarContent({ stats, folders, tags, filter, onSelect, onCreateFolder, onDropLink, user, onLogout, onClose }) {
  const select = (next) => { onSelect(next); onClose?.(); };
  const usedTags = tags.filter((t) => t.linkCount > 0);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-3 pt-1 pb-5">
        <Logo />
        {onClose && (
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close menu"><X className="size-5" /></button>
        )}
      </div>

      <nav className="grid gap-0.5" aria-label="Views">
        {VIEWS.map((v) => (
          <NavItem
            key={v.id} icon={v.icon}
            active={filter.view === v.id && !filter.tag}
            count={v.count?.(stats)} alert={v.alert}
            onClick={() => select({ view: v.id, folderId: null, tag: null })}
            onDropLink={v.id === 'unfiled' ? onDropLink : undefined}
            dropFolderId={v.id === 'unfiled' ? null : undefined}
          >
            {v.label}
          </NavItem>
        ))}
      </nav>

      <div className="mt-7 mb-1.5 flex items-center justify-between px-3">
        <h2 className="font-sans text-[13px] font-semibold text-ink-faint">Folders</h2>
        <button type="button" onClick={onCreateFolder} className="icon-btn size-7" aria-label="New folder" title="New folder">
          <Plus className="size-4" />
        </button>
      </div>
      <nav className="grid gap-0.5" aria-label="Folders">
        {folders.map((f) => (
          <NavItem
            key={f.id} dot={folderColor(f.color)} emoji={f.emoji}
            active={filter.view === 'folder' && filter.folderId === f.id}
            count={f.linkCount}
            onClick={() => select({ view: 'folder', folderId: f.id, tag: null })}
            onDropLink={onDropLink} dropFolderId={f.id}
          >
            <span className="inline-flex items-center gap-1.5">
              {f.name}
              {f.isPublic && <Globe className="size-3.5 text-ink-faint" aria-label="Public" />}
            </span>
          </NavItem>
        ))}
        {folders.length === 0 && (
          <button type="button" onClick={onCreateFolder} className="mx-3 rounded-lg border border-dashed border-line-strong px-3 py-3 text-left text-[13px] text-ink-faint hover:border-cobalt hover:text-cobalt">
            Create a folder, then drag links onto it.
          </button>
        )}
      </nav>

      {usedTags.length > 0 && (
        <>
          <h2 className="mt-7 mb-2 px-3 font-sans text-[13px] font-semibold text-ink-faint">Tags</h2>
          <div className="flex flex-wrap gap-1.5 px-3">
            {usedTags.slice(0, 30).map((t) => (
              <button
                key={t.id} type="button"
                onClick={() => select({ ...filter, view: filter.view === 'home' ? 'all' : filter.view, tag: filter.tag === t.name ? null : t.name })}
                className={cn(
                  'rounded-md px-2 py-1 text-[12px] font-medium transition-colors',
                  filter.tag === t.name ? 'bg-cobalt text-white' : 'bg-surface text-ink-soft hover:bg-cobalt-soft hover:text-cobalt',
                )}
              >
                #{t.name} <span className="opacity-60">{t.linkCount}</span>
              </button>
            ))}
          </div>
        </>
      )}

      <div className="mt-auto pt-6"><InstallApp variant="nav" /></div>
      <div className="mt-2 flex items-center gap-2.5 border-t border-line px-2 pt-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-cobalt-soft font-display font-bold text-cobalt">
          {(user?.name || '?').slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{user?.name}</div>
          <div className="truncate text-[12px] text-ink-faint">{user?.email}</div>
        </div>
        <ThemeToggle />
        <button type="button" className="icon-btn" onClick={onLogout} aria-label="Log out" title="Log out">
          <LogOut className="size-[18px]" />
        </button>
      </div>
    </div>
  );
}

export default function Sidebar(props) {
  const { open, onClose } = props;
  return (
    <>
      {/* Desktop */}
      <aside className="sticky top-0 hidden h-screen w-[272px] shrink-0 overflow-y-auto border-r border-line bg-canvas px-3 py-5 lg:block">
        <SidebarContent {...props} onClose={undefined} />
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
              className="absolute inset-y-0 left-0 w-[86%] max-w-[320px] overflow-y-auto bg-canvas px-3 py-5 shadow-lift"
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
