import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useBackLayer } from '../../lib/backLayers';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';

/**
 * Accessible animated modal. Closes on Escape and backdrop click, traps initial focus.
 * On phones it slides up from the bottom like a sheet.
 */
export default function Modal({ open, onClose, title, description, children, className, width = 'max-w-lg' }) {
  useBackLayer(open, onClose); // phone back gesture / browser back closes it
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => {
      const first = panelRef.current?.querySelector('[data-autofocus], input, textarea, select, button:not([data-close])');
      first?.focus();
    }, 30);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      previous?.focus?.();
    };
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
          <motion.div
            className="absolute inset-0 bg-[#0d121a]/50 backdrop-blur-[2px]"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            ref={panelRef}
            role="dialog" aria-modal="true" aria-labelledby="modal-title"
            className={cn(
              'relative max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-line bg-surface p-6 shadow-lift sm:rounded-2xl',
              width, className,
            )}
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ type: 'spring', duration: 0.35, bounce: 0.15 }}
          >
            <button type="button" data-close onClick={onClose} className="icon-btn absolute top-4 right-4" aria-label="Close">
              <X className="size-[18px]" />
            </button>
            {title && <h2 id="modal-title" className="pr-10 text-xl font-bold tracking-tight">{title}</h2>}
            {description && <p className="mt-1 text-sm text-ink-soft">{description}</p>}
            <div className={title ? 'mt-5' : ''}>{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
