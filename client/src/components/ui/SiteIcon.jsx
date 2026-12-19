import { useState } from 'react';
import { cn, FOLDER_COLORS, hostname, safeUrl } from '../../lib/utils';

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
