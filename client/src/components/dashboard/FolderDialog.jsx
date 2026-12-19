import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import Modal from '../ui/Modal';
import { FOLDER_COLORS } from '../../lib/utils';

/** Create a folder, or edit an existing one (pass `folder`). */
export default function FolderDialog({ open, folder, onClose, onSubmit }) {
  const [name, setName] = useState('');
  const [color, setColor] = useState('indigo');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName(folder?.name || '');
      setColor(folder?.color || Object.keys(FOLDER_COLORS)[Math.floor(Math.random() * 8)]);
    }
  }, [open, folder]);

  async function submit(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await onSubmit({ name: name.trim(), color });
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={folder ? 'Edit folder' : 'New folder'} width="max-w-md">
      <form onSubmit={submit} className="grid gap-5">
        <label className="grid gap-1.5 text-sm font-medium text-ink-soft">
          Name
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Job prep" maxLength={100} data-autofocus />
        </label>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink-soft">Tab colour</legend>
          <div className="flex flex-wrap gap-2">
            {Object.entries(FOLDER_COLORS).map(([key, hex]) => (
              <button
                key={key} type="button" onClick={() => setColor(key)}
                aria-label={key} aria-pressed={color === key}
                className="grid size-9 place-items-center rounded-lg ring-offset-2 ring-offset-surface transition-transform hover:scale-105"
                style={{ background: hex, boxShadow: color === key ? `0 0 0 2px var(--surface), 0 0 0 4px ${hex}` : undefined }}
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
