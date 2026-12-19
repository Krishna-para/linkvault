import { useState } from 'react';
import { Download, PlusSquare, Share, X } from 'lucide-react';
import Modal from './Modal';
import { usePwaInstall } from '../../lib/pwa';
import { cn } from '../../lib/utils';

/**
 * "Install LinkVault" call to action.
 * Android/desktop Chrome: one tap opens the browser's install prompt.
 * iPhone: explains the two Safari steps, because Safari has no install button.
 */
export default function InstallApp({ variant = 'card', className }) {
  const { canInstall, needsIOSSteps, install } = usePwaInstall();
  const [dismissed, setDismissed] = useState(() => localStorage.getItem('lv_install_dismissed') === '1');
  const [iosOpen, setIosOpen] = useState(false);

  if ((!canInstall && !needsIOSSteps) || (variant === 'card' && dismissed)) return null;

  const onClick = () => (canInstall ? install() : setIosOpen(true));
  const dismiss = () => { localStorage.setItem('lv_install_dismissed', '1'); setDismissed(true); };

  return (
    <>
      {variant === 'card' ? (
        <div className={cn('relative flex items-center gap-4 rounded-xl border border-cobalt/25 bg-cobalt-soft px-4 py-3.5', className)}>
          <img src="/icon-192.png" alt="" className="size-11 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-ink">Put LinkVault on your home screen</p>
            <p className="text-[13px] text-ink-soft">Then save links straight from YouTube, LinkedIn or Chrome with Share → LinkVault.</p>
          </div>
          <button type="button" className="btn btn-primary shrink-0" onClick={onClick}>
            <Download className="size-4" /> Install
          </button>
          <button type="button" onClick={dismiss} className="icon-btn absolute -top-2 -right-2 size-7 rounded-full border border-line bg-surface" aria-label="Hide install suggestion">
            <X className="size-3.5" />
          </button>
        </div>
      ) : (
        <button type="button" onClick={onClick} className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[14px] text-cobalt hover:bg-cobalt-soft', className)}>
          <Download className="size-[18px]" /> Install the app
        </button>
      )}

      <Modal open={iosOpen} onClose={() => setIosOpen(false)} title="Add LinkVault to your iPhone" width="max-w-sm">
        <ol className="grid gap-4 text-[15px]">
          <li className="flex gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-raised font-semibold">1</span>
            <span>In Safari, tap the <Share className="inline size-4 -translate-y-0.5 text-cobalt" aria-label="Share" /> Share button at the bottom of the screen.</span>
          </li>
          <li className="flex gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-raised font-semibold">2</span>
            <span>Scroll down and tap <strong><PlusSquare className="inline size-4 -translate-y-0.5" /> Add to Home Screen</strong>, then <strong>Add</strong>.</span>
          </li>
        </ol>
        <p className="mt-5 text-[13px] text-ink-faint">On iPhone, other apps can’t share into web apps yet. Copy a link, open LinkVault and tap + to paste it.</p>
      </Modal>
    </>
  );
}
