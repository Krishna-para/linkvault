import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useAnimationControls } from 'motion/react';
import { AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Logo from '../components/ui/Logo';
import ThemeToggle from '../components/ui/ThemeToggle';
import { cn, folderColor } from '../lib/utils';

/* ---------- password strength ---------- */
function scorePassword(pw) {
  if (!pw) return { score: 0, label: '' };
  if (pw.length < 8) return { score: 1, label: 'Too short: use at least 8 characters' };
  let score = 1;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++;
  const labels = ['', 'Too short', 'Weak: add length, capitals or symbols', 'Good', 'Strong'];
  return { score, label: labels[score] };
}
const STRENGTH_COLORS = ['', 'var(--danger)', '#e0a21b', '#3a9bdc', 'var(--ok)'];

/* ---------- left panel: a slowly turning stack of catalog cards ---------- */
const PANEL_CARDS = [
  { title: 'System Design Primer', host: 'github.com', folder: 'Interview', color: 'amber', tags: ['system-design'] },
  { title: 'Grokking Dynamic Programming patterns', host: 'designgurus.io', folder: 'DSA practice', color: 'rose', tags: ['dp', 'patterns'] },
  { title: 'Express.js — Error handling', host: 'expressjs.com', folder: 'Backend', color: 'teal', tags: ['node'] },
];

function CardStack() {
  return (
    <div className="relative h-[340px] w-full max-w-[380px]">
      {PANEL_CARDS.map((c, i) => (
        <motion.div
          key={c.title}
          className="absolute inset-x-0 pt-[20px]"
          style={{ top: i * 100, zIndex: i }}
          initial={{ opacity: 0, y: 30, rotate: 0 }}
          animate={{ opacity: 1, y: 0, rotate: [-2.5, 1.5, -1][i] }}
          transition={{ delay: 0.15 + i * 0.12, type: 'spring', bounce: 0.3, duration: 0.8 }}
        >
          <div className="absolute top-0 left-4 flex h-[21px] items-center gap-1.5 rounded-t-md bg-[#232d3b] px-2.5 text-[11px] font-semibold text-[#b2bccb]">
            <span className="size-2 rounded-full" style={{ background: folderColor(c.color) }} />
            {c.folder}
          </div>
          <div
            className="rounded-xl bg-[#232d3b] px-4 py-3.5 shadow-[0_20px_40px_-20px_rgb(0_0_0/0.6)]"
            style={{ boxShadow: `inset 0 3px 0 ${folderColor(c.color)}, 0 20px 40px -20px rgb(0 0 0 / 0.6)` }}
          >
            <div className="text-[12px] text-[#7f8a9b]">{c.host}</div>
            <div className="mt-1 font-display text-[16px] font-semibold text-white">{c.title}</div>
            <div className="mt-2 flex gap-1.5">
              {c.tags.map((t) => <span key={t} className="rounded-md bg-white/8 px-2 py-0.5 text-[11px] text-[#b2bccb]">#{t}</span>)}
            </div>
          </div>
        </motion.div>
      ))}
    </div>
  );
}

/* ---------- form field ---------- */
function Field({ label, error, children, hint }) {
  return (
    <label className="grid gap-1.5">
      <span className="text-sm font-medium text-ink-soft">{label}</span>
      {children}
      {hint}
      {error && <span className="text-[13px] text-danger">{error}</span>}
    </label>
  );
}

export default function AuthPage({ mode }) {
  const isSignup = mode === 'signup';
  const { search } = useLocation();
  const { login, register } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const shake = useAnimationControls();

  const strength = useMemo(() => scorePassword(form.password), [form.password]);
  const update = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setFieldErrors((fe) => ({ ...fe, [e.target.name]: undefined }));
  };

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    const fe = {};
    if (isSignup && !form.name.trim()) fe.name = 'Enter your name.';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) fe.email = 'Enter a valid email address, like you@example.com.';
    if (isSignup && form.password.length < 8) fe.password = 'Use at least 8 characters.';
    if (!isSignup && !form.password) fe.password = 'Enter your password.';
    setFieldErrors(fe);
    if (Object.keys(fe).length) {
      shake.start({ x: [0, -8, 8, -5, 5, 0], transition: { duration: 0.35 } });
      return;
    }

    setLoading(true);
    try {
      if (isSignup) await register(form.name.trim(), form.email.trim(), form.password);
      else await login(form.email.trim(), form.password);
    } catch (err) {
      setError(err.message);
      shake.start({ x: [0, -8, 8, -5, 5, 0], transition: { duration: 0.35 } });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* Left: brand panel (desktop only) */}
      <aside className="relative hidden overflow-hidden bg-[#1a2230] p-12 text-white lg:flex lg:flex-col dark:bg-[#0f141b]">
        <Link to="/" aria-label="LinkVault home"><Logo className="text-white" /></Link>
        <div className="flex flex-1 flex-col justify-center">
          <CardStack />
          <h2 className="mt-14 max-w-[18ch] text-[34px] leading-[1.1] font-bold tracking-tight">
            Your links, filed like a library catalog.
          </h2>
          <p className="mt-4 max-w-[40ch] leading-relaxed text-[#b2bccb]">
            Folders with colour tabs, tags that cut across them, and search that reads your notes.
          </p>
        </div>
      </aside>

      {/* Right: form */}
      <main className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link to="/" className="lg:invisible" aria-label="LinkVault home"><Logo /></Link>
          <ThemeToggle />
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <motion.div animate={shake} className="w-full max-w-[400px]">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={mode}
                initial={{ opacity: 0, x: isSignup ? 24 : -24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: isSignup ? -24 : 24 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
              >
                <h1 className="text-[32px] leading-tight font-bold tracking-tight">
                  {isSignup ? 'Create your vault' : 'Welcome back'}
                </h1>
                <p className="mt-2 text-ink-soft">
                  {isSignup ? 'Already have an account? ' : 'New to LinkVault? '}
                  <Link to={`${isSignup ? '/login' : '/signup'}${search}`} className="font-semibold text-cobalt hover:underline">
                    {isSignup ? 'Log in' : 'Create an account'}
                  </Link>
                </p>

                <form onSubmit={onSubmit} noValidate className="mt-8 grid gap-4">
                  {isSignup && (
                    <Field label="Name" error={fieldErrors.name}>
                      <input
                        name="name" className={cn('input', fieldErrors.name && 'border-danger')} value={form.name}
                        onChange={update} autoComplete="name" placeholder="Asha Verma" autoFocus
                      />
                    </Field>
                  )}

                  <Field label="Email" error={fieldErrors.email}>
                    <input
                      name="email" type="email" inputMode="email" className={cn('input', fieldErrors.email && 'border-danger')}
                      value={form.email} onChange={update} autoComplete="email" placeholder="you@example.com" autoFocus={!isSignup}
                    />
                  </Field>

                  <Field
                    label="Password"
                    error={fieldErrors.password}
                    hint={isSignup && form.password && (
                      <div className="flex items-center gap-2.5">
                        <div className="flex flex-1 gap-1">
                          {[1, 2, 3, 4].map((n) => (
                            <span
                              key={n}
                              className="h-1 flex-1 rounded-full bg-line transition-colors duration-300"
                              style={n <= strength.score ? { background: STRENGTH_COLORS[strength.score] } : undefined}
                            />
                          ))}
                        </div>
                        <span className="text-[12px] text-ink-faint">{strength.label}</span>
                      </div>
                    )}
                  >
                    <div className="relative">
                      <input
                        name="password" type={showPassword ? 'text' : 'password'}
                        className={cn('input pr-11', fieldErrors.password && 'border-danger')}
                        value={form.password} onChange={update}
                        autoComplete={isSignup ? 'new-password' : 'current-password'}
                        placeholder={isSignup ? 'At least 8 characters' : 'Your password'}
                      />
                      <button
                        type="button" onClick={() => setShowPassword((s) => !s)}
                        className="absolute top-1/2 right-1.5 inline-grid size-8 -translate-y-1/2 place-items-center rounded-md text-ink-faint hover:text-ink"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
                      </button>
                    </div>
                  </Field>

                  <AnimatePresence>
                    {error && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div role="alert" className="flex items-start gap-2 rounded-lg bg-danger/10 px-3 py-2.5 text-sm text-danger">
                          <AlertCircle className="mt-0.5 size-4 shrink-0" /> {error}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <button type="submit" className="btn btn-primary mt-2 w-full py-3 text-[15px]" disabled={loading}>
                    {loading && <Loader2 className="size-4 animate-spin" />}
                    {loading ? (isSignup ? 'Creating your vault…' : 'Logging in…') : isSignup ? 'Create account' : 'Log in'}
                  </button>
                </form>

                {isSignup && (
                  <p className="mt-6 text-[13px] leading-relaxed text-ink-faint">
                    Your links are private. Only folders you choose to make public can be seen by others.
                  </p>
                )}
              </motion.div>
            </AnimatePresence>
          </motion.div>
        </div>
      </main>
    </div>
  );
}
