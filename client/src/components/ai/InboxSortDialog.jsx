import { useEffect, useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import Modal from '../ui/Modal';
import BottomSheet from '../mobile/BottomSheet';
import LinkCover from '../ui/LinkCover';
import { api } from '../../lib/api';
import { hostname, plural } from '../../lib/utils';

/** AI suggests a folder for every Inbox link; you check the list, then move them in one go. */
function SortList({ links, folders, onDone, onError }) {
  const [choice, setChoice] = useState(null); // { [linkId]: folderId | '' }
  const [error, setError] = useState('');
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    let alive = true;
    api.post('/ai/inbox/sort')
      .then(({ suggestions }) => {
        if (!alive) return;
        setChoice(Object.fromEntries(suggestions.map((s) => [s.id, s.folderId ?? ''])));
      })
      .catch((err) => alive && setError(err.message));
    return () => { alive = false; };
  }, []);

  if (error) return <p className="px-5 py-6 text-[15px] text-ink-soft">{error}</p>;
  if (!choice) {
    return (
      <div className="flex items-center gap-3 px-5 py-10 text-[15px] text-ink-soft">
        <Loader2 className="size-5 animate-spin text-cobalt" /> AI is looking at {plural(links.length, 'link')}…
      </div>
    );
  }

  const rows = links.filter((l) => l.id in choice);
  const toMove = rows.filter((l) => choice[l.id] !== '');
  async function move() {
    setMoving(true);
    try {
      await Promise.all(toMove.map((l) => api.patch(`/links/${l.id}`, { folderId: Number(choice[l.id]) })));
      onDone(toMove.length);
    } catch (err) { onError(err.message); setMoving(false); }
  }

  return (
    <div>
      <ul className="max-h-[52vh] divide-y divide-line overflow-y-auto">
        {rows.map((l) => (
          <li key={l.id} className="flex items-center gap-3 px-5 py-3">
            <LinkCover link={l} size="thumb" className="h-11 w-16 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold">{l.title || hostname(l.url)}</p>
              <select
                value={choice[l.id]} onChange={(e) => setChoice((c) => ({ ...c, [l.id]: e.target.value }))}
                aria-label={`Folder for ${l.title || 'link'}`}
                className="mt-1 w-full max-w-[240px] rounded-lg border border-line bg-raised px-2 py-1 text-[13px]"
              >
                <option value="">Leave in Inbox</option>
                {folders.map((f) => <option key={f.id} value={f.id}>{f.emoji ? `${f.emoji} ` : ''}{f.name}</option>)}
              </select>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-3 border-t border-line px-5 pt-4">
        <p className="flex-1 text-[13px] text-ink-faint">Change any folder before moving.</p>
        <button type="button" className="btn btn-primary" onClick={move} disabled={moving || !toMove.length}>
          {moving && <Loader2 className="size-4 animate-spin" />}
          Move {plural(toMove.length, 'link')}
        </button>
      </div>
    </div>
  );
}

export default function InboxSortDialog({ open, onClose, links, folders, isMobile, onDone, onError }) {
  const body = open && <SortList links={links} folders={folders} onDone={(n) => { onClose(); onDone(n); }} onError={onError} />;
  const title = <span className="flex items-center gap-2"><Sparkles className="size-5 text-cobalt" /> Sort Inbox with AI</span>;
  if (isMobile) {
    return (
      <BottomSheet open={open} onClose={onClose} label="Sort Inbox with AI">
        <p className="px-5 pt-1 pb-2 text-[17px] font-bold">{title}</p>
        {body}
      </BottomSheet>
    );
  }
  return (
    <Modal open={open} onClose={onClose} title={title} width="max-w-lg">
      <div className="-mx-6 -mb-2">{body}</div>
    </Modal>
  );
}
