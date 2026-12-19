import { motion } from 'motion/react';
import { Check } from 'lucide-react';
import { cn } from '../../lib/utils';

/**
 * One-tap "done" circle.
 *   empty circle    → To do        (tap: Done)
 *   half-filled     → In progress  (tap: Done)
 *   green tick      → Done         (tap: back to To do)
 */
export default function ProgressToggle({ progress = 'todo', onChange, size = 'md', className }) {
  const done = progress === 'done';
  const doing = progress === 'doing';
  const dim = size === 'sm' ? 'size-[22px]' : 'size-6';
  const next = done ? 'todo' : 'done';
  const label = done ? 'Done. Mark as to do' : doing ? 'In progress. Mark as done' : 'Mark as done';

  return (
    <button
      type="button"
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); onChange(next); }}
      aria-label={label} title={label} aria-pressed={done}
      className={cn('relative z-10 grid shrink-0 place-items-center rounded-full p-1.5 -m-1.5', className)}
    >
      <motion.span
        whileTap={{ scale: 0.85 }}
        className={cn(
          'grid place-items-center rounded-full border-2 transition-colors',
          dim,
          done ? 'border-ok bg-ok text-white' : doing ? 'border-cobalt' : 'border-line-strong text-transparent hover:border-ok hover:text-ok/50',
        )}
        style={doing ? { background: 'linear-gradient(90deg, var(--cobalt) 50%, transparent 50%)' } : undefined}
      >
        {!doing && <Check className="size-3.5" strokeWidth={3.5} />}
      </motion.span>
    </button>
  );
}
