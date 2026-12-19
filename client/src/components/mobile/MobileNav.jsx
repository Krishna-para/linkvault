import { FolderClosed, Home, Library, Plus, Search } from 'lucide-react';
import { cn } from '../../lib/utils';

/**
 * Bottom navigation on phones. Stays fixed at the bottom; the active tab gets a pill
 * behind its icon (like Android's own apps). The add button sits in the middle for the thumb.
 */
export default function MobileNav({ tab, onTab, onAdd }) {
  const Item = ({ id, icon: Icon, label }) => {
    const active = tab === id;
    return (
      <button
        type="button" onClick={() => onTab(id)} aria-current={active ? 'page' : undefined}
        className="flex flex-1 flex-col items-center gap-1 pt-2 pb-1.5"
      >
        <span className={cn('grid h-8 w-14 place-items-center rounded-full transition-colors', active ? 'bg-cobalt-soft text-cobalt' : 'text-ink-soft')}>
          <Icon className="size-[22px]" strokeWidth={active ? 2.3 : 1.9} />
        </span>
        <span className={cn('text-[12px]', active ? 'font-semibold text-ink' : 'text-ink-soft')}>{label}</span>
      </button>
    );
  };

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <div className="mx-auto flex max-w-lg items-end px-1">
        <Item id="home" icon={Home} label="Home" />
        <Item id="links" icon={Library} label="Links" />
        <div className="flex flex-1 justify-center pb-2">
          <button
            type="button" onClick={onAdd} aria-label="Add link"
            className="grid size-[52px] -translate-y-1 place-items-center rounded-2xl bg-cobalt text-white shadow-[0_8px_20px_-6px_rgb(51_70_230/0.6)] transition-transform active:scale-95"
          >
            <Plus className="size-7" strokeWidth={2.5} />
          </button>
        </div>
        <Item id="search" icon={Search} label="Search" />
        <Item id="folders" icon={FolderClosed} label="Folders" />
      </div>
    </nav>
  );
}
