import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Info, Link2, Loader2 } from 'lucide-react';
import Modal from '../ui/Modal';
import FolderPicker from './FolderPicker';
import LinkCard from './LinkCard';
import { api } from '../../lib/api';
import { parseTags } from '../../lib/utils';
import useDebounce from '../../hooks/useDebounce';
import { useToast } from '../../context/ToastContext';
import { useAiSuggest } from '../../lib/ai';
import AiSuggestBox, { describeApplied } from '../ai/AiSuggestBox';

const looksLikeUrl = (s) => /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(s.trim());

export default function AddLinkDialog({ open, onClose, folders, defaultFolderId, onSaved }) {
  const toast = useToast();
  const [url, setUrl] = useState('');
  const [folderId, setFolderId] = useState(defaultFolderId ?? null);
  const [tags, setTags] = useState('');
  const [notes, setNotes] = useState('');
  const [preview, setPreview] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const debouncedUrl = useDebounce(url, 500);
  const [touched, setTouched] = useState({ folder: false, tags: false, notes: false });
  const [applied, setApplied] = useState('');
  const ai = useAiSuggest(preview?.url, !!preview && !preview.alreadySavedId);

  // fill in AI's folder and tags, unless you already chose your own
  useEffect(() => {
    if (ai.status !== 'done') { setApplied(''); return; }
    const folder = !touched.folder && ai.data.folderId ? folders.find((f) => f.id === ai.data.folderId) : null;
    const tagList = !touched.tags && !tags.trim() ? ai.data.tags : [];
    const note = !touched.notes && !notes.trim() ? ai.data.note : null;
    if (folder) setFolderId(folder.id);
    if (tagList.length) setTags(tagList.join(', '));
    if (note) setNotes(note);
    setApplied(describeApplied({ tags: tagList, folder, note }));
  }, [ai]); // eslint-disable-line react-hooks/exhaustive-deps

  // reset every time the dialog opens
  useEffect(() => {
    if (open) {
      setUrl(''); setTags(''); setNotes(''); setPreview(null); setTouched({ folder: false, tags: false, notes: false });
      setFolderId(defaultFolderId ?? null);
    }
  }, [open, defaultFolderId]);

  // fetch a preview once the URL looks complete
  useEffect(() => {
    if (!open || !looksLikeUrl(debouncedUrl)) { setPreview(null); return undefined; }
    let cancelled = false;
    setPreviewing(true);
    api.get(`/links/preview?url=${encodeURIComponent(debouncedUrl.trim())}`)
      .then((p) => !cancelled && setPreview(p))
      .catch(() => !cancelled && setPreview(null))
      .finally(() => !cancelled && setPreviewing(false));
    return () => { cancelled = true; };
  }, [debouncedUrl, open]);

  async function onSubmit(e) {
    e.preventDefault();
    if (!url.trim()) return;
    setSaving(true);
    try {
      const link = await api.post('/links', {
        url: url.trim(), folderId, tags: parseTags(tags), notes: notes.trim() || undefined,
        summary: ai.status === 'done' && ai.data.summary ? ai.data.summary : undefined,
      });
      toast(`Saved “${link.title}”`);
      onSaved(link);
      onClose();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  const folder = folders.find((f) => f.id === folderId);
  const previewCard = preview && {
    id: 'preview', url: preview.url, title: preview.title, description: preview.description, favicon: preview.favicon,
    folderName: folder?.name, folderColor: folder?.color, tags: parseTags(tags).map((t) => t.toLowerCase()),
    notes: notes.trim() || null, createdAt: new Date().toISOString(), status: preview.status,
    kind: preview.kind, meta: preview.meta, image: preview.image, folderEmoji: folder?.emoji,
  };

  return (
    <Modal open={open} onClose={onClose} title="Add a link" width="max-w-xl">
      <form onSubmit={onSubmit} className="grid gap-5">
        <div className="relative">
          <Link2 className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-ink-faint" />
          <input
            className="input py-3 pr-10 pl-10 text-base" value={url} onChange={(e) => setUrl(e.target.value)}
            placeholder="Paste a link, like github.com/expressjs/express" aria-label="Link" data-autofocus required
            inputMode="url" autoComplete="off"
          />
          {previewing && <Loader2 className="absolute top-1/2 right-3.5 size-[18px] -translate-y-1/2 animate-spin text-ink-faint" />}
        </div>

        <AnimatePresence initial={false}>
          {preview && (
            <motion.div
              key="preview"
              initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              {preview.alreadySavedId && (
                <div className="mb-3 flex items-center gap-2 rounded-lg bg-mark/25 px-3 py-2 text-sm text-ink">
                  <Info className="size-4 shrink-0" /> You already saved this link.
                </div>
              )}
              <div className="pointer-events-none">
                <LinkCard link={previewCard} demo draggable={false} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AiSuggestBox state={ai} applied={applied} />

        <div className="grid gap-2">
          <span className="text-sm font-medium text-ink-soft">Folder</span>
          <FolderPicker folders={folders} value={folderId} onChange={(id) => { setTouched((t) => ({ ...t, folder: true })); setFolderId(id); }} />
        </div>

        <label className="grid gap-1.5">
          <span className="text-sm font-medium text-ink-soft">Tags</span>
          <input className="input" value={tags} onChange={(e) => { setTouched((t) => ({ ...t, tags: true })); setTags(e.target.value); }} placeholder="AI fills these in, or type your own: dsa, interview" />
        </label>

        <label className="grid gap-1.5">
          <span className="text-sm font-medium text-ink-soft">Note <span className="font-normal text-ink-faint">(optional)</span></span>
          <textarea className="input min-h-[72px] resize-y" value={notes} onChange={(e) => { setTouched((t) => ({ ...t, notes: true })); setNotes(e.target.value); }} placeholder="Why are you saving this?" maxLength={5000} />
        </label>

        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving || !url.trim() || !!preview?.alreadySavedId}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            {saving ? 'Saving…' : 'Save link'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
