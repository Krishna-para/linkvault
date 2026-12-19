import { Link } from 'react-router-dom';
import { Download } from 'lucide-react';
import LinkCover from '../ui/LinkCover';
import { KINDS, KIND_ORDER } from '../../lib/kinds';
import { folderColor, plural } from '../../lib/utils';

/** A collection on Explore: a mosaic of its covers, then name, description and who made it. */
export default function CollectionCard({ c }) {
  const covers = c.covers.map((x, i) => ({ ...x, id: i }));
  const color = folderColor(c.color);
  const kinds = KIND_ORDER.filter((k) => c.kinds[k] && k !== 'website').slice(0, 3);
  return (
    <Link
      to={`/c/${c.slug}`}
      className="group flex flex-col overflow-hidden rounded-[24px] bg-surface shadow-card ring-1 ring-line/70 transition-transform hover:-translate-y-1 hover:shadow-lift"
    >
      <div className="grid aspect-[16/8] grid-cols-[2fr_1fr] grid-rows-2 gap-[3px] bg-line/60">
        {[0, 1, 2].map((i) => (
          <div key={i} className={i === 0 ? 'row-span-2' : ''}>
            {covers[i] ? (
              <LinkCover link={covers[i]} size={i === 0 ? 'card' : 'thumb'} className="size-full" />
            ) : (
              <div className="size-full" style={{ background: `linear-gradient(145deg, ${color}, color-mix(in srgb, ${color} 60%, #1e1b4b))` }} />
            )}
          </div>
        ))}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center gap-2.5">
          <span
            className="grid size-9 shrink-0 place-items-center rounded-xl text-[19px] shadow-sm"
            style={{ background: `linear-gradient(145deg, ${color}, color-mix(in srgb, ${color} 70%, #3b0764))` }}
          >
            {c.emoji || '📁'}
          </span>
          <h3 className="line-clamp-2 text-[16px] leading-snug font-bold tracking-tight group-hover:text-cobalt">{c.name}</h3>
        </div>
        {c.description && <p className="mt-2 line-clamp-2 text-[13.5px] leading-snug text-ink-soft">{c.description}</p>}
        <div className="mt-auto flex items-center gap-2 pt-3.5 text-[12.5px] text-ink-faint">
          <span className="truncate">by {c.owner}</span>
          <span aria-hidden="true">·</span>
          <span className="shrink-0">{plural(c.linkCount, 'link')}</span>
          {c.copyCount > 0 && (
            <span className="ml-auto inline-flex shrink-0 items-center gap-1 font-medium text-ink-soft"><Download className="size-3.5" />{c.copyCount}</span>
          )}
          {kinds.length > 0 && (
            <span className={`flex shrink-0 items-center gap-1 ${c.copyCount > 0 ? '' : 'ml-auto'}`}>
              {kinds.map((k) => {
                const Icon = KINDS[k].icon;
                return <Icon key={k} className="size-3.5" style={{ color: KINDS[k].color }} aria-label={KINDS[k].plural} />;
              })}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
