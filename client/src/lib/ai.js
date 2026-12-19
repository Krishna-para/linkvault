import { useEffect, useState } from 'react';
import { api } from './api';

let statusPromise = null;
let enabledCache = null;

/** Is AI switched on (a Gemini key on the server)? Asked once per page load. */
export function useAiEnabled() {
  const [enabled, setEnabled] = useState(enabledCache ?? false);
  useEffect(() => {
    if (enabledCache !== null) return undefined;
    let alive = true;
    statusPromise ||= api.get('/ai/status').then((r) => r.enabled).catch(() => false);
    statusPromise.then((v) => { enabledCache = v; if (alive) setEnabled(v); });
    return () => { alive = false; };
  }, []);
  return enabled;
}

/** Ask AI for a summary, tags and folder once the link has a preview. */
export function useAiSuggest(url, ready) {
  const enabled = useAiEnabled();
  const [state, setState] = useState({ status: 'idle' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled || !ready || !url) { setState({ status: 'idle' }); return undefined; }
    let cancelled = false;
    setState({ status: 'loading' });
    api.post('/ai/suggest', { url })
      .then((data) => !cancelled && setState({ status: 'done', data }))
      .catch((err) => !cancelled && setState({ status: 'error', error: err.message }));
    return () => { cancelled = true; };
  }, [enabled, ready, url, attempt]);
  return { ...state, retry: () => setAttempt((n) => n + 1) };
}
