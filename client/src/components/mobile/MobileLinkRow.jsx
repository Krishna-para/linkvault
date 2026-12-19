import { motion } from 'motion/react';
import { MoreVertical, Star, TriangleAlert } from 'lucide-react';
import Highlight from '../ui/Highlight';
import SiteIcon, { Thumb } from '../ui/SiteIcon';
import LinkFacts from '../ui/LinkFacts';
import ProgressToggle from '../ui/ProgressToggle';
import { cn, folderColor, hostname, safeUrl, timeAgo } from '../../lib/utils';

/**
 * A link on the phone: thumbnail, two-line title, site and folder.
 * Tap the row to open the link; tap ⋮ for everything else.
 */
export default function MobileLinkRow({ link, query, showFolder = true, onAction, onMore }) {
  return (
    <motion.li
      layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, x: -24, transition: { duration: 0.15 } }}
      className="relative flex items-center gap-3 py-3 pr-1 pl-4 active:bg-raised/70"
    >
      <Thumb link={link} className={cn('h-[62px] w-[88px]', link.progress === 'done' && 'opacity-60')} />

      <div className="min-w-0 flex-1">
        <a
          href={safeUrl(link.url)} target="_blank" rel="noopener noreferrer"
          onClick={() => onAction('open', link)}
          className={cn("line-clamp-2 text-[15px] leading-snug font-semibold after:absolute after:inset-0 after:content-['']", link.progress === 'done' ? 'text-ink-faint' : 'text-ink')}
        >
          <Highlight text={link.title || link.url} query={query} />
        </a>
        <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[13px] text-ink-faint">
          <SiteIcon url={link.url} src={link.favicon} className="size-3.5" />
          <span className="truncate">{hostname(link.url)}</span>
          {showFolder && link.folderName && (
            <>
              <span className="mx-0.5 size-1 shrink-0 rounded-full bg-line-strong" aria-hidden="true" />
              <span className="size-2 shrink-0 rounded-[3px]" style={{ background: folderColor(link.folderColor) }} />
              <span className="max-w-[40%] shrink-0 truncate">{link.folderName}</span>
            </>
          )}
        </div>
        <LinkFacts link={link} compact showDuration={false} className="mt-1" />
        <div className="mt-1 flex items-center gap-2 text-[12px] text-ink-faint">
          {link.isFavorite && <Star className="size-3.5 fill-amber-400 text-amber-400" aria-label="Favorite" />}
          {link.status === 'broken' && (
            <span className="inline-flex items-center gap-1 font-semibold text-danger"><TriangleAlert className="size-3.5" /> Not loading</span>
          )}
          <span>{timeAgo(link.createdAt)}</span>
          {link.tags?.length > 0 && <span className="truncate">#{link.tags.slice(0, 2).join(' #')}</span>}
        </div>
      </div>

      <ProgressToggle progress={link.progress} onChange={(p) => onAction('progress', link, p)} className="ml-1" />
      <button
        type="button" onClick={() => onMore(link)} aria-label={`More actions for ${link.title || 'link'}`}
        className="relative z-10 grid size-11 shrink-0 place-items-center rounded-full text-ink-faint active:bg-raised"
      >
        <MoreVertical className="size-5" />
      </button>
    </motion.li>
  );
}
