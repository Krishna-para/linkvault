import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Command } from 'cmdk';
import { AnimatePresence, motion } from 'motion/react';
import { CornerDownLeft, FolderPlus, Hash, Loader2, Moon, Plus, Search } from 'lucide-react';
import { api } from '../../lib/api';
import { folderColor, hostname } from '../../lib/utils';
import useDebounce from '../../hooks/useDebounce';
import { Favicon } from './LinkCard';
import Highlight from '../ui/Highlight';
import { VIEWS } from './Sidebar';
import { useBackLayer } from '../../lib/backLayers';
import { useTheme } from '../../context/ThemeContext';

const group = 'px-2 pt-2 pb-1 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-ink-faint';
const item = 'flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-sm text-ink data-[selected=true]:bg-raised';

/** Ctrl/Cmd+K: jump anywhere, run actions, and search every saved link. */
export default function CommandPalette({ open, onClose, folders, tags, onSelectFilter, onAdd, onNewFolder, onOpenLink }) {
  const { toggle } = useTheme();
  useBackLayer(open, onClose);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const q = useDebounce(query.trim(), 200);

  useEffect(() => { if (open) { setQuery(''); setResults([]); } }, [open]);

  useEffect(() => {
    if (!open || q.length < 2) { setResults([]); return undefined; }
    let cancelled = false;
    setLoading(true);
    api.get(`/links?search=${encodeURIComponent(q)}&limit=8`)
      .then((r) => !cancelled && setResults(r.data))
      .catch(() => {})
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [q, open]);

  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open, onClose]);

  const matches = (text) => !query || text.toLowerCase().includes(query.toLowerCase());
  const run = (fn) => () => { onClose(); fn(); };

  const actions = [
    ['Add a link', Plus, onAdd, 'N'],
    ['New folder', FolderPlus, onNewFolder],
    ['Switch light or dark mode', Moon, toggle],
  ].filter(([label]) => matches(label));
  const views = VIEWS.filter((v) => matches(v.label));
  const folderItems = folders.filter((f) => matches(f.name));
  const tagItems = tags.filter((t) => t.linkCount > 0 && matches(t.name)).slice(0, 6);
  const nothing = !actions.length && !views.length && !folderItems.length && !tagItems.length && !results.length && !loading;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center px-3 pt-[12vh]">
          <motion.div
            className="absolute inset-0 bg-[#0d121a]/50 backdrop-blur-[2px]"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface shadow-lift"
          >
            <Command shouldFilter={false} label="Command palette" loop>
              <div className="flex items-center gap-3 border-b border-line px-4">
                {loading ? <Loader2 className="size-5 animate-spin text-ink-faint" /> : <Search className="size-5 text-ink-faint" />}
                <Command.Input
                  value={query} onValueChange={setQuery} autoFocus
                  placeholder="Search links, folders and actions…"
                  className="h-14 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-faint"
                />
                <kbd className="kbd">Esc</kbd>
              </div>

              <Command.List className="max-h-[min(60vh,440px)] overflow-y-auto pb-2">
                {nothing && <p className="px-5 py-10 text-center text-sm text-ink-faint">Nothing matches “{query}”. Try a word from the title or your notes.</p>}

                {results.length > 0 && (
                  <Command.Group heading="Links" className={group}>
                    {results.map((l) => (
                      <Command.Item key={l.id} value={`link-${l.id}`} onSelect={run(() => onOpenLink(l))} className={item}>
                        <Favicon url={l.url} src={l.favicon} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium"><Highlight text={l.title || l.url} query={query} /></div>
                          <div className="truncate text-[12px] text-ink-faint">{hostname(l.url)}</div>
                        </div>
                        <CornerDownLeft className="size-4 text-ink-faint opacity-0 [[data-selected=true]_&]:opacity-100" />
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}

                {actions.length > 0 && (
                  <Command.Group heading="Actions" className={group}>
                    {actions.map(([label, Icon, fn, key]) => (
                      <Command.Item key={label} value={label} onSelect={run(fn)} className={item}>
                        <Icon className="size-[18px] text-ink-faint" /> <span className="flex-1">{label}</span>
                        {key && <kbd className="kbd">{key}</kbd>}
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}

                {views.length > 0 && (
                  <Command.Group heading="Go to" className={group}>
                    {views.map((v) => (
                      <Command.Item key={v.id} value={`view-${v.id}`} onSelect={run(() => onSelectFilter({ view: v.id, folderId: null, tag: null }))} className={item}>
                        <v.icon className="size-[18px] text-ink-faint" /> {v.label}
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}

                {folderItems.length > 0 && (
                  <Command.Group heading="Folders" className={group}>
                    {folderItems.map((f) => (
                      <Command.Item key={f.id} value={`folder-${f.id}`} onSelect={run(() => onSelectFilter({ view: 'folder', folderId: f.id, tag: null }))} className={item}>
                        {f.emoji ? <span className="w-[18px] text-center">{f.emoji}</span> : <span className="mx-[5px] size-2.5 rounded-[3px]" style={{ background: folderColor(f.color) }} />}
                        <span className="flex-1">{f.name}</span>
                        <span className="text-[12px] text-ink-faint">{f.linkCount}</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}

                {tagItems.length > 0 && (
                  <Command.Group heading="Tags" className={group}>
                    {tagItems.map((t) => (
                      <Command.Item key={t.id} value={`tag-${t.id}`} onSelect={run(() => onSelectFilter({ view: 'all', folderId: null, tag: t.name }))} className={item}>
                        <Hash className="size-[18px] text-ink-faint" /> <span className="flex-1">{t.name}</span>
                        <span className="text-[12px] text-ink-faint">{t.linkCount}</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}
              </Command.List>
            </Command>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
