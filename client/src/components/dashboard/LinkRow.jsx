import { motion } from 'motion/react';
import { Archive, ArchiveRestore, Copy, Pencil, Star, Trash2, TriangleAlert } from 'lucide-react';
import Highlight from '../ui/Highlight';
import { Favicon } from './LinkCard';
import LinkFacts from '../ui/LinkFacts';
import ProgressToggle from '../ui/ProgressToggle';
import { cn, folderColor, hostname, safeUrl, timeAgo } from '../../lib/utils';

/** Compact list view of a link — for scanning many links quickly. */
export default function LinkRow({ link, query, showFolder = true, onAction, onTagClick }) {
  const act = (name) => (e) => { e.stopPropagation(); onAction(name, link); };
  const btn = 'inline-grid size-8 place-items-center rounded-md text-ink-faint transition-colors hover:bg-raised hover:text-ink';

  return (
    <motion.li
      layout
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('application/x-linkvault-id', String(link.id));
        e.dataTransfer.effectAllowed = 'move';
      }}
      className="group relative flex items-center gap-3.5 border-b border-line px-4 py-3 last:border-b-0 hover:bg-raised/60"
    >
      <ProgressToggle size="sm" progress={link.progress} onChange={(p) => onAction('progress', link, p)} />
      <Favicon url={link.url} src={link.favicon} className="size-5" />
      <div className="min-w-0 flex-1">
        <a
          href={safeUrl(link.url)} target="_blank" rel="noopener noreferrer"
          onClick={() => onAction('open', link)}
          className={cn("block truncate font-semibold after:absolute after:inset-0 after:content-[''] hover:text-cobalt", link.progress === 'done' ? 'text-ink-faint' : 'text-ink')}
        >
          <Highlight text={link.title || link.url} query={query} />
        </a>
        <div className="mt-0.5 flex min-w-0 items-center gap-2.5 text-[13px] text-ink-faint">
          <LinkFacts link={link} compact className="shrink-0" />
          <span className="truncate">{hostname(link.url)}</span>
          {showFolder && link.folderName && (
            <span className="hidden shrink-0 items-center gap-1.5 sm:inline-flex">
              <span className="size-2 rounded-full" style={{ background: folderColor(link.folderColor) }} />
              {link.folderName}
            </span>
          )}
          {link.tags?.slice(0, 3).map((t) => (
            <button key={t} type="button" onClick={() => onTagClick(t)} className="relative z-10 hidden shrink-0 hover:text-cobalt md:inline">
              #{t}
            </button>
          ))}
        </div>
      </div>
      {link.status === 'broken' && <TriangleAlert className="size-4 shrink-0 text-danger" aria-label="Not loading" />}
      {link.isFavorite && <Star className="size-4 shrink-0 fill-amber-400 text-amber-400" aria-label="Favorite" />}
      <span className="hidden w-20 shrink-0 text-right text-[13px] text-ink-faint sm:block">{timeAgo(link.createdAt)}</span>
      <div className="relative z-10 flex shrink-0 items-center transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100">
        <button type="button" className={cn(btn, 'hidden sm:inline-grid')} aria-label="Favorite" onClick={act('favorite')}><Star className="size-4" /></button>
        <button type="button" className={cn(btn, 'hidden sm:inline-grid')} aria-label="Copy link" onClick={act('copy')}><Copy className="size-4" /></button>
        <button type="button" className={btn} aria-label="Edit" onClick={act('edit')}><Pencil className="size-4" /></button>
        <button type="button" className={cn(btn, 'hidden sm:inline-grid')} aria-label={link.isArchived ? 'Move out of archive' : 'Archive'} onClick={act('archive')}>
          {link.isArchived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
        </button>
        <button type="button" className={cn(btn, 'hover:text-danger')} aria-label="Delete" onClick={act('delete')}><Trash2 className="size-4" /></button>
      </div>
    </motion.li>
  );
}
