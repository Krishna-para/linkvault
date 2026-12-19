import { FolderClosed, Home, Library, Plus, Search } from 'lucide-react';
import { cn } from '../../lib/utils';

/**
 * Floating bottom navigation on phones. The active tab gets a soft pill behind its icon;
 * the add button in the middle is the bright warm gradient so it's always easy to find.
 */
export default function MobileNav({ tab, onTab, onAdd }) {
  const Item = ({ id, icon: Icon, label }) => {
    const active = tab === id;
    return (
      <button
        type="button" onClick={() => onTab(id)} aria-current={active ? 'page' : undefined}
        className="flex flex-1 flex-col items-center gap-0.5 py-2"
      >
        <span className={cn('grid h-8 w-12 place-items-center rounded-full transition-colors', active ? 'bg-cobalt-soft text-cobalt' : 'text-ink-faint')}>
          <Icon className="size-[22px]" strokeWidth={active ? 2.4 : 2} />
        </span>
        <span className={cn('text-[11px]', active ? 'font-bold text-ink' : 'font-medium text-ink-faint')}>{label}</span>
      </button>
    );
  };

  return (
    <nav aria-label="Main" className="fixed inset-x-3 bottom-[max(env(safe-area-inset-bottom),10px)] z-30 lg:hidden">
      <div className="mx-auto flex max-w-md items-center rounded-[26px] bg-surface/95 px-1.5 shadow-lift ring-1 ring-line/70 backdrop-blur-xl">
        <Item id="home" icon={Home} label="Home" />
        <Item id="links" icon={Library} label="Links" />
        <div className="flex flex-1 justify-center">
          <button
            type="button" onClick={onAdd} aria-label="Add link"
            className="btn-warm grid size-[54px] -translate-y-4 place-items-center rounded-[20px] ring-4 ring-canvas transition-transform active:scale-95"
          >
            <Plus className="size-7" strokeWidth={2.6} />
          </button>
        </div>
        <Item id="search" icon={Search} label="Search" />
        <Item id="folders" icon={FolderClosed} label="Folders" />
      </div>
    </nav>
  );
}
