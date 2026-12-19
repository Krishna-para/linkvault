import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import Modal from '../ui/Modal';
import { FOLDER_COLORS, cn } from '../../lib/utils';

/** Emojis that fit what students save. */
const EMOJIS = [
  '💼', '📚', '💻', '⚙️', '🧠', '🎯', '📝', '🎓', '🚀', '🔥',
  '🎨', '📊', '🧪', '🤖', '🧩', '📖', '🎬', '🎧', '💡', '⭐',
  '📌', '🗓️', '🏆', '🌐', '🛠️', '📱', '🔐', '☁️', '🐍', '☕',
  '❤️', '✈️', '🎮', '🏋️', '💰', '🗂️',
];

/** Create a folder, or edit an existing one (pass `folder`): name, emoji and colour. */
export default function FolderDialog({ open, folder, onClose, onSubmit }) {
  const [name, setName] = useState('');
  const [color, setColor] = useState('indigo');
  const [emoji, setEmoji] = useState('📚');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName(folder?.name || '');
      setColor(folder?.color || Object.keys(FOLDER_COLORS)[Math.floor(Math.random() * 8)]);
      setEmoji(folder ? folder.emoji || '' : EMOJIS[Math.floor(Math.random() * 10)]);
    }
  }, [open, folder]);

  async function submit(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await onSubmit({ name: name.trim(), color, emoji });
      onClose();
    } finally {
      setBusy(false);
    }
  }

  const hex = FOLDER_COLORS[color];

  return (
    <Modal open={open} onClose={onClose} title={folder ? 'Edit folder' : 'New folder'} width="max-w-md">
      <form onSubmit={submit} className="grid gap-5">
        {/* live preview of the tile */}
        <div
          className="relative isolate overflow-hidden rounded-[22px] p-4 text-white"
          style={{ background: `linear-gradient(145deg, ${hex}, color-mix(in srgb, ${hex} 70%, #3b0764))` }}
        >
          <span aria-hidden="true" className="absolute -top-6 -right-6 -z-10 size-20 rounded-full bg-white/15" />
          <span className="text-[30px] leading-none">{emoji || '📁'}</span>
          <span className="mt-2 block truncate text-[17px] font-bold">{name || 'Folder name'}</span>
        </div>

        <label className="grid gap-1.5 text-sm font-medium text-ink-soft">
          Name
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Job prep" maxLength={100} data-autofocus />
        </label>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink-soft">Emoji</legend>
          <div className="grid grid-cols-9 gap-1">
            {EMOJIS.map((e) => (
              <button
                key={e} type="button" onClick={() => setEmoji(e)} aria-label={`Emoji ${e}`} aria-pressed={emoji === e}
                className={cn('grid aspect-square place-items-center rounded-xl text-[20px] transition-colors', emoji === e ? 'bg-cobalt-soft ring-2 ring-cobalt' : 'hover:bg-raised')}
              >
                {e}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink-soft">Colour</legend>
          <div className="flex flex-wrap gap-2">
            {Object.entries(FOLDER_COLORS).map(([key, value]) => (
              <button
                key={key} type="button" onClick={() => setColor(key)}
                aria-label={key} aria-pressed={color === key}
                className="grid size-9 place-items-center rounded-xl transition-transform hover:scale-105"
                style={{ background: value, boxShadow: color === key ? `0 0 0 2px var(--surface), 0 0 0 4px ${value}` : undefined }}
              >
                {color === key && <Check className="size-4 text-white" strokeWidth={3} />}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy || !name.trim()}>
            {busy && <Loader2 className="size-4 animate-spin" />} {folder ? 'Save folder' : 'Create folder'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
