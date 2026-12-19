import { useState } from 'react';
import { Briefcase, Code2, FileText, FolderGit2, Play, Star } from 'lucide-react';
import { coverImage, hostname } from '../../lib/utils';
import { formatCount, formatDuration, KINDS } from '../../lib/kinds';
import SiteIcon, { siteColor } from './SiteIcon';
import { cn } from '../../lib/utils';

const DIFFICULTY_GRADIENT = {
  Easy: 'linear-gradient(135deg, #22c55e, #0d9488)',
  Medium: 'linear-gradient(135deg, #f59e0b, #f97316)',
  Hard: 'linear-gradient(135deg, #f43f5e, #c026d3)',
};

/** Gradient from a base colour towards the brand violet. */
const gradientFrom = (color) => `linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 45%, #7c3aed))`;

/**
 * The picture at the top of a card (or the thumbnail in a row).
 * Real image when there is one — YouTube thumbnails always are — otherwise a
 * generated cover in the link's own colours, so no card ever looks empty:
 *   problems by difficulty, repos dark with their stars, PDFs orange, jobs teal…
 * size: 'card' (big, with label) | 'thumb' (small, icon only)
 */
export default function LinkCover({ link, size = 'card', className, children }) {
  const [failed, setFailed] = useState(false);
  const src = !failed && coverImage(link);
  const m = link.meta || {};
  const isVideo = link.kind === 'youtube' || !!m.videoId || /youtu\.?be/.test(link.url || '');
  const duration = isVideo && m.duration ? formatDuration(m.duration) : null;
  const big = size === 'card';

  let background;
  let content;
  if (!src) {
    switch (link.kind) {
      case 'problem':
        background = DIFFICULTY_GRADIENT[m.difficulty] || gradientFrom('#6366f1');
        content = big ? (
          <div className="flex flex-col items-start gap-1">
            <Code2 className="size-6 opacity-90" />
            <span className="font-display text-[26px] leading-none font-bold">{m.number ? `#${m.number}` : m.platform || 'Problem'}</span>
            {m.number && <span className="text-[12px] font-semibold opacity-85">{m.platform}</span>}
          </div>
        ) : <Code2 className="size-6" />;
        break;
      case 'github':
        background = 'linear-gradient(135deg, #1f2937, #0f172a)';
        content = big ? (
          <div className="flex flex-col items-start gap-1.5">
            <FolderGit2 className="size-6 opacity-90" />
            <span className="max-w-full truncate font-display text-[17px] font-semibold">{m.owner && m.repo ? `${m.owner}/${m.repo}` : hostname(link.url)}</span>
            {m.stars != null && <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-amber-300"><Star className="size-3.5 fill-current" />{formatCount(m.stars)}</span>}
          </div>
        ) : <FolderGit2 className="size-6" />;
        break;
      case 'pdf':
        background = 'linear-gradient(135deg, #fb923c, #e11d48)';
        content = big ? <div className="flex flex-col items-start gap-1"><FileText className="size-7" /><span className="font-display text-[22px] font-bold">PDF</span></div> : <FileText className="size-6" />;
        break;
      case 'job':
        background = 'linear-gradient(135deg, #14b8a6, #0ea5e9)';
        content = big ? (
          <div className="flex flex-col items-start gap-1">
            <Briefcase className="size-6 opacity-90" />
            <span className="max-w-full truncate font-display text-[20px] font-bold">{m.company || 'Job'}</span>
          </div>
        ) : <Briefcase className="size-6" />;
        break;
      default: {
        if (isVideo) {
          background = 'linear-gradient(135deg, #1e1b4b, #e11d48)';
          content = <Play className={cn('fill-white', big ? 'size-10' : 'size-6')} />;
          break;
        }
        const color = siteColor(link.url);
        background = gradientFrom(color);
        content = (
          <span className={cn('grid place-items-center rounded-2xl bg-white/95 shadow-lg', big ? 'size-14' : 'size-9 rounded-xl')}>
            <SiteIcon url={link.url} src={link.favicon} className={big ? 'size-8 rounded-lg text-[17px]' : 'size-5 rounded-md text-[11px]'} />
          </span>
        );
      }
    }
  }

  return (
    <div
      className={cn('relative isolate overflow-hidden bg-raised text-white', className)}
      style={background ? { background } : undefined}
    >
      {src ? (
        <img
          src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <>
          {/* soft decorative circles so generated covers feel alive */}
          <span aria-hidden="true" className="absolute -top-8 -right-6 -z-10 size-28 rounded-full bg-white/15" />
          <span aria-hidden="true" className="absolute -bottom-10 left-1/3 -z-10 size-24 rounded-full bg-white/10" />
          <div className={cn('absolute inset-0 flex', big && link.kind && !['website', 'article', 'youtube'].includes(link.kind) && !isVideo ? 'items-end p-4' : 'items-center justify-center')}>
            {content}
          </div>
        </>
      )}
      {duration && (
        <span className={cn('absolute right-1.5 bottom-1.5 rounded-md bg-black/80 px-1.5 py-0.5 font-semibold text-white tabular-nums', big ? 'text-[12px]' : 'text-[10.5px]')}>
          {duration}
        </span>
      )}
      {children}
    </div>
  );
}

/** Small frosted label on a cover, e.g. "▶ Video". */
export function CoverChip({ kind }) {
  const info = KINDS[kind];
  if (!info || kind === 'website') return null;
  const Icon = info.icon;
  return (
    <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
      <Icon className="size-3.5" /> {info.label}
    </span>
  );
}
