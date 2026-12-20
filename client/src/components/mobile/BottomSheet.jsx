import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useBackLayer } from '../../lib/backLayers';
import { AnimatePresence, motion } from 'motion/react';

/**
 * Phone bottom sheet. Slides up from the bottom; close by tapping outside,
 * pressing Back/Escape, or dragging it down.
 */
export default function BottomSheet({ open, onClose, children, label }) {
  useBackLayer(open, onClose); // phone back gesture / browser back closes it
  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', esc);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = ''; };
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50">
          <motion.div
            className="absolute inset-0 bg-[#0d121a]/45"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog" aria-modal="true" aria-label={label}
            className="absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-3xl bg-surface pb-[max(env(safe-area-inset-bottom),16px)] shadow-lift"
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', bounce: 0, duration: 0.32 }}
            drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => { if (info.offset.y > 90 || info.velocity.y > 500) onClose(); }}
          >
            <div className="flex justify-center pt-2.5 pb-1"><span className="h-1.5 w-10 rounded-full bg-line-strong" /></div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** One big, easy-to-tap row inside a sheet. */
export function SheetButton({ icon: Icon, children, onClick, danger, active, hint }) {
  return (
    <button
      type="button" onClick={onClick}
      className={`flex w-full items-center gap-4 px-5 py-3.5 text-left text-[16px] active:bg-raised ${danger ? 'text-danger' : 'text-ink'}`}
    >
      <Icon className={`size-[22px] shrink-0 ${danger ? '' : active ? 'fill-amber-400 text-amber-400' : 'text-ink-soft'}`} />
      <span className="flex-1">{children}</span>
      {hint && <span className="text-sm text-ink-faint">{hint}</span>}
    </button>
  );
}
