import { useEffect, useState } from 'react';

/** Register the service worker (production builds only — it would fight Vite's dev server). */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => console.warn('Service worker failed', err));
  });
}

/* Chrome fires "beforeinstallprompt" once, possibly before React mounts — so catch it here. */
let deferredPrompt = null;
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // we show our own button instead of Chrome's mini bar
    deferredPrompt = e;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    localStorage.setItem('lv_installed', '1');
    notify();
  });
}

export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

export const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/**
 * { canInstall, install(), installed, needsIOSSteps }
 * - canInstall: Chrome/Edge/Android offered installation
 * - needsIOSSteps: iPhone/iPad — Safari has no install button, the user adds it from the Share sheet
 */
export function usePwaInstall() {
  const [, force] = useState(0);
  useEffect(() => {
    const fn = () => force((n) => n + 1);
    listeners.add(fn);
    return () => listeners.delete(fn);
  }, []);

  const installed = isStandalone();
  return {
    installed,
    canInstall: !!deferredPrompt && !installed,
    needsIOSSteps: isIOS() && !installed,
    async install() {
      if (!deferredPrompt) return false;
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      deferredPrompt = null;
      notify();
      return outcome === 'accepted';
    },
  };
}

/** Pull the first URL out of whatever another app shared (Android often puts it inside "text"). */
export function extractSharedUrl({ url, text, title }) {
  for (const value of [url, text, title]) {
    if (!value) continue;
    const match = value.match(/https?:\/\/[^\s"'<>]+/i) || value.match(/\bwww\.[^\s"'<>]+/i);
    if (match) return match[0].replace(/[.,;:!?)\]]+$/, '');
  }
  return '';
}
