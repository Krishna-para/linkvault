import { useMemo } from 'react';
import { motion } from 'motion/react';
import { Minus, Plus } from 'lucide-react';
import GoalRing from '../ui/GoalRing';
import SiteIcon from '../ui/SiteIcon';
import { KINDS } from '../../lib/kinds';
import { cn, folderColor, hostname, plural, safeUrl } from '../../lib/utils';

const card = 'rounded-[24px] bg-surface p-5 shadow-card ring-1 ring-line/70';
const H = ({ children, aside }) => (
  <div className="mb-3 flex items-baseline justify-between gap-3">
    <h2 className="text-[17px] font-bold tracking-tight">{children}</h2>
    {aside && <span className="text-[13px] text-ink-faint">{aside}</span>}
  </div>
);

function Bar({ done, total, color }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="h-2 flex-1 overflow-hidden rounded-full bg-raised">
      <motion.div
        className="h-full rounded-full" style={{ background: color || 'var(--grad-brand)' }}
        initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.7, ease: 'easeOut' }}
      />
    </div>
  );
}

/** 12 weeks × 7 days of finished links, like a GitHub contribution graph. */
function ActivityGrid({ activity, today }) {
  const weeks = useMemo(() => {
    const end = new Date(`${today}T00:00:00Z`);
    const lastSunday = new Date(end);
    lastSunday.setUTCDate(end.getUTCDate() + (6 - ((end.getUTCDay() + 6) % 7))); // end of this week (Sun)
    const cols = [];
    for (let w = 11; w >= 0; w--) {
      const col = [];
      for (let d = 6; d >= 0; d--) {
        const day = new Date(lastSunday);
        day.setUTCDate(lastSunday.getUTCDate() - w * 7 - d);
        const key = day.toISOString().slice(0, 10);
        col.push({ key, count: activity[key] || 0, future: day > end });
      }
      cols.push(col);
    }
    return cols;
  }, [activity, today]);

  const level = (n) => (n === 0 ? 'bg-raised' : n === 1 ? 'bg-cobalt/30' : n <= 3 ? 'bg-cobalt/60' : 'bg-cobalt');
  return (
    <div>
      <div className="grid grid-flow-col grid-rows-7 gap-[5px]" style={{ gridTemplateColumns: 'repeat(12, minmax(0, 1fr))' }}>
        {weeks.flat().map((c) => (
          <span
            key={c.key} title={c.future ? '' : `${c.key}: ${plural(c.count, 'link')} done`}
            className={cn('aspect-square rounded-[5px]', c.future ? 'bg-transparent' : level(c.count), c.key === today && 'ring-2 ring-cobalt/50')}
          />
        ))}
      </div>
      <div className="mt-3 flex items-center justify-end gap-1.5 text-[12px] text-ink-faint">
        Less {['bg-raised', 'bg-cobalt/30', 'bg-cobalt/60', 'bg-cobalt'].map((c) => <span key={c} className={cn('size-3 rounded-[3px]', c)} />)} More
      </div>
    </div>
  );
}

/** Everything about how you're doing, moved off Home so Home stays calm. */
export default function ProgressView({ data, onGoal, onFilter, onAction, isMobile }) {
  if (!data) {
    return <div className="grid gap-4">{[220, 120, 200].map((h) => <div key={h} className="animate-pulse rounded-[24px] bg-surface" style={{ height: h }} />)}</div>;
  }
  const {
    weeklyGoal, doneThisWeek, streak, bestStreak, doneToday, activity, today, kinds, folders, mostOpened, todo, doing, done, savedThisWeek,
  } = data;
  const left = Math.max(0, weeklyGoal - doneThisWeek);
  const total = todo + doing + done;

  return (
    <div className={cn('grid gap-4', isMobile ? 'grid-cols-[minmax(0,1fr)]' : 'mx-auto max-w-[880px] grid-cols-[repeat(2,minmax(0,1fr))]')}>
      {/* weekly goal */}
      <section className={cn(card, 'flex items-center gap-5', !isMobile && 'col-span-2 p-7')}>
        <GoalRing value={doneThisWeek} goal={weeklyGoal} size={isMobile ? 112 : 136} stroke={isMobile ? 10 : 12}>
          <span className="text-center leading-none">
            <span className="block font-display text-[30px] font-bold tabular-nums">{doneThisWeek}</span>
            <span className="text-[12px] text-ink-faint">of {weeklyGoal}</span>
          </span>
        </GoalRing>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-ink-faint">This week</p>
          <p className="mt-0.5 text-[19px] leading-snug font-bold tracking-tight">
            {left > 0 ? `${plural(left, 'more link')} to reach your goal` : 'Goal reached 🎉'}
          </p>
          <p className="mt-1 text-[13px] text-ink-soft">{doneToday} done today · {savedThisWeek} saved this week</p>
          <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-raised p-1">
            <button type="button" className="grid size-8 place-items-center rounded-full hover:bg-surface disabled:opacity-40" onClick={() => onGoal(weeklyGoal - 1)} disabled={weeklyGoal <= 1} aria-label="Lower weekly goal"><Minus className="size-4" /></button>
            <span className="min-w-[88px] text-center text-[13px] font-semibold tabular-nums">Goal: {weeklyGoal}/week</span>
            <button type="button" className="grid size-8 place-items-center rounded-full hover:bg-surface disabled:opacity-40" onClick={() => onGoal(weeklyGoal + 1)} disabled={weeklyGoal >= 50} aria-label="Raise weekly goal"><Plus className="size-4" /></button>
          </div>
        </div>
      </section>

      {/* streak */}
      <section className={cn(card, 'grid grid-cols-2 gap-3 p-4')}>
        <div className="rounded-2xl bg-gradient-to-br from-orange-400 to-pink-500 p-4 text-white">
          <span className="text-[26px] leading-none" aria-hidden="true">🔥</span>
          <p className="mt-2 font-display text-[28px] leading-none font-bold tabular-nums">{streak}</p>
          <p className="mt-1 text-[13px] text-white/85">{streak === 1 ? 'day streak' : 'days streak'}</p>
        </div>
        <div className="rounded-2xl bg-raised p-4">
          <span className="text-[26px] leading-none" aria-hidden="true">🏆</span>
          <p className="mt-2 font-display text-[28px] leading-none font-bold tabular-nums">{bestStreak}</p>
          <p className="mt-1 text-[13px] text-ink-soft">best streak</p>
        </div>
        <p className="col-span-2 text-[12.5px] text-ink-faint">
          {streak > 0 ? (doneToday > 0 ? 'Kept alive today. See you tomorrow.' : 'Finish one link today to keep it going.') : 'Finish one link a day to start a streak.'}
        </p>
      </section>

      {/* totals */}
      <section className={card}>
        <H aside={total ? `${Math.round((done / total) * 100)}% done` : null}>All links</H>
        <div className="grid grid-cols-3 gap-2">
          {[['To do', todo, 'todo', 'text-cobalt'], ['In progress', doing, 'doing', 'text-[#d946ef]'], ['Done', done, 'done', 'text-ok']].map(([label, n, id, color]) => (
            <button key={id} type="button" onClick={() => onFilter({ progress: id })} className="rounded-2xl bg-raised px-3 py-3 text-left transition-transform hover:bg-raised/70 active:scale-95">
              <span className={cn('block font-display text-[24px] leading-none font-bold tabular-nums', color)}>{n}</span>
              <span className="mt-1 block text-[12px] text-ink-faint">{label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* activity */}
      <section className={cn(card, !isMobile && 'col-span-2')}>
        <H aside="last 12 weeks">Activity</H>
        <div className={cn(!isMobile && 'flex items-center gap-10')}>
          <div className={cn(!isMobile && 'w-[360px] shrink-0')}><ActivityGrid activity={activity} today={today} /></div>
          {!isMobile && (() => {
            const counts = Object.values(activity);
            const sum = counts.reduce((a, n) => a + n, 0);
            return (
              <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-5">
                {[[sum, 'links finished'], [counts.length, 'active days'], [Math.max(0, ...counts), 'most in one day'], [bestStreak, 'best streak (days)']].map(([n, label]) => (
                  <div key={label}><dt className="text-[13px] text-ink-faint">{label}</dt><dd className="font-display text-[26px] font-bold tabular-nums">{n}</dd></div>
                ))}
              </dl>
            );
          })()}
        </div>
      </section>

      {/* by type */}
      {kinds.length > 0 && (
        <section className={card}>
          <H>By type</H>
          <ul className="grid gap-3">
            {kinds.map((k) => {
              const info = KINDS[k.kind] || KINDS.website;
              return (
                <li key={k.kind}>
                  <button type="button" onClick={() => onFilter({ kind: k.kind })} className="flex w-full items-center gap-3 text-left">
                    <span className="grid size-8 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in srgb, ${info.color} 16%, transparent)`, color: info.color }}>
                      <info.icon className="size-4" />
                    </span>
                    <span className="w-20 shrink-0 text-[14px] font-medium">{info.plural}</span>
                    <Bar done={k.done} total={k.total} color={info.color} />
                    <span className="w-11 shrink-0 text-right text-[13px] text-ink-faint tabular-nums">{k.done}/{k.total}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* folders */}
      {folders.length > 0 && (
        <section className={card}>
          <H>Folders</H>
          <ul className="grid gap-3">
            {folders.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => onFilter({ view: 'folder', folderId: f.id })} className="flex w-full items-center gap-3 text-left">
                  <span className="grid size-8 shrink-0 place-items-center rounded-xl text-[16px]" style={{ background: `color-mix(in srgb, ${folderColor(f.color)} 18%, transparent)` }}>
                    {f.emoji || '📁'}
                  </span>
                  <span className="w-24 shrink-0 truncate text-[14px] font-medium">{f.name}</span>
                  <Bar done={f.done} total={f.total} color={folderColor(f.color)} />
                  <span className="w-11 shrink-0 text-right text-[13px] text-ink-faint tabular-nums">{f.done}/{f.total}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {mostOpened.length > 0 && (
        <section className={cn(card, !isMobile && 'col-span-2')}>
          <H>Opened most</H>
          <ol className="-mx-2 grid">
            {mostOpened.map((l, i) => (
              <li key={l.id}>
                <a href={safeUrl(l.url)} target="_blank" rel="noopener noreferrer" onClick={() => onAction('open', l)} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-raised">
                  <span className="w-4 text-center font-display text-[14px] font-bold text-ink-faint tabular-nums">{i + 1}</span>
                  <SiteIcon url={l.url} src={l.favicon} className="size-5" />
                  <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{l.title || hostname(l.url)}</span>
                  <span className="text-[13px] text-ink-faint tabular-nums">{l.clickCount}×</span>
                </a>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
