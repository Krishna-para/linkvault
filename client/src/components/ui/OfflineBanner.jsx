import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { WifiOff } from 'lucide-react';

/** Tells the user plainly when they lose connection, so failed saves aren't a mystery. */
export default function OfflineBanner() {
  // 'offline' = no internet, 'unreachable' = internet works but our server doesn't answer
  const [state, setState] = useState(() => (navigator.onLine ? null : 'offline'));
  useEffect(() => {
    const on = () => setState(null);
    const off = () => setState('offline');
    const failed = () => setState(navigator.onLine ? 'unreachable' : 'offline');
    const events = [['online', on], ['offline', off], ['lv:network-error', failed], ['lv:network-ok', on]];
    events.forEach(([name, fn]) => window.addEventListener(name, fn));
    return () => events.forEach(([name, fn]) => window.removeEventListener(name, fn));
  }, []);
  const offline = !!state;

  return (
    <AnimatePresence>
      {offline && (
        <motion.div
          role="status"
          initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -40, opacity: 0 }}
          className="fixed inset-x-0 top-0 z-[70] flex items-center justify-center gap-2 bg-[#1a2230] px-4 pt-[max(env(safe-area-inset-top),8px)] pb-2 text-sm text-white"
        >
          <WifiOff className="size-4 shrink-0" /> {state === 'offline' ? 'You’re offline. Links will save again once you reconnect.' : 'Can’t reach LinkVault right now. Retrying when you try again.'}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
