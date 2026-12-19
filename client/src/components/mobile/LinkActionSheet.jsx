import { useEffect, useState } from 'react';
import {
  Archive, ArchiveRestore, ChevronLeft, Copy, ExternalLink, FolderInput, Inbox, Pencil, Share2, Star, Trash2, AlarmClock, Sparkles,
} from 'lucide-react';
import BottomSheet, { SheetButton } from './BottomSheet';
import { formatRemind } from '../../lib/remind';
import { useAiEnabled } from '../../lib/ai';
import LinkCover from '../ui/LinkCover';
import { cn, folderColor, hostname, safeUrl } from '../../lib/utils';
import { PROGRESS } from '../../lib/kinds';
import LinkFacts from '../ui/LinkFacts';

/**
 * Everything you can do with a link, as big touch-friendly rows.
 * "Share" uses the phone's own share menu (WhatsApp, Telegram, …).
 */
export default function LinkActionSheet({ link, folders, onClose, onAction, onMove }) {
  const [step, setStep] = useState('actions'); // actions | move
  useEffect(() => { if (link) setStep('actions'); }, [link]);

  const run = (fn) => () => { onClose(); fn(); };
  const aiEnabled = useAiEnabled();
  const canShare = typeof navigator !== 'undefined' && !!navigator.share;

  return (
    <BottomSheet open={!!link} onClose={onClose} label="Link actions">
      {link && (
        <>
          <div className="flex items-center gap-3.5 border-b border-line px-5 pt-2 pb-4">
            <LinkCover link={link} size="thumb" className="h-16 w-24 shrink-0 rounded-2xl" />
            <div className="min-w-0">
              <p className="line-clamp-2 font-semibold leading-snug">{link.title || link.url}</p>
              <p className="mt-0.5 truncate text-[13px] text-ink-faint">{hostname(link.url)}</p>
              <LinkFacts link={link} compact showDuration={false} className="mt-1" />
            </div>
          </div>
          {link.summary && step === 'actions' && (
            <p className="mx-5 mt-3 rounded-2xl bg-cobalt-soft px-3.5 py-2.5 text-[14px] leading-snug text-ink">
              <Sparkles className="mr-1 inline size-3.5 -translate-y-px text-cobalt" aria-label="AI summary" />{link.summary}
            </p>
          )}

          {step === 'actions' && (
            <div className="px-5 pt-4" role="radiogroup" aria-label="Progress">
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-raised p-1">
                {Object.entries(PROGRESS).map(([id, { label }]) => (
                  <button
                    key={id} type="button" role="radio" aria-checked={link.progress === id}
                    onClick={run(() => onAction('progress', link, id))}
                    className={cn(
                      'rounded-lg py-2.5 text-[14px] font-medium',
                      link.progress === id ? (id === 'done' ? 'bg-ok text-white' : 'bg-surface text-ink shadow-card') : 'text-ink-soft',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 'actions' ? (
            <div className="py-1.5">
              <a
                href={safeUrl(link.url)} target="_blank" rel="noopener noreferrer"
                onClick={() => { onAction('open', link); onClose(); }}
                className="flex items-center gap-4 px-5 py-3.5 text-[16px] active:bg-raised"
              >
                <ExternalLink className="size-[22px] text-ink-soft" /> Open link
              </a>
              {canShare && (
                <SheetButton
                  icon={Share2}
                  onClick={run(() => navigator.share({ title: link.title || undefined, url: link.url }).catch(() => {}))}
                >
                  Share
                </SheetButton>
              )}
              {link.progress !== 'done' && (
                <SheetButton icon={AlarmClock} hint={link.remindAt ? formatRemind(link.remindAt) : undefined} onClick={run(() => onAction('remind', link))}>
                  Remind me later
                </SheetButton>
              )}
              {aiEnabled && !link.summary && (
                <SheetButton icon={Sparkles} onClick={run(() => onAction('summarize', link))}>Summarize with AI</SheetButton>
              )}
              <SheetButton icon={Copy} onClick={run(() => onAction('copy', link))}>Copy link</SheetButton>
              <SheetButton icon={Star} active={link.isFavorite} onClick={run(() => onAction('favorite', link))}>
                {link.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
              </SheetButton>
              <SheetButton icon={FolderInput} hint={link.folderName || 'Unfiled'} onClick={() => setStep('move')}>Move to folder</SheetButton>
              <SheetButton icon={Pencil} onClick={run(() => onAction('edit', link))}>Edit title, note or tags</SheetButton>
              <SheetButton icon={link.isArchived ? ArchiveRestore : Archive} onClick={run(() => onAction('archive', link))}>
                {link.isArchived ? 'Move out of archive' : 'Archive'}
              </SheetButton>
              <div className="my-1.5 h-px bg-line" />
              <SheetButton icon={Trash2} danger onClick={run(() => onAction('delete', link))}>Delete</SheetButton>
            </div>
          ) : (
            <div className="py-1.5">
              <button type="button" onClick={() => setStep('actions')} className="flex items-center gap-1 px-4 py-2 text-sm font-semibold text-cobalt">
                <ChevronLeft className="size-4" /> Back
              </button>
              <SheetButton icon={Inbox} hint={!link.folderId ? 'Current' : undefined} onClick={run(() => onMove(link.id, null))}>Unfiled</SheetButton>
              {folders.map((f) => (
                <button
                  key={f.id} type="button" onClick={run(() => onMove(link.id, f.id))}
                  className="flex w-full items-center gap-4 px-5 py-3.5 text-left text-[16px] active:bg-raised"
                >
                  {f.emoji ? <span className="w-[22px] text-center text-[18px]">{f.emoji}</span> : <span className="mx-[3px] size-4 shrink-0 rounded-[5px]" style={{ background: folderColor(f.color) }} />}
                  <span className="flex-1">{f.name}</span>
                  {link.folderId === f.id && <span className="text-sm text-ink-faint">Current</span>}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </BottomSheet>
  );
}
