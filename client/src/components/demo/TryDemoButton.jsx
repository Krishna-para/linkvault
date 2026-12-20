import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

/** One click into a private demo account full of sample links. */
export default function TryDemoButton({ className = 'btn btn-quiet', children = 'Try the demo' }) {
  const { startDemo } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  async function go() {
    setLoading(true);
    try {
      await startDemo();
      navigate('/app', { replace: true });
    } catch (err) {
      toast(err.message, 'error');
      setLoading(false);
    }
  }
  return (
    <button type="button" onClick={go} disabled={loading} className={className}>
      {loading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
      {loading ? 'Opening the demo…' : children}
    </button>
  );
}
