import { cn } from '../../lib/utils';

/** The mark is a catalog card with a punched hole: every saved link is a card in your catalog. */
export function LogoMark({ className }) {
  return (
    <svg viewBox="0 0 64 64" className={cn('size-8 shrink-0', className)} aria-hidden="true">
      <rect width="64" height="64" rx="15" fill="var(--cobalt)" />
      <path d="M15 23a4 4 0 0 1 4-4h9l3 4h14a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H19a4 4 0 0 1-4-4z" fill="#fff" />
      <circle cx="32" cy="40" r="3.2" fill="var(--cobalt)" />
      <rect x="22" y="29" width="20" height="2.6" rx="1.3" fill="var(--cobalt)" opacity=".35" />
    </svg>
  );
}

export default function Logo({ className, markClassName }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 font-display text-[19px] font-bold tracking-tight', className)}>
      <LogoMark className={markClassName} />
      LinkVault
    </span>
  );
}
