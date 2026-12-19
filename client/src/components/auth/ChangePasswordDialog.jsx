import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import Modal from '../ui/Modal';
import BottomSheet from '../mobile/BottomSheet';
import { api } from '../../lib/api';

/** Change (or, for phone accounts, set) a password while signed in. */
function Form({ hasPassword, onDone, toast }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function submit(e) {
    e.preventDefault();
    if (next.length < 8) { setError('Use at least 8 characters.'); return; }
    setLoading(true); setError('');
    try {
      await api.post('/auth/change-password', { currentPassword: current || undefined, newPassword: next });
      toast(hasPassword ? 'Password changed' : 'Password set', 'success');
      onDone();
    } catch (err) { setError(err.message); } finally { setLoading(false); }
  }
  return (
    <form onSubmit={submit} className="grid gap-4">
      {hasPassword && (
        <label className="grid gap-1.5">
          <span className="text-sm font-medium text-ink-soft">Current password</span>
          <input type="password" className="input" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} autoFocus />
        </label>
      )}
      <label className="grid gap-1.5">
        <span className="text-sm font-medium text-ink-soft">New password</span>
        <input type="password" className="input" autoComplete="new-password" placeholder="At least 8 characters" value={next} onChange={(e) => setNext(e.target.value)} autoFocus={!hasPassword} />
      </label>
      {error && <p className="text-[13px] text-danger" role="alert">{error}</p>}
      <button type="submit" className="btn btn-primary py-3" disabled={loading}>
        {loading && <Loader2 className="size-4 animate-spin" />} {hasPassword ? 'Change password' : 'Set password'}
      </button>
    </form>
  );
}

export default function ChangePasswordDialog({ open, onClose, hasPassword, isMobile, toast }) {
  const title = hasPassword ? 'Change password' : 'Set a password';
  if (isMobile) {
    return (
      <BottomSheet open={open} onClose={onClose} label={title}>
        <div className="px-5 pb-4">
          <p className="pt-1 pb-4 text-[18px] font-bold">{title}</p>
          {open && <Form hasPassword={hasPassword} onDone={onClose} toast={toast} />}
        </div>
      </BottomSheet>
    );
  }
  return (
    <Modal open={open} onClose={onClose} title={title} width="max-w-sm">
      {open && <Form hasPassword={hasPassword} onDone={onClose} toast={toast} />}
    </Modal>
  );
}
