import { FolderPlus, Globe, Hash } from 'lucide-react';
import { FolderTile } from '../dashboard/HomeView';

/** Folders tab: every folder as a big filled tile with its emoji, plus your tags. */
export default function MobileFolders({ folders, tags, onOpenFolder, onNewFolder, onTag }) {
  const usedTags = tags.filter((t) => t.linkCount > 0);
  return (
    <div>
      <div className="mt-2 grid grid-cols-2 gap-3">
        {folders.map((f) => (
          <div key={f.id} className="relative">
            <FolderTile folder={f} onClick={() => onOpenFolder(f.id)} className="w-full py-5" />
            {f.isPublic && (
              <span className="pointer-events-none absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-white/25 px-2 py-0.5 text-[11px] font-semibold text-white">
                <Globe className="size-3" /> Public
              </span>
            )}
          </div>
        ))}
        <button
          type="button" onClick={onNewFolder}
          className="grid min-h-[132px] place-items-center rounded-[22px] border-2 border-dashed border-line-strong p-4 text-[15px] font-semibold text-ink-soft active:bg-raised"
        >
          <span className="grid justify-items-center gap-2"><FolderPlus className="size-7" /> New folder</span>
        </button>
      </div>

      {usedTags.length > 0 && (
        <>
          <h2 className="mt-9 mb-3 text-[20px] font-bold tracking-tight">Tags</h2>
          <div className="flex flex-wrap gap-2">
            {usedTags.map((t) => (
              <button
                key={t.id} type="button" onClick={() => onTag(t.name)}
                className="inline-flex items-center gap-1 rounded-full bg-surface px-3.5 py-2 text-[14px] font-medium text-ink-soft shadow-card ring-1 ring-line/70 active:bg-raised"
              >
                <Hash className="size-3.5 text-cobalt" />{t.name} <span className="text-ink-faint">{t.linkCount}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
