import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Info, Loader2, X } from 'lucide-react';
import { api } from '../lib/api';
import { extractSharedUrl } from '../lib/pwa';
import { folderColor, hostname, parseTags } from '../lib/utils';
import { LogoMark } from '../components/ui/Logo';
import LinkCard from '../components/dashboard/LinkCard';
import FolderPicker from '../components/dashboard/FolderPicker';
import AiSuggestBox, { describeApplied } from '../components/ai/AiSuggestBox';
import { useAiSuggest } from '../lib/ai';

const LAST_FOLDER = 'lv_last_share_folder';

/**
 * Opened by Android's Share menu: "Share → LinkVault" from YouTube, LinkedIn, Chrome…
 * Goal: saved in one more tap. The folder you used last time is pre-selected.
 */
export default function SharePage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const shared = useMemo(() => ({
    url: params.get('url') || '', text: params.get('text') || '', title: params.get('title') || '',
  }), [params]);

  const [url, setUrl] = useState(() => extractSharedUrl(shared));
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(!!url);
  const [folders, setFolders] = useState([]);
  const [folderId, setFolderId] = useState(() => Number(localStorage.getItem(LAST_FOLDER)) || null);
  const [tags, setTags] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState('');
  const [touched, setTouched] = useState({ folder: false, tags: false, notes: false });
  const [applied, setApplied] = useState('');
  const ai = useAiSuggest(preview?.url, !!preview && !preview.alreadySavedId);

  // AI's folder beats "the folder you used last time"; anything you pick yourself beats AI
  useEffect(() => {
    if (ai.status !== 'done') return;
    const folder = !touched.folder && ai.data.folderId ? folders.find((f) => f.id === ai.data.folderId) : null;
    const tagList = !touched.tags && !tags.trim() ? ai.data.tags : [];
    const note = !touched.notes && !notes.trim() ? ai.data.note : null;
    if (folder) setFolderId(folder.id);
    if (tagList.length) setTags(tagList.join(', '));
    if (note) setNotes(note);
    setApplied(describeApplied({ tags: tagList, folder, note }));
  }, [ai]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    api.get('/folders').then((f) => {
      setFolders(f);
      // forget the remembered folder if it was deleted
      setFolderId((id) => (f.some((x) => x.id === id) ? id : null));
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!url) { setLoading(false); return undefined; }
    let cancelled = false;
    setLoading(true);
    api.get(`/links/preview?url=${encodeURIComponent(url)}`)
      .then((p) => !cancelled && setPreview(p))
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [url]);

  async function save() {
    setSaving(true);
    setError('');
    try {
      // If the page couldn't be read, use the title the other app shared
      const sharedTitle = shared.title && !/^https?:\/\//i.test(shared.title) ? shared.title : '';
      const pageTitleMissing = !preview?.title || preview.title === hostname(url);
      const link = await api.post('/links', {
        url,
        folderId,
        inbox: !folderId, // no folder picked: it waits in the Inbox to be sorted
        tags: parseTags(tags),
        notes: notes.trim() || undefined,
        title: pageTitleMissing && sharedTitle ? sharedTitle.slice(0, 300) : undefined,
        summary: ai.status === 'done' && ai.data.summary ? ai.data.summary : undefined,
      });
      if (folderId) localStorage.setItem(LAST_FOLDER, String(folderId));
      else localStorage.removeItem(LAST_FOLDER);
      setSaved(link);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const done = () => {
    window.close(); // closes the share window on Android when possible
    setTimeout(() => navigate('/app', { replace: true }), 150);
  };

  const folder = folders.find((f) => f.id === folderId);
  const card = preview && {
    id: 'share', url: preview.url, title: preview.title, description: preview.description, favicon: preview.favicon,
    folderName: folder?.name, folderColor: folder?.color, tags: parseTags(tags).map((t) => t.toLowerCase()),
    notes: notes.trim() || null, createdAt: new Date().toISOString(), status: preview.status,
    kind: preview.kind, meta: preview.meta, image: preview.image, folderEmoji: folder?.emoji,
  };

  return (
    <div className="flex min-h-dvh flex-col bg-canvas pt-[env(safe-area-inset-top)]">
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <LogoMark className="size-7" />
        <h1 className="flex-1 font-display text-lg font-bold">Save to LinkVault</h1>
        <button type="button" className="icon-btn" onClick={done} aria-label="Close"><X className="size-5" /></button>
      </header>

      <AnimatePresence mode="wait">
        {saved ? (
          <motion.main
            key="saved"
            initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
            className="flex flex-1 flex-col items-center justify-center px-6 text-center"
          >
            <motion.span
              initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', bounce: 0.5, duration: 0.5 }}
              className="grid size-16 place-items-center rounded-full bg-ok text-white"
            >
              <Check className="size-8" strokeWidth={3} />
            </motion.span>
            <h2 className="mt-5 text-2xl font-bold tracking-tight">Saved</h2>
            <p className="mt-1.5 max-w-xs text-ink-soft">
              “{saved.title}” is in {saved.folderName ? (
                <span className="inline-flex items-center gap-1 font-semibold text-ink">
                  <span className="size-2 rounded-[3px]" style={{ background: folderColor(folder?.color) }} />{saved.folderName}
                </span>
              ) : 'your vault'}.
            </p>
            <div className="mt-8 grid w-full max-w-xs gap-2">
              <button type="button" className="btn btn-primary py-3" onClick={done}>Done</button>
              <button type="button" className="btn btn-quiet py-3" onClick={() => navigate('/app', { replace: true })}>Open LinkVault</button>
            </div>
          </motion.main>
        ) : (
          <motion.main key="form" className="flex flex-1 flex-col" exit={{ opacity: 0 }}>
            <div className="flex-1 overflow-y-auto px-4 pt-5 pb-6">
              {!url && (
                <div className="grid gap-3">
                  <p className="text-ink-soft">We couldn’t find a link in what you shared. Paste it here:</p>
                  <input
                    className="input" inputMode="url" placeholder="https://…" autoFocus
                    onKeyDown={(e) => { if (e.key === 'Enter' && e.currentTarget.value.trim()) setUrl(extractSharedUrl({ text: e.currentTarget.value }) || e.currentTarget.value.trim()); }}
                    onBlur={(e) => e.target.value.trim() && setUrl(extractSharedUrl({ text: e.target.value }) || e.target.value.trim())}
                  />
                </div>
              )}

              {url && loading && (
                <div className="rounded-xl border border-line bg-surface p-4">
                  <div className="h-3 w-28 animate-pulse rounded bg-raised" />
                  <div className="mt-4 h-4 w-4/5 animate-pulse rounded bg-raised" />
                  <div className="mt-2 h-4 w-3/5 animate-pulse rounded bg-raised" />
                  <p className="mt-4 text-[13px] text-ink-faint">Reading {hostname(url)}…</p>
                </div>
              )}

              {preview?.alreadySavedId && (
                <div className="mb-4 flex items-center gap-2 rounded-lg bg-mark/25 px-3 py-2.5 text-sm text-ink">
                  <Info className="size-4 shrink-0" /> This link is already in your vault.
                </div>
              )}

              {card && <div className="pointer-events-none"><LinkCard link={card} demo draggable={false} /></div>}

              {url && !loading && (
                <div className="mt-6 grid gap-5">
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
                    <textarea className="input min-h-[64px]" value={notes} onChange={(e) => { setTouched((t) => ({ ...t, notes: true })); setNotes(e.target.value); }} placeholder="Why are you saving this?" />
                  </label>
                </div>
              )}

              {error && <p role="alert" className="mt-4 rounded-lg bg-danger/10 px-3 py-2.5 text-sm text-danger">{error}</p>}
            </div>

            {url && (
              <div className="sticky bottom-0 border-t border-line bg-surface/95 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),12px)] backdrop-blur">
                {preview?.alreadySavedId ? (
                  <button type="button" className="btn btn-quiet w-full py-3.5 text-base" onClick={() => navigate('/app', { replace: true })}>
                    Open LinkVault
                  </button>
                ) : (
                  <button type="button" className="btn btn-primary w-full py-3.5 text-base" onClick={save} disabled={saving || loading}>
                    {saving && <Loader2 className="size-5 animate-spin" />}
                    {saving ? 'Saving…' : folder ? `Save to ${folder.name}` : 'Save link'}
                  </button>
                )}
              </div>
            )}
          </motion.main>
        )}
      </AnimatePresence>
    </div>
  );
}
