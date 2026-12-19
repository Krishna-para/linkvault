import { FolderPlus, Plus, TriangleAlert } from 'lucide-react';
import LinkCard, { Favicon } from './LinkCard';
import InstallApp from '../ui/InstallApp';
import { folderColor, hostname, plural, safeUrl } from '../../lib/utils';

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Working late';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function Section({ title, action, children }) {
  return (
    <section className="mt-10">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="text-[22px] font-semibold tracking-tight">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Dashboard home: what you saved lately, what you open most, and your folders. */
export default function HomeView({ user, stats, recent, inProgress = [], folders, onSelect, onAdd, onNewFolder, onAction, onTagClick }) {
  const firstName = (user?.name || '').split(' ')[0];
  const active = stats.total - stats.archived;

  if (active === 0 && stats.archived === 0) {
    return (
      <div className="mx-auto mt-16 max-w-md text-center">
        <h1 className="text-[34px] leading-tight font-bold tracking-tight">{greeting()}, {firstName}.</h1>
        <p className="mt-3 text-lg text-ink-soft">Your catalog is empty. Paste the first link you want to keep and LinkVault will fill in the card for you.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button type="button" className="btn btn-primary px-5 py-3" onClick={onAdd}><Plus className="size-[18px]" /> Add your first link</button>
          <button type="button" className="btn btn-quiet px-5 py-3" onClick={onNewFolder}><FolderPlus className="size-[18px]" /> Create a folder</button>
        </div>
        <p className="mt-6 text-sm text-ink-faint">Have browser bookmarks already? Import them from the ⋯ menu at the top.</p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-[34px] leading-tight font-bold tracking-tight sm:text-[40px]">{greeting()}, {firstName}.</h1>
      <p className="mt-2 max-w-[60ch] text-lg text-ink-soft">
        You have {plural(active, 'link')} in your catalog
        {stats.todo > 0 ? `, ${stats.todo} still to do` : ''}
        {stats.doneThisWeek > 0 ? `, and you finished ${stats.doneThisWeek} this week` : ''}.
      </p>

      <InstallApp className="mt-6" />

      {stats.broken > 0 && (
        <button
          type="button" onClick={() => onSelect({ view: 'broken', folderId: null, tag: null })}
          className="mt-6 flex w-full items-center gap-3 rounded-xl border border-danger/30 bg-danger/8 px-4 py-3 text-left text-sm hover:bg-danger/12"
        >
          <TriangleAlert className="size-5 shrink-0 text-danger" />
          <span className="flex-1"><strong>{plural(stats.broken, 'link')}</strong> stopped loading. Review them before you need them.</span>
          <span className="font-semibold text-danger">Review</span>
        </button>
      )}

      {inProgress.length > 0 && (
        <Section
          title="Continue where you left off"
          action={<button type="button" className="text-sm font-semibold text-cobalt hover:underline" onClick={() => onSelect({ view: 'all', folderId: null, tag: null, progress: 'doing' })}>See all in progress</button>}
        >
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,290px),1fr))] gap-x-4 gap-y-5">
            {inProgress.map((l) => <LinkCard key={l.id} link={l} onAction={onAction} onTagClick={onTagClick} />)}
          </div>
        </Section>
      )}

      {recent.length > 0 && (
        <Section
          title="Recently saved"
          action={<button type="button" className="text-sm font-semibold text-cobalt hover:underline" onClick={() => onSelect({ view: 'all', folderId: null, tag: null })}>See all links</button>}
        >
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,290px),1fr))] gap-x-4 gap-y-5">
            {recent.map((l) => <LinkCard key={l.id} link={l} onAction={onAction} onTagClick={onTagClick} />)}
          </div>
        </Section>
      )}

      <div className="grid grid-cols-1 gap-x-10 lg:grid-cols-2">
        {stats.mostOpened?.length > 0 && (
          <Section title="Opened most">
            <ol className="overflow-hidden rounded-xl border border-line bg-surface">
              {stats.mostOpened.map((l, i) => (
                <li key={l.id} className="border-b border-line last:border-b-0">
                  <a
                    href={safeUrl(l.url)} target="_blank" rel="noopener noreferrer"
                    onClick={() => onAction('open', l)}
                    className="flex items-center gap-3.5 px-4 py-3 hover:bg-raised/60"
                  >
                    <span className="w-4 font-display text-lg font-bold text-ink-faint tabular-nums">{i + 1}</span>
                    <Favicon url={l.url} src={l.favicon} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{l.title || l.url}</span>
                      <span className="block truncate text-[12px] text-ink-faint">{hostname(l.url)}</span>
                    </span>
                    <span className="text-[13px] text-ink-faint tabular-nums">{l.clickCount}×</span>
                  </a>
                </li>
              ))}
            </ol>
          </Section>
        )}

        <Section
          title="Folders"
          action={<button type="button" className="text-sm font-semibold text-cobalt hover:underline" onClick={onNewFolder}>New folder</button>}
        >
          {folders.length ? (
            <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
              {folders.map((f) => (
                <button
                  key={f.id} type="button" onClick={() => onSelect({ view: 'folder', folderId: f.id, tag: null })}
                  className="group relative pt-[18px] text-left"
                >
                  <span className="absolute top-0 left-3 flex h-[19px] w-14 items-center rounded-t-md border border-b-0 border-line bg-surface px-2"><span className="size-2 rounded-full" style={{ background: folderColor(f.color) }} /></span>
                  <span
                    className="relative block rounded-lg border border-line bg-surface px-3.5 py-3 shadow-card transition-shadow group-hover:shadow-lift"
                    style={{ boxShadow: `inset 0 3px 0 ${folderColor(f.color)}` }}
                  >
                    <span className="block truncate font-semibold">{f.name}</span>
                    <span className="text-[13px] text-ink-faint">{plural(f.linkCount, 'link')}</span>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <button type="button" onClick={onNewFolder} className="w-full rounded-xl border border-dashed border-line-strong px-4 py-6 text-sm text-ink-faint hover:border-cobalt hover:text-cobalt">
              Folders keep related links together, like Job prep or Read later. Create your first one.
            </button>
          )}
        </Section>
      </div>
    </div>
  );
}
