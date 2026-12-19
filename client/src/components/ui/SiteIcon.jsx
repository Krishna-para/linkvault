import { useState } from 'react';
import { Play } from 'lucide-react';
import { cn, FOLDER_COLORS, hostname, safeUrl } from '../../lib/utils';
import { formatDuration } from '../../lib/kinds';

const PALETTE = Object.values(FOLDER_COLORS);

/** Stable colour per website, so the same site always gets the same letter tile. */
export function siteColor(url) {
  const host = hostname(url || '');
  let h = 0;
  for (let i = 0; i < host.length; i++) h = (h * 31 + host.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

const siteLetter = (url) => (hostname(url || '?').replace(/^(m|mobile|en)\./, '')[0] || '?').toUpperCase();

/**
 * The website's icon. When the site has none (or it fails to load),
 * shows the site's first letter on a colour tile instead of a grey square.
 */
export default function SiteIcon({ url, src, className }) {
  const [failed, setFailed] = useState(false);
  if (safeUrl(src) && !failed) {
    return (
      <img
        src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)}
        className={cn('size-4 shrink-0 rounded-[4px] object-contain', className)}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn('inline-grid size-4 shrink-0 place-items-center rounded-[4px] text-[10px] leading-none font-bold text-white', className)}
      style={{ background: siteColor(url) }}
    >
      {siteLetter(url)}
    </span>
  );
}

/**
 * Preview picture for a link (YouTube thumbnail, article image…).
 * Falls back to a soft tile with the site icon, so rows never look empty.
 */
export function Thumb({ link, className }) {
  const [failed, setFailed] = useState(false);
  const image = !failed && safeUrl(link.image);
  const isVideo = link.kind === 'youtube';
  const duration = isVideo && link.meta?.duration ? formatDuration(link.meta.duration) : null;
  const color = siteColor(link.url);

  return (
    <span className={cn('relative block shrink-0 overflow-hidden rounded-lg', className)}>
      {image ? (
        <img
          src={image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)}
          className="size-full bg-raised object-cover"
        />
      ) : (
        <span
          aria-hidden="true" className="grid size-full place-items-center"
          style={{ background: `color-mix(in srgb, ${isVideo ? '#e5383b' : color} 14%, var(--surface))` }}
        >
          {isVideo ? <Play className="size-6 fill-[#e5383b] text-[#e5383b]" /> : <SiteIcon url={link.url} src={link.favicon} className="size-7 rounded-md text-[14px]" />}
        </span>
      )}
      {duration && <VideoDuration>{duration}</VideoDuration>}
    </span>
  );
}

/** "12:34" in the corner of a video thumbnail, like YouTube itself. */
export function VideoDuration({ children, className }) {
  return (
    <span className={cn('absolute right-1 bottom-1 rounded bg-black/80 px-1 py-px text-[11px] font-semibold text-white tabular-nums', className)}>
      {children}
    </span>
  );
}
