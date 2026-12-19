import { cn, folderColor } from '../../lib/utils';

/** Row of folder "tabs" to choose from — more visual than a dropdown. */
export default function FolderPicker({ folders, value, onChange }) {
  const chip = (active) => cn(
    'inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-medium transition-colors',
    active ? 'border-cobalt bg-cobalt-soft text-cobalt' : 'border-line bg-surface text-ink-soft hover:border-line-strong',
  );
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Folder">
      <button type="button" role="radio" aria-checked={!value} className={chip(!value)} onClick={() => onChange(null)}>
        No folder
      </button>
      {folders.map((f) => (
        <button key={f.id} type="button" role="radio" aria-checked={value === f.id} className={chip(value === f.id)} onClick={() => onChange(f.id)}>
          {f.emoji ? <span className="text-[14px] leading-none">{f.emoji}</span> : <span className="size-2 rounded-[3px]" style={{ background: folderColor(f.color) }} />}
          {f.name}
        </button>
      ))}
    </div>
  );
}
