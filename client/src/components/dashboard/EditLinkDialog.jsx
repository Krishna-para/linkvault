import { useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import Modal from '../ui/Modal';
import FolderPicker from './FolderPicker';
import { api } from '../../lib/api';
import { hostname, parseTags } from '../../lib/utils';
import { useToast } from '../../context/ToastContext';

const toForm = (link) => ({
  title: link?.title || '',
  description: link?.description || '',
  notes: link?.notes || '',
  folderId: link?.folderId ?? null,
  tags: link?.tags?.join(', ') || '',
});

export default function EditLinkDialog({ link, folders, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(toForm(link));
  const [busy, setBusy] = useState(false);
  const [refetching, setRefetching] = useState(false);

  useEffect(() => { if (link) setForm(toForm(link)); }, [link]);
  const update = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.patch(`/links/${link.id}`, {
        title: form.title,
        description: form.description || null,
        notes: form.notes || null,
        folderId: form.folderId,
        tags: parseTags(form.tags),
      });
      toast('Changes saved');
      onSaved();
      onClose();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function refetch() {
    setRefetching(true);
    try {
      const fresh = await api.post(`/links/${link.id}/refresh`);
      setForm((f) => ({ ...f, title: fresh.title || '', description: fresh.description || '' }));
      toast('Title and description updated from the page');
      onSaved();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setRefetching(false);
    }
  }

  const label = 'grid gap-1.5 text-sm font-medium text-ink-soft';

  return (
    <Modal open={!!link} onClose={onClose} title="Edit link" description={link && hostname(link.url)} width="max-w-xl">
      <form onSubmit={onSubmit} className="grid gap-4">
        <label className={label}>Title <input name="title" className="input" maxLength={300} value={form.title} onChange={update} /></label>
        <label className={label}>Description <textarea name="description" rows={2} className="input resize-y" maxLength={1000} value={form.description} onChange={update} /></label>
        <label className={label}>Note <textarea name="notes" rows={3} className="input resize-y" maxLength={5000} placeholder="Why did you save this?" value={form.notes} onChange={update} /></label>
        <div className="grid gap-2">
          <span className="text-sm font-medium text-ink-soft">Folder</span>
          <FolderPicker folders={folders} value={form.folderId} onChange={(folderId) => setForm({ ...form, folderId })} />
        </div>
        <label className={label}>Tags <input name="tags" className="input" placeholder="react, interview" value={form.tags} onChange={update} /></label>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-ghost px-3" onClick={refetch} disabled={refetching}>
            <RefreshCw className={`size-4 ${refetching ? 'animate-spin' : ''}`} /> Refresh from page
          </button>
          <span className="flex-1" />
          <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy && <Loader2 className="size-4 animate-spin" />} Save changes
          </button>
        </div>
      </form>
    </Modal>
  );
}
