import { useNavigate } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

/** Shown inside a demo account: what it is, and the way to a real one. */
export default function DemoBanner({ className = '' }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user?.isDemo) return null;
  return (
    <div className={`flex items-center gap-3 rounded-2xl px-4 py-2.5 text-[13.5px] text-white shadow-card ${className}`} style={{ background: 'var(--grad-brand)' }}>
      <Sparkles className="size-4 shrink-0" />
      <p className="min-w-0 flex-1">
        <strong>You're trying the demo.</strong>{' '}
        <span className="text-white/85 max-sm:hidden">Play with anything. It's yours alone and disappears in 24 hours.</span>
        <span className="text-white/85 sm:hidden">Deleted in 24h.</span>
      </p>
      <button
        type="button" onClick={async () => { await logout(); navigate('/signup'); }}
        className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-[13px] font-bold text-[#3b2bd6] hover:bg-white/90"
      >
        Make my own
      </button>
    </div>
  );
}
