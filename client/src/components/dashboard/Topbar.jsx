import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDownToLine, ArrowUpFromLine, ChevronDown, Crown, LayoutGrid, List, LogOut, MoreHorizontal, Plus, Search, Stethoscope, UserRound, X,
} from 'lucide-react';
import { cn } from '../../lib/utils';

const SORTS = [['', 'Newest first'], ['oldest', 'Oldest first'], ['title', 'Title A–Z'], ['popular', 'Most opened']];

/**
 * Dropdown menu. The panel is drawn in a portal on top of the whole page (position: fixed),
 * so nothing — like the number cards overlapping the Home header — can cover it.
 */
function Menu({ trigger, children, align = 'right' }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const ref = useRef(null);
  const panelRef = useRef(null);

  const place = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    setPos(align === 'right'
      ? { top: r.bottom + 8, right: Math.max(8, window.innerWidth - r.right) }
      : { top: r.bottom + 8, left: Math.max(8, r.left) });
  };

  useEffect(() => {
    if (!open) return undefined;
    place();
    const close = (e) => {
      if (!ref.current?.contains(e.target) && !panelRef.current?.contains(e.target)) setOpen(false);
    };
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    const shut = () => setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    document.addEventListener('keydown', esc);
    window.addEventListener('resize', shut);
    window.addEventListener('scroll', shut, true);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('touchstart', close);
      document.removeEventListener('keydown', esc);
      window.removeEventListener('resize', shut);
      window.removeEventListener('scroll', shut, true);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="relative" ref={ref}>
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      {createPortal(
        <AnimatePresence>
          {open && pos && (
            <motion.div
              ref={panelRef}
              role="menu"
              initial={{ opacity: 0, y: -4, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.12 }}
              style={{ position: 'fixed', ...pos }}
              className="z-[60] w-64 max-w-[calc(100vw-16px)] rounded-2xl border border-line bg-surface p-1.5 text-ink shadow-lift"
              onClick={() => setOpen(false)}
            >
              {children}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}

const menuItem = 'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-ink hover:bg-raised';

/** Your avatar at the top right: profile, admin panel and log out. */
function AccountMenu({ user, onProfile, onLogout }) {
  if (!user) return null;
  return (
    <Menu
      trigger={({ toggle, open }) => (
        <button
          type="button" onClick={toggle} aria-expanded={open} aria-label="Your account"
          className="grid size-10 shrink-0 place-items-center rounded-full p-[2px] transition-transform hover:scale-105"
          style={{ background: 'var(--grad-brand)' }}
        >
          <span className="grid size-full place-items-center rounded-full bg-surface font-display text-[15px] font-bold text-cobalt">
            {(user.name || '?').slice(0, 1).toUpperCase()}
          </span>
        </button>
      )}
    >
      <div className="px-3 pt-2 pb-2.5">
        <p className="truncate text-[14px] font-bold">{user.name}</p>
        <p className="truncate text-[12.5px] text-ink-faint">{user.isDemo ? 'Demo account, deleted in 24 hours' : user.email || user.phone}</p>
      </div>
      <div className="my-1 border-t border-line" />
      <button type="button" role="menuitem" className={menuItem} onClick={onProfile}><UserRound className="size-4 text-ink-faint" /> Your profile</button>
      {user.role === 'admin' && (
        <button type="button" role="menuitem" className={menuItem} onClick={() => { window.location.href = '/admin'; }}><Crown className="size-4 text-amber-500" /> Admin panel</button>
      )}
      <div className="my-1 border-t border-line" />
      <button type="button" role="menuitem" className={menuItem.replace('text-ink ', 'text-danger ')} onClick={onLogout}><LogOut className="size-4" /> Log out</button>
    </Menu>
  );
}

export default function Topbar({
  search, onSearch, sort, onSort, layout, onLayout, onAdd, onOpenPalette, onImport, onExport, onCheckLinks, showListControls,
  user, onProfile, onLogout,
}) {
  const inputRef = useRef(null);

  // "/" focuses search; Ctrl/Cmd+K opens the command palette
  useEffect(() => {
    const onKey = (e) => {
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenPalette();
      } else if (e.key === '/' && !typing) {
        e.preventDefault();
        inputRef.current?.focus();
      } else if (e.key.toLowerCase() === 'n' && !typing && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        onAdd();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onOpenPalette, onAdd]);

  return (
    <div className="flex items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-ink-faint" />
        <input
          ref={inputRef} type="search" value={search} onChange={(e) => onSearch(e.target.value)}
          placeholder="Search your links"
          aria-label="Search your links"
          className="input pr-24 pl-10 [&::-webkit-search-cancel-button]:hidden"
        />
        <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
          {search ? (
            <button type="button" className="icon-btn size-7" onClick={() => onSearch('')} aria-label="Clear search"><X className="size-4" /></button>
          ) : (
            <button type="button" onClick={onOpenPalette} className="hidden items-center gap-1 sm:flex" aria-label="Open command palette">
              <kbd className="kbd">Ctrl</kbd><kbd className="kbd">K</kbd>
            </button>
          )}
        </div>
      </div>

      {showListControls && (
        <>
          <Menu
            trigger={({ toggle }) => (
              <button type="button" onClick={toggle} className="btn btn-quiet hidden sm:inline-flex">
                {SORTS.find(([v]) => v === sort)[1]} <ChevronDown className="size-4 text-ink-faint" />
              </button>
            )}
          >
            {SORTS.map(([value, label]) => (
              <button key={value} type="button" role="menuitemradio" aria-checked={sort === value} className={cn(menuItem, sort === value && 'font-semibold text-cobalt')} onClick={() => onSort(value)}>
                {label}
              </button>
            ))}
          </Menu>

          <div className="hidden rounded-lg border border-line bg-surface p-0.5 sm:flex" role="radiogroup" aria-label="Layout">
            {[['grid', LayoutGrid, 'Cards'], ['list', List, 'List']].map(([value, Icon, label]) => (
              <button
                key={value} type="button" role="radio" aria-checked={layout === value} aria-label={label} title={label}
                onClick={() => onLayout(value)}
                className={cn('grid size-9 place-items-center rounded-md transition-colors', layout === value ? 'bg-raised text-ink' : 'text-ink-faint hover:text-ink')}
              >
                <Icon className="size-[18px]" />
              </button>
            ))}
          </div>
        </>
      )}

      <ToolsMenu onImport={onImport} onExport={onExport} onCheckLinks={onCheckLinks} />
      <AccountMenu user={user} onProfile={onProfile} onLogout={onLogout} />
    </div>
  );
}

/** The ⋯ menu: import, export and link check. Shared by the desktop top bar and the phone header. */
export function ToolsMenu({ onImport, onExport, onCheckLinks, buttonClassName = 'icon-btn size-[42px] border border-line bg-surface' }) {
  const fileRef = useRef(null);
  return (
    <>
      <Menu
        trigger={({ toggle }) => (
          <button type="button" onClick={toggle} className={buttonClassName} aria-label="More actions">
            <MoreHorizontal className="size-5" />
          </button>
        )}
      >
        <button type="button" className={menuItem} onClick={() => fileRef.current?.click()}>
          <ArrowUpFromLine className="size-4 text-ink-faint" /> Import browser bookmarks
        </button>
        <button type="button" className={menuItem} onClick={() => onExport('json')}><ArrowDownToLine className="size-4 text-ink-faint" /> Export as JSON</button>
        <button type="button" className={menuItem} onClick={() => onExport('csv')}><ArrowDownToLine className="size-4 text-ink-faint" /> Export as CSV</button>
        <button type="button" className={menuItem} onClick={() => onExport('html')}><ArrowDownToLine className="size-4 text-ink-faint" /> Export as bookmarks file</button>
        <div className="my-1 h-px bg-line" />
        <button type="button" className={menuItem} onClick={onCheckLinks}><Stethoscope className="size-4 text-ink-faint" /> Check for links that stopped loading</button>
      </Menu>
      <input
        ref={fileRef} type="file" accept=".html,.htm" className="hidden"
        onChange={(e) => { if (e.target.files[0]) onImport(e.target.files[0]); e.target.value = ''; }}
      />
    </>
  );
}
