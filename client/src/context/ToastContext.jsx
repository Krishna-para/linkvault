import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Check } from 'lucide-react';

const ToastContext = createContext(() => {});

/** toast('Saved'), toast('Something failed', 'error'), toast('Deleted', 'info', { label: 'Undo', onClick }) */
export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timer = useRef();

  const show = useCallback((message, type = 'success', action = null) => {
    // Network failures are already explained by the banner at the top — don't repeat them here
    if (type === 'error' && /^(Can’t reach LinkVault|You’re offline)/.test(message)) return;
    clearTimeout(timer.current);
    setToast({ message, type, action, id: Date.now() });
    timer.current = setTimeout(() => setToast(null), action ? 5000 : 3200);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4 md:bottom-6" role="status" aria-live="polite">
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18 }}
              className="pointer-events-auto flex max-w-md items-center gap-2.5 rounded-xl bg-[#1a2230] py-2.5 pr-2.5 pl-3.5 text-sm text-white shadow-lift dark:bg-[#e7ebf1] dark:text-[#1a2230]"
            >
              {toast.type === 'error'
                ? <AlertCircle className="size-4 shrink-0 text-[#ff8a9b] dark:text-[#d6344d]" />
                : <Check className="size-4 shrink-0 text-[#6ee7b7] dark:text-[#18875f]" />}
              <span className="pr-1">{toast.message}</span>
              {toast.action && (
                <button
                  type="button"
                  className="rounded-md px-2 py-1 font-semibold text-[#a5b0ff] hover:bg-white/10 dark:text-[#3346e6] dark:hover:bg-black/5"
                  onClick={() => { toast.action.onClick(); setToast(null); }}
                >
                  {toast.action.label}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
