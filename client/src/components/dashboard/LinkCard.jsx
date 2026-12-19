import { useState } from 'react';
import { motion } from 'motion/react';
import { Archive, ArchiveRestore, Copy, Pencil, Star, Trash2, TriangleAlert } from 'lucide-react';
import Highlight from '../ui/Highlight';
import SiteIcon, { VideoDuration } from '../ui/SiteIcon';
import LinkFacts from '../ui/LinkFacts';
import ProgressToggle from '../ui/ProgressToggle';
import { formatDuration } from '../../lib/kinds';
import { cn, folderColor, hostname, safeUrl, timeAgo } from '../../lib/utils';

/** Site icon with a coloured-letter fallback (see SiteIcon). */
const Favicon = SiteIcon;

/** Preview image on desktop cards; hides itself if the image fails to load. */
function CardImage({ src, duration }) {
  const [failed, setFailed] = useState(false);
  if (!safeUrl(src) || failed) return null;
  return (
    <span className="relative mb-1 block overflow-hidden rounded-lg border border-line">
      <img
        src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)}
        className="aspect-[1.91/1] w-full bg-raised object-cover"
      />
      {duration && <VideoDuration className="right-1.5 bottom-1.5 text-[12px]">{duration}</VideoDuration>}
    </span>
  );
}
export { Favicon };

/** Small icon button that only appears on hover (desktop) but is always visible on touch screens. */
function Action({ label, onClick, children, active, danger }) {
  return (
    <button
      type="button" title={label} aria-label={label}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      className={cn(
        'inline-grid size-8 place-items-center rounded-md transition-colors',
        danger ? 'text-ink-faint hover:bg-danger/10 hover:text-danger' : 'text-ink-faint hover:bg-raised hover:text-ink',
        active && 'text-amber-500 hover:text-amber-500',
      )}
    >
      {children}
    </button>
  );
}

/**
 * A saved link drawn as a library catalog card:
 * the coloured tab on top names its folder, the punched hole sits at the bottom.
 */
export default function LinkCard({ link, query, showFolder = true, onAction, onTagClick, draggable = true, demo = false }) {
  const tabColor = link.folderName ? folderColor(link.folderColor) : null;
  const showTab = showFolder && link.folderName;

  return (
    <motion.article
      layout={!demo}
      initial={demo ? false : { opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.15 } }}
      transition={{ duration: 0.2 }}
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData('application/x-linkvault-id', String(link.id));
        e.dataTransfer.effectAllowed = 'move';
      }}
      className={cn('group relative flex flex-col', showFolder ? 'pt-[22px]' : 'pt-0')}
    >
      {showTab && (
        <div
          className="absolute top-0 left-4 flex h-[23px] max-w-[70%] items-center gap-1.5 rounded-t-md border border-b-0 border-line bg-surface px-2.5 text-[12px] font-semibold text-ink-soft"
        >
          <span className="size-2 shrink-0 rounded-full" style={{ background: tabColor }} />
          <span className="truncate">{link.folderName}</span>
        </div>
      )}

      <div
        className={cn(
          'relative flex flex-1 flex-col rounded-xl border border-line bg-surface shadow-card transition-[border-color,box-shadow] duration-200',
          !demo && 'hover:border-line-strong hover:shadow-lift',
        )}
        style={showTab ? { boxShadow: `inset 0 3px 0 ${tabColor}` } : undefined}
      >
        <div className="flex flex-1 flex-col gap-2 px-4 pt-4 pb-3">
          <CardImage src={link.image} duration={link.kind === 'youtube' ? formatDuration(link.meta?.duration) : null} />
          <div className="flex min-w-0 items-center gap-2 text-[13px] text-ink-faint">
            <Favicon url={link.url} src={link.favicon} />
            <span className="truncate">{hostname(link.url)}</span>
            {link.status === 'broken' && (
              <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-danger/10 px-2 py-0.5 text-[11px] font-semibold text-danger">
                <TriangleAlert className="size-3" /> Not loading
              </span>
            )}
            {link.isFavorite && link.status !== 'broken' && <Star className="ml-auto size-3.5 fill-amber-400 text-amber-400" aria-label="Favorite" />}
            {!demo && onAction && (
              <ProgressToggle
                progress={link.progress} onChange={(p) => onAction('progress', link, p)}
                className={link.isFavorite || link.status === 'broken' ? 'ml-1' : 'ml-auto'}
              />
            )}
          </div>

          <a
            href={safeUrl(link.url)} target="_blank" rel="noopener noreferrer"
            onClick={() => onAction?.('open', link)}
            className={cn(
              "line-clamp-2 font-display text-[17px] leading-snug font-semibold tracking-tight decoration-cobalt/40 underline-offset-4 hover:underline after:absolute after:inset-0 after:content-['']",
              link.progress === 'done' ? 'text-ink-faint' : 'text-ink',
            )}
          >
            <Highlight text={link.title || link.url} query={query} />
          </a>

          <LinkFacts link={link} showDuration={!safeUrl(link.image)} />

          {link.description && (
            <p className="line-clamp-2 text-sm leading-relaxed text-ink-soft">
              <Highlight text={link.description} query={query} />
            </p>
          )}

          {link.notes && (
            <p className="relative z-10 line-clamp-3 border-l-2 border-mark pl-2.5 text-[13px] leading-relaxed text-ink-soft italic">
              <Highlight text={link.notes} query={query} />
            </p>
          )}

          {link.tags?.length > 0 && (
            <div className="relative z-10 mt-auto flex flex-wrap gap-1.5 pt-1">
              {link.tags.map((t) => (
                <button
                  key={t} type="button" onClick={() => onTagClick?.(t)}
                  className="rounded-md bg-raised px-2 py-0.5 text-[12px] font-medium text-ink-soft transition-colors hover:bg-cobalt-soft hover:text-cobalt"
                >
                  #{t}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* footer: punched hole + date + actions */}
        <div className="relative z-10 flex h-11 items-center border-t border-dashed border-line px-2.5">
          <span className="ml-1.5 text-[12px] whitespace-nowrap text-ink-faint">
            {timeAgo(link.createdAt)}
            {link.clickCount > 0 && <span className="ml-2">opened {link.clickCount}×</span>}
          </span>
          <span aria-hidden="true" className={cn('absolute left-1/2 size-3 -translate-x-1/2 rounded-full border border-line bg-canvas transition-opacity', !demo && '[@media(hover:hover)]:group-hover:opacity-0 [@media(hover:none)]:hidden')} />
          {!demo && (
            <div className="ml-auto flex items-center transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100">
              <Action label={link.isFavorite ? 'Remove from favorites' : 'Add to favorites'} active={link.isFavorite} onClick={() => onAction('favorite', link)}>
                <Star className={cn('size-4', link.isFavorite && 'fill-current')} />
              </Action>
              <Action label="Copy link" onClick={() => onAction('copy', link)}><Copy className="size-4" /></Action>
              <Action label="Edit" onClick={() => onAction('edit', link)}><Pencil className="size-4" /></Action>
              <Action label={link.isArchived ? 'Move out of archive' : 'Archive'} onClick={() => onAction('archive', link)}>
                {link.isArchived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
              </Action>
              <Action label="Delete" danger onClick={() => onAction('delete', link)}><Trash2 className="size-4" /></Action>
            </div>
          )}
        </div>
      </div>
    </motion.article>
  );
}
