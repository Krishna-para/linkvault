import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Link2, Loader2 } from 'lucide-react';
import LinkCard from '../dashboard/LinkCard';
import { folderColor } from '../../lib/utils';

/** Example links the demo "saves" in a loop. */
const EXAMPLES = [
  {
    url: 'https://www.postgresql.org/docs/current/indexes.html',
    title: 'PostgreSQL: Documentation — Indexes',
    description: 'Indexes are a common way to enhance database performance. An index allows the database server to find rows much faster.',
    folderName: 'Backend', folderColor: 'teal', tags: ['db', 'performance'],
  },
  {
    url: 'https://react.dev/learn/thinking-in-react',
    title: 'Thinking in React',
    description: 'How to break a UI into components, find the minimal state and decide where it should live.',
    folderName: 'Frontend', folderColor: 'sky', tags: ['react', 'interview'],
  },
  {
    url: 'https://leetcode.com/problems/two-sum/',
    title: 'Two Sum — LeetCode',
    description: 'Given an array of integers and a target, return the indices of the two numbers that add up to the target.',
    folderName: 'DSA practice', folderColor: 'amber', tags: ['arrays', 'easy'],
  },
];

const STEP = { typing: 0, fetching: 1, card: 2, filed: 3 };

/**
 * The landing page's one big moment: a URL types itself in, LinkVault fills in the card,
 * then the card is filed into its folder drawer. Loops through EXAMPLES.
 */
export default function HeroDemo() {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState(reduce ? STEP.card : STEP.typing);
  const [typed, setTyped] = useState(reduce ? EXAMPLES[0].url : '');
  const [filed, setFiled] = useState({ Backend: 12, Frontend: 8, 'DSA practice': 21 });

  const example = EXAMPLES[index];

  useEffect(() => {
    if (reduce) return undefined;
    let cancelled = false;
    const timers = [];
    const later = (fn, ms) => timers.push(setTimeout(() => !cancelled && fn(), ms));

    // type the URL character by character
    setStep(STEP.typing);
    setTyped('');
    const url = example.url;
    for (let i = 1; i <= url.length; i++) later(() => setTyped(url.slice(0, i)), 300 + i * 28);
    const typedAt = 300 + url.length * 28;

    later(() => setStep(STEP.fetching), typedAt + 350);
    later(() => setStep(STEP.card), typedAt + 1150);
    later(() => {
      setStep(STEP.filed);
      setFiled((f) => ({ ...f, [example.folderName]: f[example.folderName] + 1 }));
    }, typedAt + 4200);
    later(() => setIndex((i) => (i + 1) % EXAMPLES.length), typedAt + 5200);

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [index, example, reduce]);

  const card = { id: index, ...example, createdAt: new Date().toISOString(), clickCount: 0 };

  return (
    <div className="relative mx-auto w-full max-w-[460px]" aria-label="Animated example: saving a link" role="img">
      {/* the app frame */}
      <div className="rounded-2xl border border-line bg-canvas/70 p-4 shadow-lift backdrop-blur sm:p-5">
        {/* paste bar */}
        <div className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-3">
          <Link2 className="size-4 shrink-0 text-ink-faint" />
          <span className="min-w-0 flex-1 truncate text-[14px] text-ink">
            {typed || <span className="text-ink-faint">Paste a link…</span>}
            {step === STEP.typing && <span className="ml-px inline-block h-4 w-[2px] translate-y-[3px] animate-pulse bg-cobalt" />}
          </span>
          <span
            className="inline-flex h-8 min-w-16 items-center justify-center rounded-lg bg-cobalt px-3 text-[13px] font-semibold text-white"
          >
            {step === STEP.fetching ? <Loader2 className="size-4 animate-spin" /> : 'Save'}
          </span>
        </div>

        {/* card area */}
        <div className="relative mt-4 h-[412px]">
          <AnimatePresence mode="popLayout">
            {step === STEP.fetching && (
              <motion.div
                key={`skeleton-${index}`}
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="absolute inset-x-0 top-[22px] rounded-xl border border-line bg-surface p-4"
              >
                <div className="h-3 w-28 animate-pulse rounded bg-raised" />
                <div className="mt-4 h-4 w-4/5 animate-pulse rounded bg-raised" />
                <div className="mt-2 h-4 w-3/5 animate-pulse rounded bg-raised" />
                <div className="mt-5 h-3 w-full animate-pulse rounded bg-raised" />
                <div className="mt-2 h-3 w-11/12 animate-pulse rounded bg-raised" />
              </motion.div>
            )}
            {step === STEP.card && (
              <motion.div
                key={`card-${index}`}
                className="absolute inset-x-0 top-0"
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 70, scale: 0.6, transition: { duration: 0.45, ease: [0.5, 0, 0.75, 0] } }}
                transition={{ type: 'spring', bounce: 0.25, duration: 0.5 }}
              >
                <LinkCard link={card} demo draggable={false} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* folder drawers the card gets filed into */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          {Object.entries(filed).map(([name, count]) => {
            const color = folderColor(EXAMPLES.find((e) => e.folderName === name).folderColor);
            const active = step >= STEP.card && name === example.folderName;
            return (
              <motion.div
                key={name}
                animate={active && step === STEP.filed ? { y: [0, 3, 0] } : { y: 0 }}
                transition={{ duration: 0.35 }}
                className="rounded-lg border bg-surface px-2.5 py-2 transition-colors duration-300"
                style={{ borderColor: active ? color : 'var(--line)' }}
              >
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-ink">
                  <span className="size-2 shrink-0 rounded-full" style={{ background: color }} />
                  <span className="truncate">{name}</span>
                </div>
                <div className="mt-0.5 text-[12px] text-ink-faint tabular-nums">{count} links</div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
