import { motion } from 'motion/react';
import { Loader2, Sparkles } from 'lucide-react';

/**
 * Shows what AI suggested while saving: a summary, and that it filled in the folder, tags and note.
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
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-raised px-4 py-3">
        <p className="flex-1 text-[13px] text-ink-soft">{state.error}</p>
        <button type="button" onClick={state.retry} className="btn btn-quiet btn-sm shrink-0"><Sparkles className="size-4 text-cobalt" /> Try again</button>
      </div>
    );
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
export function describeApplied({ tags, folder, note }) {
  const parts = [];
  if (folder) parts.push(`the ${folder.emoji ? `${folder.emoji} ` : ''}${folder.name} folder`);
  if (tags?.length) parts.push(`tags ${tags.map((t) => `#${t}`).join(' ')}`);
  if (note) parts.push('a note');
  if (!parts.length) return '';
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0];
  return `Filled in ${list}.`;
}
