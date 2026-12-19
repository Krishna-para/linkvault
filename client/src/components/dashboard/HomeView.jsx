import { CheckCircle2, CircleDashed, FolderPlus, ListTodo, Plus, TriangleAlert } from 'lucide-react';
import LinkCard, { Favicon } from './LinkCard';
import InstallApp from '../ui/InstallApp';
import { folderColor, hostname, plural, safeUrl } from '../../lib/utils';

export function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Up late';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function Section({ title, action, children }) {
  return (
    <section className="mt-10">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="text-[22px] font-bold tracking-tight">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** One number in the hero: frosted glass tile. */
function StatTile({ icon: Icon, value, label, onClick }) {
  return (
    <button
      type="button" onClick={onClick}
      className="flex min-w-[150px] flex-1 items-center gap-3 rounded-2xl bg-white/14 px-4 py-3.5 text-left ring-1 ring-white/20 backdrop-blur-md transition-colors hover:bg-white/22"
    >
      <span className="grid size-10 place-items-center rounded-xl bg-white/20"><Icon className="size-5" /></span>
      <span>
        <span className="block font-display text-[26px] leading-none font-bold tabular-nums">{value}</span>
        <span className="text-[13px] text-white/80">{label}</span>
      </span>
    </button>
  );
}

/** A folder as a filled colour tile with its emoji. */
export function FolderTile({ folder, onClick, className }) {
  const c = folderColor(folder.color);
  return (
    <button
      type="button" onClick={onClick}
      className={`relative isolate overflow-hidden rounded-[22px] p-4 text-left text-white shadow-card transition-transform hover:-translate-y-0.5 active:scale-[0.98] ${className || ''}`}
      style={{ background: `linear-gradient(145deg, ${c}, color-mix(in srgb, ${c} 70%, #3b0764))` }}
    >
      <span aria-hidden="true" className="absolute -top-6 -right-6 -z-10 size-20 rounded-full bg-white/15" />
      <span className="text-[26px] leading-none">{folder.emoji || '📁'}</span>
      <span className="mt-3 block truncate text-[15px] font-bold">{folder.name}</span>
      <span className="text-[13px] text-white/80">{plural(folder.linkCount, 'link')}</span>
    </button>
  );
}

/** Desktop home: gradient hero with your numbers, then what you're doing, folders and recent links. */
export default function HomeView({ user, stats, recent, inProgress = [], folders, onSelect, onAdd, onNewFolder, onAction, onTagClick }) {
  const firstName = (user?.name || '').split(' ')[0];
  const active = stats.total - stats.archived;
  const go = (extra) => onSelect({ view: 'all', folderId: null, tag: null, ...extra });

  if (active === 0 && stats.archived === 0) {
    return (
      <div className="hero mx-auto mt-6 max-w-3xl rounded-[32px] px-10 py-14 text-center">
        <h1 className="text-[40px] leading-tight font-bold tracking-tight">{greeting()}, {firstName} 👋</h1>
        <p className="mx-auto mt-3 max-w-md text-lg text-white/85">Your vault is empty. Save the first link you want to come back to, like a lecture, a problem or an article.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button type="button" className="btn btn-warm px-6 py-3 text-[15px]" onClick={onAdd}><Plus className="size-5" /> Add your first link</button>
          <button type="button" className="btn bg-white/15 px-6 py-3 text-[15px] text-white ring-1 ring-white/25 hover:bg-white/25" onClick={onNewFolder}><FolderPlus className="size-5" /> Create a folder</button>
        </div>
        <p className="mt-6 text-sm text-white/70">Have browser bookmarks? Import them from the ⋯ menu at the top.</p>
      </div>
    );
  }

  return (
    <div>
      <section className="hero rounded-[32px] px-8 pt-8 pb-7">
        <h1 className="text-[38px] leading-tight font-bold tracking-tight">{greeting()}, {firstName} 👋</h1>
        <p className="mt-1.5 text-[16px] text-white/85">
          {plural(active, 'link')} in your vault{stats.addedThisWeek > 0 ? `, ${stats.addedThisWeek} saved this week` : ''}.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <StatTile icon={ListTodo} value={stats.todo} label="To do" onClick={() => go({ progress: 'todo' })} />
          <StatTile icon={CircleDashed} value={stats.doing} label="In progress" onClick={() => go({ progress: 'doing' })} />
          <StatTile icon={CheckCircle2} value={stats.doneThisWeek} label="Done this week" onClick={() => go({ progress: 'done' })} />
        </div>
      </section>

      <InstallApp className="mt-6" />

      {stats.broken > 0 && (
        <button
          type="button" onClick={() => onSelect({ view: 'broken', folderId: null, tag: null })}
          className="mt-6 flex w-full items-center gap-3 rounded-2xl bg-danger/10 px-4 py-3 text-left text-sm ring-1 ring-danger/20 hover:bg-danger/15"
        >
          <TriangleAlert className="size-5 shrink-0 text-danger" />
          <span className="flex-1"><strong>{plural(stats.broken, 'link')}</strong> stopped loading. Review before you need them.</span>
          <span className="font-semibold text-danger">Review</span>
        </button>
      )}

      {inProgress.length > 0 && (
        <Section
          title="Continue where you left off"
          action={<button type="button" className="text-sm font-semibold text-cobalt hover:underline" onClick={() => go({ progress: 'doing' })}>See all in progress</button>}
        >
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] gap-5">
            {inProgress.map((l) => <LinkCard key={l.id} link={l} onAction={onAction} onTagClick={onTagClick} />)}
          </div>
        </Section>
      )}

      <Section
        title="Folders"
        action={<button type="button" className="text-sm font-semibold text-cobalt hover:underline" onClick={onNewFolder}>New folder</button>}
      >
        <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-4">
          {folders.map((f) => <FolderTile key={f.id} folder={f} onClick={() => onSelect({ view: 'folder', folderId: f.id, tag: null })} />)}
          <button
            type="button" onClick={onNewFolder}
            className="grid min-h-[118px] place-items-center rounded-[22px] border-2 border-dashed border-line-strong text-[14px] font-semibold text-ink-soft hover:border-cobalt hover:text-cobalt"
          >
            <span className="grid justify-items-center gap-1.5"><FolderPlus className="size-6" /> New folder</span>
          </button>
        </div>
      </Section>

      {recent.length > 0 && (
        <Section
          title="Recently saved"
          action={<button type="button" className="text-sm font-semibold text-cobalt hover:underline" onClick={() => go({})}>See all links</button>}
        >
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] gap-5">
            {recent.map((l) => <LinkCard key={l.id} link={l} onAction={onAction} onTagClick={onTagClick} />)}
          </div>
        </Section>
      )}

      {stats.mostOpened?.length > 0 && (
        <Section title="Opened most">
          <ol className="grid gap-2 sm:grid-cols-2">
            {stats.mostOpened.map((l, i) => (
              <li key={l.id}>
                <a
                  href={safeUrl(l.url)} target="_blank" rel="noopener noreferrer" onClick={() => onAction('open', l)}
                  className="flex items-center gap-3.5 rounded-2xl bg-surface px-4 py-3 shadow-card ring-1 ring-line/70 hover:ring-line-strong"
                >
                  <span className="grid size-8 place-items-center rounded-xl bg-cobalt-soft font-display font-bold text-cobalt tabular-nums">{i + 1}</span>
                  <Favicon url={l.url} src={l.favicon} className="size-5" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{l.title || l.url}</span>
                    <span className="block truncate text-[12px] text-ink-faint">{hostname(l.url)}</span>
                  </span>
                  <span className="text-[13px] text-ink-faint tabular-nums">{l.clickCount}×</span>
                </a>
              </li>
            ))}
          </ol>
        </Section>
      )}
    </div>
  );
}
