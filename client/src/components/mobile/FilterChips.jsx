import { ArrowUpDown, X } from 'lucide-react';
import { cn } from '../../lib/utils';

const CHIPS = [
  ['all', 'All', (s) => s.total - s.archived],
  ['favorites', 'Favorites', (s) => s.favorites],
  ['unfiled', 'Unfiled'],
  ['broken', 'Not loading', (s) => s.broken],
  ['archived', 'Archive', (s) => s.archived],
];
const SORT_LABEL = { '': 'Newest', oldest: 'Oldest', title: 'A–Z', popular: 'Most opened' };

/** Swipeable row of filters for the Links tab. "Not loading" only appears when something broke. */
export default function FilterChips({ view, stats, tag, onView, onClearTag, sort, onSort }) {
  const chip = (active) => cn(
    'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[14px] font-medium transition-colors',
    active ? 'border-ink bg-ink text-canvas' : 'border-line bg-surface text-ink-soft active:bg-raised',
  );
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pt-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {tag && (
        <button type="button" onClick={onClearTag} className={chip(true)}>
          #{tag} <X className="size-3.5" aria-label="Remove tag filter" />
        </button>
      )}
      {CHIPS.filter(([id, , count]) => id !== 'broken' || count(stats) > 0).map(([id, label, count]) => (
        <button key={id} type="button" onClick={() => onView(id)} className={chip(view === id)}>
          {label}
          {count && count(stats) > 0 && <span className={cn('text-[12px]', view === id ? 'opacity-70' : 'text-ink-faint')}>{count(stats)}</span>}
        </button>
      ))}
      <button type="button" onClick={onSort} className={chip(false)}>
        <ArrowUpDown className="size-3.5" /> {SORT_LABEL[sort]}
      </button>
    </div>
  );
}
