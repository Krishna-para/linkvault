import { motion } from 'motion/react';
import { AlarmClock, MoreVertical, Star, TriangleAlert } from 'lucide-react';
import Highlight from '../ui/Highlight';
import SiteIcon from '../ui/SiteIcon';
import LinkCover from '../ui/LinkCover';
import LinkFacts from '../ui/LinkFacts';
import ProgressToggle from '../ui/ProgressToggle';
import { FolderChip } from '../dashboard/LinkCard';
import { cn, hostname, safeUrl, timeAgo } from '../../lib/utils';
import { formatRemind } from '../../lib/remind';

/**
 * A link on the phone, in three clean lines next to its thumbnail:
 *   1. title   2. type facts (or the site)   3. folder and time
 * Tap the row to open the link; the circle marks it done; ⋮ opens everything else.
 */
export default function MobileLinkRow({ link, query, showFolder = true, onAction, onMore }) {
  const done = link.progress === 'done';
  const facts = <LinkFacts link={link} compact showDuration={false} />;
  const hasFacts = link.kind && link.kind !== 'website';

  return (
    <motion.li
      layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, x: -24, transition: { duration: 0.15 } }}
      className="relative flex items-center gap-3 py-3 pr-1.5 pl-3 active:bg-raised/70"
    >
      <LinkCover link={link} size="thumb" className={cn('h-16 w-[92px] shrink-0 rounded-2xl', done && 'opacity-60 saturate-50')} />

      <div className="min-w-0 flex-1">
        <a
          href={safeUrl(link.url)} target="_blank" rel="noopener noreferrer"
          onClick={() => onAction('open', link)}
          className={cn(
            "line-clamp-2 text-[15px] leading-snug font-semibold after:absolute after:inset-0 after:content-['']",
            done ? 'text-ink-faint line-through decoration-ink-faint/40' : 'text-ink',
          )}
        >
          <Highlight text={link.title || link.url} query={query} />
        </a>

        <div className="mt-1">
          {hasFacts ? facts : (
            <span className="flex min-w-0 items-center gap-1.5 text-[12px] text-ink-faint">
              <SiteIcon url={link.url} src={link.favicon} className="size-3.5" />
              <span className="truncate">{hostname(link.url)}</span>
            </span>
          )}
        </div>

        <div className="mt-1.5 flex min-w-0 items-center gap-2 text-[12px] text-ink-faint">
          {showFolder && <FolderChip name={link.folderName} color={link.folderColor} emoji={link.folderEmoji} className="max-w-[60%] py-px text-[11.5px]" />}
          {link.isFavorite && <Star className="size-3.5 shrink-0 fill-amber-400 text-amber-400" aria-label="Favorite" />}
          {link.status === 'broken' && <TriangleAlert className="size-3.5 shrink-0 text-danger" aria-label="Not loading" />}
          {link.remindAt && link.progress !== 'done' ? (
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-medium text-amber-600 dark:text-amber-400"><AlarmClock className="size-3.5" />{formatRemind(link.remindAt)}</span>
          ) : (
            <span className="shrink-0 whitespace-nowrap">{timeAgo(link.createdAt)}</span>
          )}
        </div>
      </div>

      <div className="relative z-10 flex shrink-0 flex-col items-center gap-1">
        <ProgressToggle progress={link.progress} onChange={(p) => onAction('progress', link, p)} />
        <button
          type="button" onClick={() => onMore(link)} aria-label={`More actions for ${link.title || 'link'}`}
          className="grid size-9 place-items-center rounded-full text-ink-faint active:bg-raised"
        >
          <MoreVertical className="size-5" />
        </button>
      </div>
    </motion.li>
  );
}
