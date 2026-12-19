import { FolderPlus, Globe, Hash } from 'lucide-react';
import { folderColor, plural } from '../../lib/utils';

/** Folders tab: every folder as a big tile, plus your tags. */
export default function MobileFolders({ folders, tags, onOpenFolder, onNewFolder, onTag }) {
  const usedTags = tags.filter((t) => t.linkCount > 0);
  return (
    <div>
      <div className="mt-2 grid grid-cols-2 gap-3">
        {folders.map((f) => {
          const color = folderColor(f.color);
          return (
            <button
              key={f.id} type="button" onClick={() => onOpenFolder(f.id)}
              className="relative overflow-hidden rounded-2xl border border-line bg-surface p-4 text-left active:scale-[0.98]"
            >
              <span className="absolute inset-x-0 top-0 h-1.5" style={{ background: color }} />
              <span className="flex items-start justify-between">
                <span className="grid size-10 place-items-center rounded-xl" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)` }}>
                  <span className="size-4 rounded-[5px]" style={{ background: color }} />
                </span>
                {f.isPublic && <Globe className="size-4 text-ok" aria-label="Public" />}
              </span>
              <span className="mt-4 block truncate text-[16px] font-semibold">{f.name}</span>
              <span className="text-[13px] text-ink-faint">{plural(f.linkCount, 'link')}</span>
            </button>
          );
        })}
        <button
          type="button" onClick={onNewFolder}
          className="grid min-h-[132px] place-items-center rounded-2xl border border-dashed border-line-strong p-4 text-[15px] font-medium text-ink-soft active:bg-raised"
        >
          <span className="grid justify-items-center gap-2"><FolderPlus className="size-7" /> New folder</span>
        </button>
      </div>

      {usedTags.length > 0 && (
        <>
          <h2 className="mt-9 mb-3 text-[19px] font-semibold tracking-tight">Tags</h2>
          <div className="flex flex-wrap gap-2">
            {usedTags.map((t) => (
              <button
                key={t.id} type="button" onClick={() => onTag(t.name)}
                className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-3.5 py-2 text-[14px] font-medium text-ink-soft active:bg-raised"
              >
                <Hash className="size-3.5" />{t.name} <span className="text-ink-faint">{t.linkCount}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
