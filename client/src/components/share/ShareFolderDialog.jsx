import { useEffect, useState } from 'react';
import { Check, Compass, Copy, Eye, Globe, Link2, Share2, Download } from 'lucide-react';
import Modal from '../ui/Modal';
import { useAuth } from '../../context/AuthContext';
import BottomSheet from '../mobile/BottomSheet';
import { cn, plural } from '../../lib/utils';

function Switch({ on, onChange, label, disabled }) {
  return (
    <button
      type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
      className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-40', on ? 'bg-cobalt' : 'bg-line-strong')}
    >
      <span className={cn('absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform', on && 'translate-x-5')} />
    </button>
  );
}

function Option({ icon: Icon, title, text, on, onChange, disabled }) {
  return (
    <div className={cn('flex items-start gap-3.5 py-3.5', disabled && 'opacity-60')}>
      <span className={cn('mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl', on ? 'bg-cobalt text-white' : 'bg-raised text-ink-soft')}>
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold">{title}</p>
        <p className="mt-0.5 text-[13px] leading-snug text-ink-faint">{text}</p>
      </div>
      <Switch on={on} onChange={onChange} label={title} disabled={disabled} />
    </div>
  );
}

/** Share a folder: public link, listing on Explore, and a short description people see. */
function ShareBody({ folder, onUpdate, toast }) {
  const { user } = useAuth();
  if (user?.isDemo) {
    return (
      <p className="rounded-2xl bg-cobalt-soft px-4 py-3.5 text-[14px] text-ink">
        Public links and Explore are turned off in the demo, so it can't be used to post spam.
        Make your own free account to share lists with friends.
      </p>
    );
  }
  const [description, setDescription] = useState(folder.description || '');
  const [copied, setCopied] = useState(false);
  useEffect(() => setDescription(folder.description || ''), [folder.id, folder.description]);
  const url = folder.publicUrl ? `${window.location.origin}${folder.publicUrl}` : '';
  const descChanged = (description.trim() || null) !== (folder.description || null);

  const copy = async () => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const share = () => navigator.share({ title: folder.name, text: folder.description || `${folder.name} on LinkVault`, url }).catch(() => {});

  return (
    <div>
      <div className="divide-y divide-line">
        <Option
          icon={Link2} title="Anyone with the link can view"
          text="Your notes, progress and archived links always stay private."
          on={folder.isPublic} onChange={(isPublic) => onUpdate({ isPublic })}
        />
        <Option
          icon={Compass} title="Show on Explore"
          text={folder.isPublic ? 'Other students can find it and copy it into their vault.' : 'Turn on the public link first.'}
          on={folder.isListed} disabled={!folder.isPublic} onChange={(isListed) => onUpdate({ isListed })}
        />
      </div>

      {folder.isPublic && (
        <>
          <div className="mt-2 flex items-center gap-2 rounded-2xl bg-raised p-1.5 pl-3.5">
            <Globe className="size-4 shrink-0 text-ok" />
            <span className="min-w-0 flex-1 truncate text-[14px] text-ink-soft">{url.replace(/^https?:\/\//, '')}</span>
            <button type="button" onClick={copy} className="btn btn-primary btn-sm">
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {typeof navigator !== 'undefined' && navigator.share && (
              <button type="button" onClick={share} className="btn btn-quiet btn-sm"><Share2 className="size-4" /> Send to…</button>
            )}
            <a href={folder.publicUrl} target="_blank" rel="noopener noreferrer" className="btn btn-quiet btn-sm"><Eye className="size-4" /> Open public page</a>
          </div>

          <label className="mt-5 grid gap-1.5">
            <span className="text-[13px] font-semibold text-ink-soft">What's in it? <span className="font-normal text-ink-faint">Shown on the page and on Explore</span></span>
            <textarea
              className="input min-h-[70px] resize-y text-[15px]" maxLength={300} value={description}
              onChange={(e) => setDescription(e.target.value)}
              onBlur={() => descChanged && onUpdate({ description: description.trim() || null }).then(() => toast('Description saved'))}
              placeholder="e.g. Everything I used for my Amazon OA: arrays, DP and 2 mock tests"
            />
          </label>

          <p className="mt-4 flex items-center gap-4 text-[13px] text-ink-faint">
            <span className="inline-flex items-center gap-1.5"><Eye className="size-4" /> {plural(folder.viewCount || 0, 'view')}</span>
            <span className="inline-flex items-center gap-1.5"><Download className="size-4" /> {plural(folder.copyCount || 0, 'copy', 'copies')}</span>
          </p>
        </>
      )}
    </div>
  );
}

export default function ShareFolderDialog({ folder, onClose, onUpdate, isMobile, toast }) {
  const title = folder ? `Share “${folder.name}”` : '';
  if (isMobile) {
    return (
      <BottomSheet open={!!folder} onClose={onClose} label={title}>
        {folder && (
          <div className="px-5 pb-3">
            <p className="pt-1 text-[18px] font-bold">{title}</p>
            <ShareBody folder={folder} onUpdate={onUpdate} toast={toast} />
          </div>
        )}
      </BottomSheet>
    );
  }
  return (
    <Modal open={!!folder} onClose={onClose} title={title} width="max-w-md">
      {folder && <div className="-mt-3"><ShareBody folder={folder} onUpdate={onUpdate} toast={toast} /></div>}
    </Modal>
  );
}
