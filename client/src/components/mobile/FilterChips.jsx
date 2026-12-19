import { ArrowUpDown, X } from 'lucide-react';
import { KIND_ORDER, KINDS } from '../../lib/kinds';
import { cn } from '../../lib/utils';

const VIEWS = [
  ['all', 'All', (s) => s.total - s.archived],
  ['favorites', 'Favorites', (s) => s.favorites],
  ['unfiled', 'Unfiled'],
  ['broken', 'Not loading', (s) => s.broken],
  ['archived', 'Archive', (s) => s.archived],
];
const STATUS = [['todo', 'To do'], ['doing', 'In progress'], ['done', 'Done']];
const SORT_LABEL = { '': 'Newest', oldest: 'Oldest', title: 'A–Z', popular: 'Most opened' };

const row = '-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';
const chipClass = (active) => cn(
  'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[14px] font-medium transition-colors',
  active ? 'border-ink bg-ink text-canvas' : 'border-line bg-surface text-ink-soft active:bg-raised',
);

/**
 * Two swipeable rows on the Links tab:
 *   1. where: All, Favorites, Unfiled, Not loading, Archive (+ Sort)
 *   2. what:  To do, In progress, Done, then Videos, Problems, Repos… (only types you have)
 */
export default function FilterChips({ view, stats, tag, onView, onClearTag, sort, onSort, progress, onProgress, kind, onKind }) {
  const kinds = KIND_ORDER.filter((k) => k !== 'website' && stats.kinds?.[k]);
  const counts = { todo: stats.todo, doing: stats.doing, done: stats.done };

  return (
    <>
      <div className={row}>
        {tag && (
          <button type="button" onClick={onClearTag} className={chipClass(true)}>
            #{tag} <X className="size-3.5" aria-label="Remove tag filter" />
          </button>
        )}
        {VIEWS.filter(([id, , count]) => id !== 'broken' || count(stats) > 0).map(([id, label, count]) => (
          <button key={id} type="button" onClick={() => onView(id)} className={chipClass(view === id)}>
            {label}
            {count && count(stats) > 0 && <span className={cn('text-[12px]', view === id ? 'opacity-70' : 'text-ink-faint')}>{count(stats)}</span>}
          </button>
        ))}
        <button type="button" onClick={onSort} className={chipClass(false)}>
          <ArrowUpDown className="size-3.5" /> {SORT_LABEL[sort]}
        </button>
      </div>

      <div className={row}>
        {STATUS.map(([id, label]) => (
          <button key={id} type="button" onClick={() => onProgress(progress === id ? null : id)} className={chipClass(progress === id)}>
            {label}
            {counts[id] > 0 && <span className={cn('text-[12px]', progress === id ? 'opacity-70' : 'text-ink-faint')}>{counts[id]}</span>}
          </button>
        ))}
        {kinds.length > 0 && <span className="my-1.5 w-px shrink-0 bg-line" aria-hidden="true" />}
        {kinds.map((k) => {
          const Icon = KINDS[k].icon;
          return (
            <button key={k} type="button" onClick={() => onKind(kind === k ? null : k)} className={chipClass(kind === k)}>
              <Icon className="size-4" style={kind === k ? undefined : { color: KINDS[k].color }} /> {KINDS[k].plural}
            </button>
          );
        })}
      </div>
    </>
  );
}
