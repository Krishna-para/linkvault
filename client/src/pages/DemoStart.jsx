import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Logo from '../components/ui/Logo';

/**
 * linkvault…/demo — the link for a portfolio or resume: opens a private demo account in one click.
 * Someone already signed in just goes to their vault (we never log them out).
 */
export default function DemoStart() {
  const { user, startDemo } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const started = useRef(false);

  useEffect(() => {
    if (user || started.current) return;
    started.current = true;
    startDemo().then(() => navigate('/app', { replace: true })).catch((err) => setError(err.message));
  }, [user, startDemo, navigate]);

  if (user && !started.current) return <Navigate to="/app" replace />;
  return (
    <div className="hero grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <Logo className="justify-center text-white" />
        {error ? (
          <>
            <p className="mt-8 text-[17px]">{error}</p>
            <Link to="/signup" className="btn mt-6 bg-white text-ink">Make a free account instead</Link>
          </>
        ) : (
          <>
            <Loader2 className="mx-auto mt-10 size-8 animate-spin" />
            <p className="mt-4 text-[17px] font-semibold">Setting up your demo vault…</p>
            <p className="mt-1 text-[14px] text-white/75">Sample links, folders and a streak, just for you. The first open can take up to a minute while the server wakes up.</p>
          </>
        )}
      </div>
    </div>
  );
}
