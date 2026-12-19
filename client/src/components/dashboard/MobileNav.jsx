import { Home, Library, Menu, Plus, Search } from 'lucide-react';
import { cn } from '../../lib/utils';

/** Bottom navigation on phones. The add button sits in the middle where a thumb reaches it. */
export default function MobileNav({ view, onSelect, onAdd, onSearch, onMenu }) {
  const item = (active) => cn(
    'flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium',
    active ? 'text-cobalt' : 'text-ink-faint',
  );
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 flex items-end border-t border-line bg-surface/95 px-2 pb-[max(env(safe-area-inset-bottom),6px)] backdrop-blur lg:hidden"
      aria-label="Main"
    >
      <button type="button" className={item(view === 'home')} onClick={() => onSelect({ view: 'home', folderId: null, tag: null })}>
        <Home className="size-[22px]" /> Home
      </button>
      <button type="button" className={item(view === 'all')} onClick={() => onSelect({ view: 'all', folderId: null, tag: null })}>
        <Library className="size-[22px]" /> Links
      </button>
      <div className="flex flex-1 justify-center">
        <button
          type="button" onClick={onAdd} aria-label="Add link"
          className="-mt-5 grid size-14 place-items-center rounded-2xl bg-cobalt text-white shadow-lift active:scale-95"
        >
          <Plus className="size-7" strokeWidth={2.4} />
        </button>
      </div>
      <button type="button" className={item(false)} onClick={onSearch}>
        <Search className="size-[22px]" /> Search
      </button>
      <button type="button" className={item(false)} onClick={onMenu}>
        <Menu className="size-[22px]" /> Folders
      </button>
    </nav>
  );
}
