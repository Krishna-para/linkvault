import { KIND_ORDER, KINDS, PROGRESS } from '../../lib/kinds';
import { cn } from '../../lib/utils';

/**
 * Status (All / To do / In progress / Done) and type filters (Videos, Problems, Repos…).
 * Types only appear once you have links of that type.
 */
export default function FilterBar({ stats, progress, kind, onProgress, onKind, className }) {
  const kinds = KIND_ORDER.filter((k) => k !== 'website' && stats.kinds?.[k]);
  const statusOptions = [[null, 'All'], ...Object.entries(PROGRESS).map(([id, { label }]) => [id, label])];
  const counts = { todo: stats.todo, doing: stats.doing, done: stats.done };

  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-2.5', className)}>
      <div className="flex rounded-lg border border-line bg-surface p-0.5" role="radiogroup" aria-label="Filter by status">
        {statusOptions.map(([id, label]) => (
          <button
            key={label} type="button" role="radio" aria-checked={progress === id}
            onClick={() => onProgress(id)}
            className={cn(
              'rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors',
              progress === id ? 'bg-raised text-ink' : 'text-ink-soft hover:text-ink',
            )}
          >
            {label}
            {id && counts[id] > 0 && <span className="ml-1.5 text-[12px] text-ink-faint tabular-nums">{counts[id]}</span>}
          </button>
        ))}
      </div>

      {kinds.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Filter by type">
          {kinds.map((k) => {
            const Icon = KINDS[k].icon;
            const active = kind === k;
            return (
              <button
                key={k} type="button" role="radio" aria-checked={active}
                onClick={() => onKind(active ? null : k)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors',
                  active ? 'border-ink bg-ink text-canvas' : 'border-line bg-surface text-ink-soft hover:border-line-strong',
                )}
              >
                <Icon className="size-3.5" style={active ? undefined : { color: KINDS[k].color }} />
                {KINDS[k].plural}
                <span className={cn('text-[12px] tabular-nums', active ? 'opacity-70' : 'text-ink-faint')}>{stats.kinds[k]}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
