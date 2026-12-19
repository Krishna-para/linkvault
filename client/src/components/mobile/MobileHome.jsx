import { FolderPlus, Plus, TriangleAlert } from 'lucide-react';
import MobileLinkRow from './MobileLinkRow';
import SiteIcon from '../ui/SiteIcon';
import InstallApp from '../ui/InstallApp';
import { folderColor, hostname, plural, safeUrl } from '../../lib/utils';

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Working late';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function SectionTitle({ children, action, onAction }) {
  return (
    <div className="mt-8 mb-3 flex items-baseline justify-between">
      <h2 className="text-[19px] font-semibold tracking-tight">{children}</h2>
      {action && <button type="button" onClick={onAction} className="text-[14px] font-semibold text-cobalt">{action}</button>}
    </div>
  );
}

/** Phone home: greeting, folders you can swipe through, recent links and the ones you open most. */
export default function MobileHome({ user, stats, recent, inProgress = [], folders, onSelect, onOpenFolder, onAdd, onNewFolder, onAction, onMore, onSeeAll }) {
  const firstName = (user?.name || '').split(' ')[0];
  const active = stats.total - stats.archived;

  if (active === 0 && stats.archived === 0) {
    return (
      <div className="pt-10 text-center">
        <h2 className="text-[28px] leading-tight font-bold tracking-tight">{greeting()}, {firstName}.</h2>
        <p className="mx-auto mt-3 max-w-xs text-ink-soft">Your vault is empty. Share a link to LinkVault from any app, or tap + to paste one.</p>
        <div className="mx-auto mt-8 grid max-w-xs gap-2.5">
          <button type="button" className="btn btn-primary py-3.5 text-base" onClick={onAdd}><Plus className="size-5" /> Add your first link</button>
          <button type="button" className="btn btn-quiet py-3.5 text-base" onClick={onNewFolder}><FolderPlus className="size-5" /> Create a folder</button>
        </div>
        <InstallApp className="mt-10 text-left" />
      </div>
    );
  }

  return (
    <div>
      <h2 className="mt-2 text-[28px] leading-tight font-bold tracking-tight">{greeting()}, {firstName}.</h2>
      <p className="mt-1.5 text-[15px] text-ink-soft">
        {plural(active, 'link')} saved{stats.todo > 0 ? `, ${stats.todo} to do` : ''}.
        {stats.doneThisWeek > 0 && <span className="text-ok"> {stats.doneThisWeek} finished this week.</span>}
      </p>

      <InstallApp className="mt-5" />

      {stats.broken > 0 && (
        <button
          type="button" onClick={() => onSelect({ view: 'broken', folderId: null, tag: null })}
          className="mt-4 flex w-full items-center gap-3 rounded-2xl bg-danger/10 px-4 py-3.5 text-left text-[14px]"
        >
          <TriangleAlert className="size-5 shrink-0 text-danger" />
          <span className="flex-1"><strong>{plural(stats.broken, 'link')}</strong> stopped loading</span>
          <span className="font-semibold text-danger">Review</span>
        </button>
      )}

      {/* Folders: swipe sideways */}
      <SectionTitle action="See all" onAction={() => onSelect({ view: 'folders', folderId: null, tag: null })}>Folders</SectionTitle>
      <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {folders.map((f) => (
          <button
            key={f.id} type="button" onClick={() => onOpenFolder(f.id)}
            className="relative w-[136px] shrink-0 snap-start overflow-hidden rounded-2xl border border-line bg-surface p-3.5 text-left active:scale-[0.98]"
          >
            <span className="absolute inset-x-0 top-0 h-1.5" style={{ background: folderColor(f.color) }} />
            <span className="mt-1 grid size-9 place-items-center rounded-xl" style={{ background: `color-mix(in srgb, ${folderColor(f.color)} 16%, transparent)` }}>
              <span className="size-3.5 rounded-[4px]" style={{ background: folderColor(f.color) }} />
            </span>
            <span className="mt-3 block truncate font-semibold">{f.name}</span>
            <span className="text-[13px] text-ink-faint">{plural(f.linkCount, 'link')}</span>
          </button>
        ))}
        <button
          type="button" onClick={onNewFolder}
          className="grid w-[136px] shrink-0 snap-start place-items-center rounded-2xl border border-dashed border-line-strong p-3.5 text-[14px] font-medium text-ink-soft active:bg-raised"
        >
          <span className="grid justify-items-center gap-2"><FolderPlus className="size-6" /> New folder</span>
        </button>
      </div>

      {inProgress.length > 0 && (
        <>
          <SectionTitle action="See all" onAction={() => onSelect({ view: 'all', folderId: null, tag: null, progress: 'doing' })}>Continue</SectionTitle>
          <ul className="-mx-4 divide-y divide-line border-y border-line bg-surface">
            {inProgress.map((l) => <MobileLinkRow key={l.id} link={l} onAction={onAction} onMore={onMore} />)}
          </ul>
        </>
      )}

      {recent.length > 0 && (
        <>
          <SectionTitle action="See all" onAction={onSeeAll}>Recently saved</SectionTitle>
          <ul className="-mx-4 divide-y divide-line border-y border-line bg-surface">
            {recent.map((l) => <MobileLinkRow key={l.id} link={l} onAction={onAction} onMore={onMore} />)}
          </ul>
        </>
      )}

      {stats.mostOpened?.length > 0 && (
        <>
          <SectionTitle>Opened most</SectionTitle>
          <ol className="overflow-hidden rounded-2xl border border-line bg-surface">
            {stats.mostOpened.map((l, i) => (
              <li key={l.id} className="border-b border-line last:border-b-0">
                <a
                  href={safeUrl(l.url)} target="_blank" rel="noopener noreferrer" onClick={() => onAction('open', l)}
                  className="flex items-center gap-3 px-4 py-3 active:bg-raised"
                >
                  <span className="w-4 font-display text-[17px] font-bold text-ink-faint tabular-nums">{i + 1}</span>
                  <SiteIcon url={l.url} src={l.favicon} className="size-5" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">{l.title || l.url}</span>
                    <span className="block truncate text-[12px] text-ink-faint">{hostname(l.url)}</span>
                  </span>
                  <span className="shrink-0 text-[13px] text-ink-faint tabular-nums">{l.clickCount}×</span>
                </a>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
