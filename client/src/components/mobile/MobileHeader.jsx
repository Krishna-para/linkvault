import { ChevronLeft } from 'lucide-react';
import { LogoMark } from '../ui/Logo';
import { ToolsMenu } from '../dashboard/Topbar';

/**
 * Sticky top bar on phones: title on the left, tools menu and your avatar on the right.
 * Pass onBack to show a back arrow (e.g. inside a folder).
 */
export default function MobileHeader({ title, onBack, user, onAccount, tools, children }) {
  return (
    <header className="sticky top-0 z-20 -mx-4 bg-canvas/90 px-4 pt-[max(env(safe-area-inset-top),10px)] pb-2 backdrop-blur-md">
      <div className="flex h-12 items-center gap-2">
        {onBack ? (
          <button type="button" onClick={onBack} className="-ml-2 grid size-10 place-items-center rounded-full active:bg-raised" aria-label="Back">
            <ChevronLeft className="size-6" />
          </button>
        ) : (
          <LogoMark className="size-8" />
        )}
        <h1 className="min-w-0 flex-1 truncate font-display text-[22px] font-bold tracking-tight">{title}</h1>
        {tools && <ToolsMenu {...tools} buttonClassName="grid size-10 place-items-center rounded-full text-ink-soft active:bg-raised" />}
        <button
          type="button" onClick={onAccount} aria-label="Account and settings"
          className="ml-1 grid size-9 place-items-center rounded-full bg-cobalt-soft font-display text-[15px] font-bold text-cobalt"
        >
          {(user?.name || '?').slice(0, 1).toUpperCase()}
        </button>
      </div>
      {children}
    </header>
  );
}
