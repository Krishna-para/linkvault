import { motion } from 'motion/react';
import { Archive, ArchiveRestore, Copy, Pencil, Star, Trash2, TriangleAlert, AlarmClock, Sparkles } from 'lucide-react';
import Highlight from '../ui/Highlight';
import { useAiEnabled } from '../../lib/ai';
import SiteIcon from '../ui/SiteIcon';
import LinkFacts from '../ui/LinkFacts';
import LinkCover, { CoverChip } from '../ui/LinkCover';
import ProgressToggle from '../ui/ProgressToggle';
import { cn, folderColor, hostname, safeUrl, timeAgo } from '../../lib/utils';

/** Site icon with a coloured-letter fallback (see SiteIcon). */
const Favicon = SiteIcon;
export { Favicon };

/** Folder label with its emoji (or colour dot). */
export function FolderChip({ name, color, emoji, className }) {
  if (!name) return null;
  const c = folderColor(color);
  return (
    <span
      className={cn('inline-flex min-w-0 shrink items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-semibold', className)}
      style={{ background: `color-mix(in srgb, ${c} 14%, transparent)`, color: `color-mix(in srgb, ${c} 80%, var(--ink))` }}
    >
      {emoji ? <span className="text-[12px] leading-none">{emoji}</span> : <span className="size-2 shrink-0 rounded-full" style={{ background: c }} />}
      <span className="truncate">{name}</span>
    </span>
  );
}

function Action({ label, onClick, children, active, danger }) {
  return (
    <button
      type="button" title={label} aria-label={label}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      className={cn(
        'relative z-10 inline-grid size-8 place-items-center rounded-lg transition-colors',
        danger ? 'text-ink-faint hover:bg-danger/10 hover:text-danger' : 'text-ink-faint hover:bg-raised hover:text-ink',
        active && 'text-amber-500 hover:text-amber-500',
      )}
    >
      {children}
    </button>
  );
}

/**
 * A saved link as a card: colourful cover (thumbnail or generated), type label,
 * one-tap done circle, title, type facts, folder and tags. Actions appear on hover.
 */
export default function LinkCard({ link, query, showFolder = true, onAction, onTagClick, draggable = true, demo = false }) {
  const done = link.progress === 'done';
  const aiEnabled = useAiEnabled() && !demo;

  return (
    <motion.article
      layout={!demo}
      initial={demo ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.15 } }}
      transition={{ duration: 0.22 }}
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData('application/x-linkvault-id', String(link.id));
        e.dataTransfer.effectAllowed = 'move';
      }}
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-[22px] bg-surface shadow-card ring-1 ring-line/70 transition-[transform,box-shadow] duration-200',
        !demo && 'hover:-translate-y-1 hover:shadow-lift',
      )}
    >
      <LinkCover link={link} className={cn('aspect-[16/9] w-full', done && 'opacity-70 saturate-50')}>
        <CoverChip kind={link.kind} />
        {!demo && onAction && (
          <span className="absolute top-2 right-2 z-10 grid place-items-center rounded-full bg-white/95 p-1.5 shadow-md dark:bg-[#15151f]/90">
            <ProgressToggle progress={link.progress} onChange={(p) => onAction('progress', link, p)} />
          </span>
        )}
        {link.status === 'broken' && (
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-danger px-2 py-0.5 text-[11px] font-semibold text-white">
            <TriangleAlert className="size-3" /> Not loading
          </span>
        )}
      </LinkCover>

      <div className="flex flex-1 flex-col gap-2 px-4 pt-3.5 pb-3">
        <div className="flex min-w-0 items-center gap-2 text-[13px] text-ink-faint">
          <Favicon url={link.url} src={link.favicon} />
          <span className="truncate">{hostname(link.url)}</span>
          {link.isFavorite && <Star className="ml-auto size-4 shrink-0 fill-amber-400 text-amber-400" aria-label="Favorite" />}
        </div>

        <a
          href={safeUrl(link.url)} target="_blank" rel="noopener noreferrer"
          onClick={() => onAction?.('open', link)}
          className={cn(
            "line-clamp-2 font-display text-[17px] leading-snug font-semibold tracking-tight after:absolute after:inset-0 after:content-['']",
            done ? 'text-ink-faint line-through decoration-ink-faint/40' : 'text-ink',
          )}
        >
          <Highlight text={link.title || link.url} query={query} />
        </a>

        <LinkFacts link={link} showDuration={false} />

        {link.summary ? (
          <p className="line-clamp-3 text-[13.5px] leading-relaxed text-ink-soft">
            <Sparkles className="mr-1 inline size-3.5 -translate-y-px text-cobalt" aria-label="AI summary" />
            <Highlight text={link.summary} query={query} />
          </p>
        ) : link.description && (
          <p className="line-clamp-2 text-[13.5px] leading-relaxed text-ink-soft">
            <Highlight text={link.description} query={query} />
          </p>
        )}

        {link.notes && (
          <p className="relative z-10 line-clamp-2 rounded-xl bg-mark/20 px-2.5 py-1.5 text-[13px] leading-relaxed text-ink-soft">
            <Highlight text={link.notes} query={query} />
          </p>
        )}

        <div className="mt-auto flex min-h-8 items-center gap-1.5 pt-1.5">
          {showFolder && <FolderChip name={link.folderName} color={link.folderColor} emoji={link.folderEmoji} />}
          {link.tags?.slice(0, 2).map((t) => (
            <button
              key={t} type="button" onClick={() => onTagClick?.(t)}
              className="relative z-10 shrink-0 rounded-full bg-raised px-2 py-0.5 text-[12px] font-medium text-ink-soft hover:bg-cobalt-soft hover:text-cobalt"
            >
              #{t}
            </button>
          ))}
          <span className={cn('ml-auto shrink-0 text-[12px] text-ink-faint', !demo && onAction && '[@media(hover:hover)]:group-hover:hidden [@media(hover:none)]:hidden')}>
            {timeAgo(link.createdAt)}
          </span>
          {!demo && onAction && (
            <div className="ml-auto hidden items-center [@media(hover:hover)]:group-focus-within:flex [@media(hover:hover)]:group-hover:flex [@media(hover:none)]:flex">
              <Action label={link.isFavorite ? 'Remove from favorites' : 'Add to favorites'} active={link.isFavorite} onClick={() => onAction('favorite', link)}>
                <Star className={cn('size-4', link.isFavorite && 'fill-current')} />
              </Action>
              {link.progress !== 'done' && (
                <Action label="Remind me later" active={!!link.remindAt} onClick={() => onAction('remind', link)}><AlarmClock className="size-4" /></Action>
              )}
              {aiEnabled && !link.summary && (
                <Action label="Summarize with AI" onClick={() => onAction('summarize', link)}><Sparkles className="size-4" /></Action>
              )}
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
