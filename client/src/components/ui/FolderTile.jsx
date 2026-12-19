import { folderColor, plural } from '../../lib/utils';

/** A folder as a filled colour tile with its emoji, and how much of it is done. */
export default function FolderTile({ folder, onClick, className }) {
  const c = folderColor(folder.color);
  const pct = folder.linkCount ? Math.round(((folder.doneCount || 0) / folder.linkCount) * 100) : 0;
  return (
    <button
      type="button" onClick={onClick}
      className={`relative isolate overflow-hidden rounded-[22px] p-4 text-left text-white shadow-card transition-transform hover:-translate-y-0.5 active:scale-[0.98] ${className || ''}`}
      style={{ background: `linear-gradient(145deg, ${c}, color-mix(in srgb, ${c} 70%, #3b0764))` }}
    >
      <span aria-hidden="true" className="absolute -top-6 -right-6 -z-10 size-20 rounded-full bg-white/15" />
      <span className="text-[26px] leading-none">{folder.emoji || '📁'}</span>
      <span className="mt-3 block truncate text-[15px] font-bold">{folder.name}</span>
      <span className="text-[13px] text-white/80">
        {folder.linkCount ? `${folder.doneCount || 0} of ${plural(folder.linkCount, 'link')} done` : 'Empty'}
      </span>
      <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-white/25" aria-hidden="true">
        <span className="block h-full rounded-full bg-white" style={{ width: `${pct}%` }} />
      </span>
    </button>
  );
}
