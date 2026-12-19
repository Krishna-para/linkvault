import { motion } from 'motion/react';
import {
  AlarmClock, ArrowRight, Check, ChevronRight, Inbox, MoreVertical, Play, Plus, Sparkles,
} from 'lucide-react';
import LinkCover, { CoverChip } from '../ui/LinkCover';
import LinkFacts from '../ui/LinkFacts';
import ProgressToggle from '../ui/ProgressToggle';
import GoalRing from '../ui/GoalRing';
import InstallApp from '../ui/InstallApp';
import { greeting } from '../../lib/utils';
import { deadlineInfo } from '../../lib/kinds';
import { formatRemind } from '../../lib/remind';
import { cn, hostname, plural, safeUrl, timeAgo } from '../../lib/utils';

/** Why this link is up next, in a few friendly words. */
function reasonText(link) {
  switch (link.reason) {
    case 'reminder': return { icon: '⏰', text: `Reminder for ${formatRemind(link.remindAt).replace(/^Today, /, 'today, ')}` };
    case 'doing': return { icon: '▶️', text: "You started this. Pick up where you left off" };
    case 'deadline': return { icon: '💼', text: deadlineInfo(link.meta?.deadline)?.text || 'Closing soon' };
    case 'new': return { icon: '📥', text: `Shared ${timeAgo(link.createdAt)}` };
    default: return { icon: '🕑', text: `Saved ${timeAgo(link.createdAt)}` };
  }
}

function openLabel(link) {
  if (link.progress === 'doing') return 'Continue';
  if (link.kind === 'youtube') return 'Watch';
  if (link.kind === 'problem') return 'Solve';
  if (link.kind === 'job') return 'Apply';
  if (link.kind === 'article' || link.kind === 'pdf') return 'Read';
  return 'Open';
}

/** The one big card: the single thing to do now. */
function UpNextCard({ link, onAction, onRemind, wide }) {
  const reason = reasonText(link);
  const start = () => {
    onAction('open', link);
    if (link.progress === 'todo') onAction('progress', link, 'doing', { quiet: true });
  };
  return (
    <motion.article
      key={link.id}
      initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}
      className={cn(
        'overflow-hidden rounded-[28px] bg-surface shadow-lift ring-1 ring-line/70',
        wide && 'grid grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]',
      )}
    >
      <a href={safeUrl(link.url)} target="_blank" rel="noopener noreferrer" onClick={start} className="block" tabIndex={-1} aria-hidden="true">
        <LinkCover link={link} className={cn('w-full', wide ? 'h-full min-h-[240px]' : 'aspect-[16/9]')}>
          <CoverChip kind={link.kind} />
        </LinkCover>
      </a>
      <div className={cn('flex flex-col', wide ? 'p-6' : 'p-4 pt-3.5')}>
        <p className="flex items-center gap-1.5 text-[13px] font-medium text-ink-soft">
          <span aria-hidden="true">{reason.icon}</span>{reason.text}
        </p>
        <h3 className={cn('mt-1.5 line-clamp-2 leading-snug font-bold tracking-tight', wide ? 'text-[22px]' : 'text-[18px]')}>
          {link.title || hostname(link.url)}
        </h3>
        <LinkFacts link={link} className="mt-2" />
        {link.summary && (
          <p className={cn('mt-2.5 text-[14px] leading-snug text-ink-soft', wide ? 'line-clamp-3' : 'line-clamp-2')}>
            <Sparkles className="mr-1 inline size-3.5 -translate-y-px text-cobalt" aria-label="AI summary" />{link.summary}
          </p>
        )}
        <div className={cn('flex items-center gap-2', wide ? 'mt-auto pt-6' : 'mt-4')}>
          <a
            href={safeUrl(link.url)} target="_blank" rel="noopener noreferrer" onClick={start}
            className="btn btn-primary flex-1 py-3 text-[15px]"
          >
            <Play className="size-4 fill-current" /> {openLabel(link)}
          </a>
          <button type="button" onClick={() => onAction('progress', link, 'done')} className="btn btn-quiet py-3 text-[15px]">
            <Check className="size-[18px] text-ok" strokeWidth={3} /> Done
          </button>
          <button type="button" onClick={() => onRemind(link)} className="btn btn-quiet px-3 py-3" aria-label="Remind me later" title="Remind me later">
            <AlarmClock className="size-[18px]" />
          </button>
        </div>
      </div>
    </motion.article>
  );
}

/** A quiet task row: thumbnail, title, one line of context, tick. */
function TaskRow({ link, onAction, onRemind, onMore }) {
  const reason = link.reason === 'todo' ? null : reasonText(link);
  return (
    <motion.li
      layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, x: -24 }}
      className="group relative flex items-center gap-3 px-3 py-2.5 hover:bg-raised/60 active:bg-raised/70"
    >
      <LinkCover link={link} size="thumb" className="h-12 w-[72px] shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <a
          href={safeUrl(link.url)} target="_blank" rel="noopener noreferrer" onClick={() => onAction('open', link)}
          className="line-clamp-1 text-[15px] font-semibold after:absolute after:inset-0 after:content-['']"
        >
          {link.title || hostname(link.url)}
        </a>
        <div className="mt-0.5 flex min-w-0 text-[12.5px] text-ink-faint">
          {reason ? (
            <span className="truncate"><span aria-hidden="true">{reason.icon} </span>{reason.text}</span>
          ) : link.kind && link.kind !== 'website' ? (
            <LinkFacts link={link} compact />
          ) : (
            <span className="truncate">{hostname(link.url)}</span>
          )}
        </div>
      </div>
      <button
        type="button" onClick={() => onRemind(link)} aria-label="Remind me later" title="Remind me later"
        className="relative z-10 hidden size-9 place-items-center rounded-full text-ink-faint hover:bg-surface hover:text-ink sm:grid sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
      >
        <AlarmClock className="size-[18px]" />
      </button>
      {onMore && (
        <button
          type="button" onClick={() => onMore(link)} aria-label={`More actions for ${link.title || 'link'}`}
          className="relative z-10 grid size-9 place-items-center rounded-full text-ink-faint active:bg-raised sm:hidden"
        >
          <MoreVertical className="size-5" />
        </button>
      )}
      <ProgressToggle progress={link.progress} onChange={(p) => onAction('progress', link, p)} className="mr-1" />
    </motion.li>
  );
}

/**
 * Home, kept calm on purpose: a greeting, the one thing to do next, and a short list after it.
 * Numbers live on the Progress page; folders and tools on their own tabs.
 */
export default function TodayHome({
  user, today, isMobile, emptyVault, onAction, onRemind, onMore, onAdd, onProgress, onAccount, onSeeAll, onInbox, alertDot,
}) {
  const firstName = (user?.name || '').split(' ')[0];
  const date = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const { upNext, next = [], openCount = 0, inboxCount = 0, doneThisWeek = 0, weeklyGoal = 5, streak = 0, doneToday = 0 } = today || {};
  const left = Math.max(0, weeklyGoal - doneThisWeek);

  return (
    <div className={cn('mx-auto', !isMobile && 'max-w-[880px]')}>
      {/* greeting */}
      <header className={cn('flex items-center gap-3', isMobile ? 'pt-[max(env(safe-area-inset-top),14px)] pb-1' : 'pt-2')}>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-ink-faint">{date}</p>
          <h1 className={cn('leading-[1.1] font-bold tracking-tight', isMobile ? 'text-[25px]' : 'text-[34px]')}>
            {greeting()},{isMobile ? <br /> : ' '}{firstName}
          </h1>
        </div>
        <button
          type="button" onClick={onProgress}
          className="flex shrink-0 items-center gap-2.5 rounded-full bg-surface py-1.5 pr-3.5 pl-1.5 shadow-card ring-1 ring-line/70 transition-transform active:scale-95"
          aria-label={`Weekly goal: ${doneThisWeek} of ${weeklyGoal} done. Streak: ${streak} days. Open your progress`}
        >
          <GoalRing value={doneThisWeek} goal={weeklyGoal} size={36} stroke={4}>
            <span className="font-display text-[12px] font-bold tabular-nums">{doneThisWeek}</span>
          </GoalRing>
          <span className="text-left leading-tight">
            <span className="block text-[13px] font-bold">{streak > 0 ? `🔥 ${streak}` : `${doneThisWeek}/${weeklyGoal}`}</span>
            <span className="block text-[11px] text-ink-faint">{streak > 0 ? (streak === 1 ? 'day' : 'days') : 'this week'}</span>
          </span>
        </button>
        {isMobile && (
          <button
            type="button" onClick={onAccount} aria-label="Settings and tools"
            className="relative grid size-10 shrink-0 place-items-center rounded-full p-[2px]" style={{ background: 'var(--grad-brand)' }}
          >
            <span className="grid size-full place-items-center rounded-full bg-surface font-display text-[15px] font-bold text-cobalt">
              {(user?.name || '?').slice(0, 1).toUpperCase()}
            </span>
            {alertDot && <span className="absolute -top-0.5 -right-0.5 size-3 rounded-full bg-danger ring-2 ring-canvas" aria-label="Something needs a look" />}
          </button>
        )}
      </header>

      {emptyVault ? (
        <section className="mt-8 rounded-[28px] bg-surface p-6 text-center shadow-card ring-1 ring-line/70">
          <span className="text-[44px]" aria-hidden="true">🔖</span>
          <h2 className="mt-2 text-[22px] font-bold tracking-tight">Save your first link</h2>
          <p className="mx-auto mt-2 max-w-sm text-[15px] text-ink-soft">
            A lecture, a LeetCode problem, a job post. It shows up here as your next task.
          </p>
          <button type="button" className="btn btn-warm mt-5 px-6 py-3 text-[15px]" onClick={onAdd}><Plus className="size-5" /> Add a link</button>
          <p className="mt-4 text-[13px] text-ink-faint">On your phone, tap Share in YouTube or Chrome, then LinkVault.</p>
          <InstallApp className="mt-5 text-left" />
        </section>
      ) : (
        <>
          {inboxCount > 0 && (
            <button
              type="button" onClick={onInbox}
              className="mt-5 flex w-full items-center gap-3 rounded-2xl bg-cobalt-soft px-4 py-3 text-left text-[14px] transition-colors hover:bg-cobalt-soft/70"
            >
              <Inbox className="size-[18px] shrink-0 text-cobalt" />
              <span className="flex-1"><strong>{plural(inboxCount, 'new link')}</strong> to sort into folders</span>
              <ChevronRight className="size-5 text-cobalt" />
            </button>
          )}

          {upNext ? (
            <section className="mt-6">
              <h2 className="mb-3 text-[13px] font-semibold text-ink-faint">Up next</h2>
              <UpNextCard link={upNext} onAction={onAction} onRemind={onRemind} wide={!isMobile} />
            </section>
          ) : (
            <section className="mt-8 rounded-[28px] bg-surface p-7 text-center shadow-card ring-1 ring-line/70">
              <Sparkles className="mx-auto size-9 text-cobalt" />
              <h2 className="mt-3 text-[21px] font-bold tracking-tight">You're all caught up</h2>
              <p className="mt-1.5 text-[15px] text-ink-soft">
                {doneToday > 0 ? `${plural(doneToday, 'thing')} done today. ` : ''}Nothing waiting right now.
              </p>
              <button type="button" className="btn btn-quiet mt-5" onClick={onAdd}><Plus className="size-4" /> Save something new</button>
            </section>
          )}

          {next.length > 0 && (
            <section className="mt-8">
              <div className="mb-2 flex items-baseline justify-between">
                <h2 className="text-[13px] font-semibold text-ink-faint">After that</h2>
                {openCount > next.length + 1 && (
                  <button type="button" onClick={onSeeAll} className="inline-flex items-center gap-1 text-[14px] font-semibold text-cobalt">
                    All {openCount} <ArrowRight className="size-4" />
                  </button>
                )}
              </div>
              <ul className="overflow-hidden rounded-[22px] bg-surface py-1 shadow-card ring-1 ring-line/70 [&>li+li]:border-t [&>li+li]:border-line">
                {next.map((l) => <TaskRow key={l.id} link={l} onAction={onAction} onRemind={onRemind} onMore={onMore} />)}
              </ul>
            </section>
          )}

          {upNext && (
            <p className="mt-8 text-center text-[13px] text-ink-faint">
              {left > 0 ? `${plural(left, 'more link')} to finish to hit this week's goal` : "Weekly goal reached. Nice work 🎉"}
            </p>
          )}
        </>
      )}
    </div>
  );
}
