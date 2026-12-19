import { motion } from 'motion/react';
import { Loader2, Sparkles } from 'lucide-react';

/**
 * Shows what AI suggested while saving: a summary, and that it filled in tags and a folder.
 * Everything stays editable in the fields below it.
 */
export default function AiSuggestBox({ state, applied }) {
  if (state.status === 'idle') return null;
  if (state.status === 'loading') {
    return (
      <div className="flex items-center gap-2.5 rounded-2xl bg-cobalt-soft px-4 py-3 text-[14px] text-cobalt">
        <Loader2 className="size-4 animate-spin" /> AI is reading the page…
      </div>
    );
  }
  if (state.status === 'error') {
    return <p className="rounded-2xl bg-raised px-4 py-3 text-[13px] text-ink-soft">AI couldn't help this time. {state.error}</p>;
  }
  const { summary } = state.data;
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-2xl p-[1.5px]" style={{ background: 'var(--grad-brand)' }}
    >
      <div className="rounded-[15px] bg-surface px-4 py-3">
        <p className="flex items-center gap-1.5 text-[12px] font-bold text-cobalt"><Sparkles className="size-3.5" /> AI summary</p>
        {summary && <p className="mt-1 text-[14px] leading-snug text-ink">{summary}</p>}
        {applied && <p className="mt-1.5 text-[12px] text-ink-faint">{applied} Change them below if they're wrong.</p>}
      </div>
    </motion.div>
  );
}

/** One line for the box: what AI filled in. */
export function describeApplied({ tags, folder }) {
  const parts = [];
  if (folder) parts.push(`the ${folder.emoji ? `${folder.emoji} ` : ''}${folder.name} folder`);
  if (tags?.length) parts.push(`tags ${tags.map((t) => `#${t}`).join(' ')}`);
  return parts.length ? `Picked ${parts.join(' and ')}.` : '';
}
