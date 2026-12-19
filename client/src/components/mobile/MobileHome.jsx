import { FolderPlus, Plus, TriangleAlert } from 'lucide-react';
import MobileLinkRow from './MobileLinkRow';
import SiteIcon from '../ui/SiteIcon';
import InstallApp from '../ui/InstallApp';
import LinkCover, { CoverChip } from '../ui/LinkCover';
import LinkFacts from '../ui/LinkFacts';
import ProgressToggle from '../ui/ProgressToggle';
import { LogoMark } from '../ui/Logo';
import { ToolsMenu } from '../dashboard/Topbar';
import { FolderTile, greeting } from '../dashboard/HomeView';
import { hostname, plural, safeUrl } from '../../lib/utils';

function SectionTitle({ children, action, onAction }) {
  return (
    <div className="mt-8 mb-3 flex items-baseline justify-between">
      <h2 className="text-[20px] font-bold tracking-tight">{children}</h2>
      {action && <button type="button" onClick={onAction} className="text-[14px] font-semibold text-cobalt">{action}</button>}
    </div>
  );
}

/** Big swipeable card for things you're in the middle of: thumbnail first. */
function MediaCard({ link, onAction, onMore }) {
  return (
    <article className="relative w-[268px] shrink-0 snap-start overflow-hidden rounded-[22px] bg-surface shadow-card ring-1 ring-line/70">
      <LinkCover link={link} className="aspect-[16/9] w-full">
        <CoverChip kind={link.kind} />
        <span className="absolute top-2 right-2 z-10 grid place-items-center rounded-full bg-white/95 p-1.5 shadow-md dark:bg-[#15151f]/90">
          <ProgressToggle progress={link.progress} onChange={(p) => onAction('progress', link, p)} />
        </span>
      </LinkCover>
      <div className="p-3.5">
        <a
          href={safeUrl(link.url)} target="_blank" rel="noopener noreferrer" onClick={() => onAction('open', link)}
          className="line-clamp-2 text-[15px] leading-snug font-semibold after:absolute after:inset-0 after:top-auto after:h-[60%] after:content-['']"
        >
          {link.title || link.url}
        </a>
        <LinkFacts link={link} compact showDuration={false} className="mt-1.5" />
      </div>
      <button type="button" onClick={() => onMore(link)} className="sr-only">More actions for {link.title}</button>
    </article>
  );
}

const row = '-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';

/** Phone home: gradient header with your numbers, swipeable folders, what you're doing, recent links. */
export default function MobileHome({
  user, stats, recent, inProgress = [], folders, onSelect, onOpenFolder, onAdd, onNewFolder, onAction, onMore, onSeeAll, onAccount, tools,
}) {
  const firstName = (user?.name || '').split(' ')[0];
  const active = stats.total - stats.archived;
  const go = (extra) => onSelect({ view: 'all', folderId: null, tag: null, ...extra });
  const empty = active === 0 && stats.archived === 0;

  return (
    <div>
      {/* gradient header (from option A) */}
      <section className="hero -mx-4 rounded-b-[32px] px-5 pt-[max(env(safe-area-inset-top),12px)] pb-16">
        <div className="flex h-12 items-center gap-2">
          <LogoMark className="size-8 [&_rect]:fill-white/20" />
          <span className="flex-1 font-display text-[18px] font-bold">LinkVault</span>
          <ToolsMenu {...tools} buttonClassName="grid size-10 place-items-center rounded-full text-white/90 active:bg-white/15" />
          <button
            type="button" onClick={onAccount} aria-label="Account and settings"
            className="ml-1 grid size-9 place-items-center rounded-full bg-amber-300 font-display text-[15px] font-bold text-[#4a2a00]"
          >
            {(user?.name || '?').slice(0, 1).toUpperCase()}
          </button>
        </div>
        <h2 className="mt-5 text-[30px] leading-[1.08] font-bold tracking-tight">{greeting()},<br />{firstName} 👋</h2>
        <p className="mt-2 text-[15px] text-white/85">
          {empty ? 'Your vault is ready for its first link.' : `${plural(active, 'link')} saved${stats.addedThisWeek > 0 ? `, ${stats.addedThisWeek} this week` : ''}.`}
        </p>
      </section>

      {/* numbers float over the header edge */}
      <div className="relative z-10 -mt-10 grid grid-cols-3 gap-2.5">
        {[
          ['To do', stats.todo, 'text-cobalt', { progress: 'todo' }],
          ['In progress', stats.doing, 'text-[#d946ef]', { progress: 'doing' }],
          ['Done this week', stats.doneThisWeek, 'text-ok', { progress: 'done' }],
        ].map(([label, value, color, filter]) => (
          <button
            key={label} type="button" onClick={() => go(filter)}
            className="rounded-[20px] bg-surface px-3 py-3 text-left shadow-lift ring-1 ring-line/60 active:scale-[0.98]"
          >
            <span className={`block font-display text-[26px] leading-none font-bold tabular-nums ${color}`}>{value}</span>
            <span className="mt-1 block text-[12px] leading-tight text-ink-faint">{label}</span>
          </button>
        ))}
      </div>

      {empty ? (
        <div className="mt-8 grid gap-2.5">
          <button type="button" className="btn btn-warm py-3.5 text-base" onClick={onAdd}><Plus className="size-5" /> Add your first link</button>
          <button type="button" className="btn btn-quiet py-3.5 text-base" onClick={onNewFolder}><FolderPlus className="size-5" /> Create a folder</button>
          <p className="mt-2 text-center text-[14px] text-ink-faint">Tip: in YouTube or Chrome, tap Share, then LinkVault.</p>
          <InstallApp className="mt-6" />
        </div>
      ) : (
        <>
          <InstallApp className="mt-6" />

          {stats.broken > 0 && (
            <button
              type="button" onClick={() => onSelect({ view: 'broken', folderId: null, tag: null })}
              className="mt-5 flex w-full items-center gap-3 rounded-2xl bg-danger/10 px-4 py-3.5 text-left text-[14px] ring-1 ring-danger/20"
            >
              <TriangleAlert className="size-5 shrink-0 text-danger" />
              <span className="flex-1"><strong>{plural(stats.broken, 'link')}</strong> stopped loading</span>
              <span className="font-semibold text-danger">Review</span>
            </button>
          )}

          {inProgress.length > 0 && (
            <>
              <SectionTitle action="See all" onAction={() => go({ progress: 'doing' })}>Continue</SectionTitle>
              <div className={row}>
                {inProgress.map((l) => <MediaCard key={l.id} link={l} onAction={onAction} onMore={onMore} />)}
              </div>
            </>
          )}

          <SectionTitle action="See all" onAction={() => onSelect({ view: 'folders', folderId: null, tag: null })}>Folders</SectionTitle>
          <div className={row}>
            {folders.map((f) => <FolderTile key={f.id} folder={f} onClick={() => onOpenFolder(f.id)} className="w-[132px] shrink-0 snap-start" />)}
            <button
              type="button" onClick={onNewFolder}
              className="grid w-[132px] shrink-0 snap-start place-items-center rounded-[22px] border-2 border-dashed border-line-strong text-[14px] font-semibold text-ink-soft active:bg-raised"
            >
              <span className="grid justify-items-center gap-2"><FolderPlus className="size-6" /> New folder</span>
            </button>
          </div>

          {recent.length > 0 && (
            <>
              <SectionTitle action="See all" onAction={onSeeAll}>Recently saved</SectionTitle>
              <ul className="overflow-hidden rounded-[22px] bg-surface shadow-card ring-1 ring-line/70 [&>li+li]:border-t [&>li+li]:border-line">
                {recent.map((l) => <MobileLinkRow key={l.id} link={l} onAction={onAction} onMore={onMore} />)}
              </ul>
            </>
          )}

          {stats.mostOpened?.length > 0 && (
            <>
              <SectionTitle>Opened most</SectionTitle>
              <ol className="overflow-hidden rounded-[22px] bg-surface shadow-card ring-1 ring-line/70">
                {stats.mostOpened.map((l, i) => (
                  <li key={l.id} className="border-b border-line last:border-b-0">
                    <a
                      href={safeUrl(l.url)} target="_blank" rel="noopener noreferrer" onClick={() => onAction('open', l)}
                      className="flex items-center gap-3 px-4 py-3 active:bg-raised"
                    >
                      <span className="grid size-7 place-items-center rounded-lg bg-cobalt-soft font-display text-[14px] font-bold text-cobalt tabular-nums">{i + 1}</span>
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
        </>
      )}
    </div>
  );
}
