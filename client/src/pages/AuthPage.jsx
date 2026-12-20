import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useAnimationControls } from 'motion/react';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck, Smartphone, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import OtpInput from '../components/auth/OtpInput';
import { firebaseMessage, sendFirebaseCode } from '../lib/firebasePhone';
import Logo from '../components/ui/Logo';
import ThemeToggle from '../components/ui/ThemeToggle';
import { cn } from '../lib/utils';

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

/* ---------- showcase: what saved links look like inside LinkVault ---------- */
const SHOWCASE = [
  {
    kind: 'Video', icon: '▶', title: 'Binary search on answer, full playlist', meta: '1:48:55 · takeUforward',
    cover: 'linear-gradient(135deg,#3b0764,#be123c)', chip: 'In progress', chipColor: '#d946ef', progress: 0.45,
  },
  {
    kind: 'Problem', icon: '</>', title: 'Koko Eating Bananas', meta: 'LeetCode · Medium · binary-search',
    cover: 'linear-gradient(135deg,#4338ca,#7c3aed)', chip: 'To do', chipColor: '#5b4bef',
  },
  {
    kind: 'Job', icon: '💼', title: 'SDE Intern, Payments', meta: 'Razorpay · Apply by 24 Dec',
    cover: 'linear-gradient(135deg,#0f766e,#14b8a6)', chip: 'Done', chipColor: '#16a34a', done: true,
  },
];

function Showcase() {
  return (
    <div className="relative w-full max-w-[420px]">
      {SHOWCASE.map((c, i) => (
        <motion.div
          key={c.title}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 + i * 0.12, type: 'spring', bounce: 0.25, duration: 0.8 }}
          className="relative mb-3 flex items-center gap-3.5 rounded-[22px] bg-white/[0.08] p-3 ring-1 ring-white/15 backdrop-blur-xl"
          style={{ marginLeft: [0, 28, 8][i] }}
        >
          <div className="relative grid h-[62px] w-[92px] shrink-0 place-items-center overflow-hidden rounded-2xl text-[18px] font-bold text-white/90" style={{ background: c.cover }}>
            <span aria-hidden="true">{c.icon}</span>
            {c.progress && (
              <span className="absolute inset-x-1.5 bottom-1.5 h-1 overflow-hidden rounded-full bg-white/25">
                <span className="block h-full rounded-full bg-white" style={{ width: `${c.progress * 100}%` }} />
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold text-white">{c.title}</p>
            <p className="mt-0.5 truncate text-[12.5px] text-white/60">{c.meta}</p>
            <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: `color-mix(in srgb, ${c.chipColor} 30%, transparent)`, color: '#fff' }}>
              <span className="size-1.5 rounded-full" style={{ background: c.chipColor }} /> {c.chip}
            </span>
          </div>
          <span className={cn('mr-1 grid size-7 shrink-0 place-items-center rounded-full border-2', c.done ? 'border-transparent bg-emerald-500 text-white' : 'border-white/40')}>
            {c.done && '✓'}
          </span>
        </motion.div>
      ))}
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.6 }}
        className="absolute -top-5 -right-2 flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-[12px] font-bold text-ink shadow-xl"
      >
        <span aria-hidden="true">🔥</span> 6-day streak
      </motion.div>
    </div>
  );
}

const POINTS = [
  ['📲', 'Save from any app', 'Share from YouTube, Chrome or LinkedIn straight into your vault.'],
  ['✨', 'Sorted for you', 'AI writes a summary and picks the folder and tags.'],
  ['✅', 'Actually finish them', 'Up next, reminders and a weekly goal keep you going.'],
];

/* ---------- small pieces ---------- */
/** Input with an icon on the left. */
function WithIcon({ icon: Icon, children }) {
  return (
    <div className="relative">
      <Icon className="pointer-events-none absolute top-1/2 left-3.5 z-10 size-[18px] -translate-y-1/2 text-ink-faint" />
      {children}
    </div>
  );
}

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

function ErrorBox({ error }) {
  return (
    <AnimatePresence>
      {error && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
          <div role="alert" className="flex items-start gap-2 rounded-lg bg-danger/10 px-3 py-2.5 text-sm text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" /> {error}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Submit({ loading, children, loadingText, id }) {
  return (
    <button id={id} type="submit" className="btn btn-primary mt-1 h-[52px] w-full rounded-2xl text-[16px]" disabled={loading}>
      {loading && <Loader2 className="size-4 animate-spin" />}
      {loading ? loadingText : children}
    </button>
  );
}

function PasswordInput({ value, onChange, isNew, error, name = 'password', autoFocus }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Lock className="pointer-events-none absolute top-1/2 left-3.5 z-10 size-[18px] -translate-y-1/2 text-ink-faint" />
      <input
        name={name} type={show ? 'text' : 'password'} autoFocus={autoFocus}
        className={cn('input auth-input pr-11 pl-11', error && 'border-danger')} value={value} onChange={onChange}
        autoComplete={isNew ? 'new-password' : 'current-password'} placeholder={isNew ? 'At least 8 characters' : 'Your password'}
      />
      <button
        type="button" onClick={() => setShow((v) => !v)}
        className="absolute top-1/2 right-1.5 inline-grid size-8 -translate-y-1/2 place-items-center rounded-md text-ink-faint hover:text-ink"
        aria-label={show ? 'Hide password' : 'Show password'}
      >
        {show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
      </button>
    </div>
  );
}

function StrengthMeter({ password }) {
  const strength = useMemo(() => scorePassword(password), [password]);
  if (!password) return null;
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex flex-1 gap-1">
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className="h-1 flex-1 rounded-full bg-line transition-colors duration-300"
            style={n <= strength.score ? { background: STRENGTH_COLORS[strength.score] } : undefined} />
        ))}
      </div>
      <span className="text-[12px] text-ink-faint">{strength.label}</span>
    </div>
  );
}

/** "Resend code" with a countdown, so people don't hammer it. */
function ResendButton({ onResend, seconds = 60 }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (left <= 0) return undefined;
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return (
    <button
      type="button" disabled={left > 0}
      onClick={async () => { try { await onResend(); setLeft(seconds); } catch (err) { setLeft(err.data?.retryAfter || 0); } }}
      className="font-semibold text-cobalt disabled:font-normal disabled:text-ink-faint"
    >
      {left > 0 ? `Resend code in ${left}s` : 'Resend code'}
    </button>
  );
}

function useShake() {
  const controls = useAnimationControls();
  return [controls, () => controls.start({ x: [0, -8, 8, -5, 5, 0], transition: { duration: 0.35 } })];
}

/* ---------- step: enter the 6-digit code ---------- */
function CodeStep({ to, onSubmit, onResend, onBack, backLabel, shake, children }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function submit(value = code) {
    if (value.length !== 6) { setError('Enter all 6 digits.'); shake(); return; }
    setLoading(true); setError('');
    try { await onSubmit(value); } catch (err) { setError(err.message); setCode(''); shake(); } finally { setLoading(false); }
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate className="grid gap-4">
      <p className="text-ink-soft">We sent a 6-digit code to <strong className="text-ink">{to}</strong>.</p>
      <OtpInput value={code} onChange={setCode} onComplete={submit} disabled={loading} error={!!error} />
      {children}
      <ErrorBox error={error} />
      <Submit loading={loading} loadingText="Checking…">Continue</Submit>
      <div className="flex items-center justify-between text-[14px]">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-ink-soft hover:text-ink"><ArrowLeft className="size-4" /> {backLabel}</button>
        {onResend && <ResendButton onResend={onResend} />}
      </div>
    </form>
  );
}

/* ---------- email: log in ---------- */
function EmailLogin({ onNeedsVerify, shake }) {
  const { login } = useAuth();
  const { search } = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [wrong, setWrong] = useState(false);
  const [loading, setLoading] = useState(false);
  async function submit(e) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(form.email) || !form.password) { setError('Enter your email and password.'); shake(); return; }
    setLoading(true); setError(''); setWrong(false);
    try {
      await login(form.email.trim(), form.password);
    } catch (err) {
      if (err.data?.code === 'EMAIL_NOT_VERIFIED') { onNeedsVerify(form.email.trim().toLowerCase()); return; }
      if (err.status === 401) { setWrong(true); shake(); return; }
      setError(err.message); shake();
    } finally { setLoading(false); }
  }
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <Field label="Email">
        <WithIcon icon={Mail}>
          <input name="email" type="email" inputMode="email" className="input auth-input pl-11" autoComplete="email" placeholder="you@example.com" autoFocus
            value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </WithIcon>
      </Field>
      <Field label={<span className="flex justify-between">Password <Link to="/forgot" className="font-semibold text-cobalt">Forgot password?</Link></span>}>
        <PasswordInput value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
      </Field>
      <ErrorBox error={error} />
      <AnimatePresence>
        {wrong && (
          <motion.div
            initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden" role="alert"
          >
            <div className="rounded-2xl bg-danger/8 p-4 ring-1 ring-danger/20">
              <p className="flex items-start gap-2 text-[14px] font-semibold text-danger">
                <AlertCircle className="mt-0.5 size-4 shrink-0" /> That email and password don't match an account.
              </p>
              <p className="mt-1.5 pl-6 text-[13.5px] text-ink-soft">New here, or forgot your password?</p>
              <div className="mt-3 flex flex-wrap gap-2 pl-6">
                <Link
                  to={`/signup?${new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(search)), email: form.email.trim() })}`}
                  className="btn btn-primary btn-sm"
                >
                  Create an account
                </Link>
                <Link to={`/forgot?email=${encodeURIComponent(form.email.trim())}`} className="btn btn-quiet btn-sm">Reset password</Link>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <Submit loading={loading} loadingText="Logging in…">Log in</Submit>
    </form>
  );
}

/* ---------- email: sign up ---------- */
function EmailSignup({ onNeedsVerify, shake }) {
  const { register } = useAuth();
  const { search } = useLocation();
  const [form, setForm] = useState(() => ({ name: '', email: new URLSearchParams(search).get('email') || '', password: '' }));
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const update = (e) => { setForm({ ...form, [e.target.name]: e.target.value }); setFieldErrors((f) => ({ ...f, [e.target.name]: undefined })); };
  async function submit(e) {
    e.preventDefault();
    const fe = {};
    if (!form.name.trim()) fe.name = 'Enter your name.';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) fe.email = 'Enter a valid email address, like you@example.com.';
    if (form.password.length < 8) fe.password = 'Use at least 8 characters.';
    setFieldErrors(fe);
    if (Object.keys(fe).length) { shake(); return; }
    setLoading(true); setError('');
    try {
      const r = await register(form.name.trim(), form.email.trim(), form.password);
      onNeedsVerify(r.email);
    } catch (err) { setError(err.message); shake(); } finally { setLoading(false); }
  }
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <Field label="Name" error={fieldErrors.name}>
        <WithIcon icon={User}>
          <input name="name" className={cn('input auth-input pl-11', fieldErrors.name && 'border-danger')} value={form.name} onChange={update} autoComplete="name" placeholder="Asha Verma" autoFocus />
        </WithIcon>
      </Field>
      <Field label="Email" error={fieldErrors.email}>
        <WithIcon icon={Mail}>
          <input name="email" type="email" inputMode="email" className={cn('input auth-input pl-11', fieldErrors.email && 'border-danger')} value={form.email} onChange={update} autoComplete="email" placeholder="you@example.com" />
        </WithIcon>
      </Field>
      <Field label="Password" error={fieldErrors.password} hint={<StrengthMeter password={form.password} />}>
        <PasswordInput value={form.password} onChange={update} isNew error={fieldErrors.password} />
      </Field>
      <ErrorBox error={error} />
      <Submit loading={loading} loadingText="Creating your vault…">Create account</Submit>
    </form>
  );
}

/* ---------- phone: number → code → (new users) name ---------- */
function PhoneFlow({ options, shake, isSignup }) {
  const { saveSession } = useAuth();
  const [step, setStep] = useState('number');
  const [phone, setPhone] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [confirm, setConfirm] = useState(null); // Firebase: code → idToken
  const [ticket, setTicket] = useState(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const firebase = options.phone === 'firebase';
  const prefix = options.defaultCountry === 'IN' ? '+91' : '';

  const toE164 = (raw) => (raw.trim().startsWith('+') ? raw.trim() : `${prefix}${raw.replace(/\D/g, '')}`);

  async function send() {
    if (firebase) {
      const e164 = toE164(phone);
      setConfirm(() => null);
      const fn = await sendFirebaseCode(options.firebase, e164, 'lv-phone-send');
      setConfirm(() => fn);
      setSentTo(e164);
    } else {
      const r = await api.post('/auth/phone/start', { phone }, { auth: false });
      setSentTo(r.phone);
    }
  }

  async function submitNumber(e) {
    e.preventDefault();
    if (phone.replace(/\D/g, '').length < 8) { setError('Enter your mobile number.'); shake(); return; }
    setLoading(true); setError('');
    try { await send(); setStep('code'); } catch (err) { setError(firebase ? firebaseMessage(err) : err.message); shake(); } finally { setLoading(false); }
  }

  async function verify(code) {
    let r;
    if (firebase) {
      let idToken;
      try { idToken = await confirm(code); } catch (err) { throw new Error(firebaseMessage(err)); }
      r = await api.post('/auth/phone/firebase', { idToken }, { auth: false });
    } else {
      r = await api.post('/auth/phone/verify', { phone: sentTo, code }, { auth: false });
    }
    if (r.needsName) { setTicket(r.signupToken); setStep('name'); return; }
    saveSession(r);
  }

  async function submitName(e) {
    e.preventDefault();
    if (!name.trim()) { setError('Enter your name.'); shake(); return; }
    setLoading(true); setError('');
    try { saveSession(await api.post('/auth/phone/complete', { signupToken: ticket, name: name.trim() }, { auth: false })); } catch (err) { setError(err.message); shake(); } finally { setLoading(false); }
  }

  if (step === 'code') {
    return (
      <CodeStep
        to={sentTo} shake={shake} onSubmit={verify} onResend={send}
        onBack={() => { setStep('number'); setError(''); }} backLabel="Change number"
      >
        {options.phone === 'console' && (
          <p className="rounded-lg bg-raised px-3 py-2 text-[13px] text-ink-soft">Developer mode: the code is printed in the server terminal, not sent by SMS.</p>
        )}
      </CodeStep>
    );
  }
  if (step === 'name') {
    return (
      <form onSubmit={submitName} noValidate className="grid gap-4">
        <p className="text-ink-soft">Number confirmed. What should we call you?</p>
        <Field label="Name">
          <WithIcon icon={User}>
            <input className="input auth-input pl-11" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Asha Verma" autoFocus />
          </WithIcon>
        </Field>
        <ErrorBox error={error} />
        <Submit loading={loading} loadingText="Creating your vault…">Create account</Submit>
      </form>
    );
  }
  return (
    <form onSubmit={submitNumber} noValidate className="grid gap-4">
      <Field label="Mobile number">
        <div className="flex gap-2">
          {prefix && <span className="input auth-input grid w-auto shrink-0 place-items-center px-3.5 font-semibold text-ink-soft">🇮🇳 {prefix}</span>}
          <input
            type="tel" inputMode="tel" autoComplete="tel-national" className="input auth-input text-[16px] tracking-wide" autoFocus
            value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210"
          />
        </div>
      </Field>
      <ErrorBox error={error} />
      <Submit id="lv-phone-send" loading={loading} loadingText="Sending code…">Send code</Submit>
      <p className="text-[13px] text-ink-faint">
        {isSignup ? "We'll text you a code to confirm the number." : "We'll text you a 6-digit code. New numbers get a fresh account."}
      </p>
    </form>
  );
}

/* ---------- forgot password: email → code + new password ---------- */
function ForgotFlow({ shake }) {
  const { saveSession } = useAuth();
  const { search } = useLocation();
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState(() => new URLSearchParams(search).get('email') || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const sendCode = () => api.post('/auth/forgot-password', { email: email.trim() }, { auth: false });

  if (step === 'reset') {
    return (
      <CodeStep
        to={email} shake={shake}
        onSubmit={async (code) => {
          if (password.length < 8) throw new Error('Choose a new password with at least 8 characters first.');
          saveSession(await api.post('/auth/reset-password', { email: email.trim(), code, password }, { auth: false }));
        }}
        onResend={sendCode} onBack={() => setStep('email')} backLabel="Different email"
      >
        <Field label="New password" hint={<StrengthMeter password={password} />}>
          <PasswordInput name="newPassword" value={password} onChange={(e) => setPassword(e.target.value)} isNew />
        </Field>
        <p className="text-[13px] text-ink-faint">If an account uses this email, the code is on its way. Check spam too.</p>
      </CodeStep>
    );
  }
  return (
    <form
      noValidate className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!/^\S+@\S+\.\S+$/.test(email)) { setError('Enter the email you signed up with.'); shake(); return; }
        setLoading(true); setError('');
        try { await sendCode(); setStep('reset'); } catch (err) { setError(err.message); shake(); } finally { setLoading(false); }
      }}
    >
      <Field label="Email">
        <WithIcon icon={Mail}>
          <input type="email" inputMode="email" className="input auth-input pl-11" autoComplete="email" placeholder="you@example.com" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
        </WithIcon>
      </Field>
      <ErrorBox error={error} />
      <Submit loading={loading} loadingText="Sending code…">Send reset code</Submit>
    </form>
  );
}

/* ---------- the page ---------- */
const COPY = {
  login: { title: 'Welcome back', alt: 'New to LinkVault? ', altLink: 'Create an account', altTo: '/signup' },
  signup: { title: 'Create your vault', alt: 'Already have an account? ', altLink: 'Log in', altTo: '/login' },
  forgot: { title: 'Reset your password', alt: 'Remembered it? ', altLink: 'Log in', altTo: '/login' },
  verify: { title: 'Check your email' },
};

export default function AuthPage({ mode }) {
  const { search } = useLocation();
  const navigate = useNavigate();
  const { verifyEmail } = useAuth();
  const [options, setOptions] = useState({ phone: null });
  const [method, setMethod] = useState('email');
  const [verifyFor, setVerifyFor] = useState(null);
  const [shakeControls, shake] = useShake();

  useEffect(() => { api.get('/auth/options', { auth: false }).then(setOptions).catch(() => {}); }, []);
  useEffect(() => { setVerifyFor(null); }, [mode]);
  useEffect(() => { document.title = `${COPY[mode].title} — LinkVault`; }, [mode]);

  const step = verifyFor ? 'verify' : mode;
  const copy = COPY[step];
  const showMethods = (mode === 'login' || mode === 'signup') && !verifyFor && options.phone;

  const form = (
    <motion.div animate={shakeControls}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step + method}
          initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
        >
          <h1 className="text-[28px] leading-tight font-bold tracking-tight sm:text-[32px]">{copy.title}</h1>
          {copy.alt && (
            <p className="mt-1.5 text-[15px] text-ink-soft">
              {copy.alt}
              <Link to={`${copy.altTo}${search}`} className="font-semibold text-cobalt hover:underline">{copy.altLink}</Link>
            </p>
          )}

          {showMethods && (
            <div className="mt-6 grid grid-cols-2 gap-1 rounded-2xl bg-raised p-1.5" role="tablist" aria-label="Sign-in method">
              {[['email', 'Email', Mail], ['phone', 'Phone', Smartphone]].map(([id, label, Icon]) => (
                <button
                  key={id} type="button" role="tab" aria-selected={method === id} onClick={() => setMethod(id)}
                  className={cn(
                    'flex items-center justify-center gap-2 rounded-xl py-2.5 text-[14px] font-semibold transition-all',
                    method === id ? 'bg-surface text-ink shadow-card ring-1 ring-line/60' : 'text-ink-soft hover:text-ink',
                  )}
                >
                  <Icon className={cn('size-4', method === id && 'text-cobalt')} /> {label}
                </button>
              ))}
            </div>
          )}

          <div className={showMethods ? 'mt-6' : 'mt-7'}>
            {step === 'verify' ? (
              <CodeStep
                to={verifyFor} shake={shake}
                onSubmit={(code) => verifyEmail(verifyFor, code)}
                onResend={() => api.post('/auth/resend-code', { email: verifyFor }, { auth: false })}
                onBack={() => { setVerifyFor(null); navigate(`/signup${search}`); }} backLabel="Wrong email?"
              >
                <p className="text-[13px] text-ink-faint">Can't find it? Check spam or promotions.</p>
              </CodeStep>
            ) : mode === 'forgot' ? (
              <ForgotFlow shake={shake} />
            ) : method === 'phone' && options.phone ? (
              <PhoneFlow options={options} shake={shake} isSignup={mode === 'signup'} />
            ) : mode === 'signup' ? (
              <EmailSignup onNeedsVerify={setVerifyFor} shake={shake} />
            ) : (
              <EmailLogin onNeedsVerify={setVerifyFor} shake={shake} />
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );

  return (
    <div className="relative min-h-dvh overflow-hidden">
      {/* soft colour glows behind everything */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10">
        <div className="absolute -top-40 -left-32 size-[520px] rounded-full bg-[#6d5cff] opacity-25 blur-[120px] dark:opacity-30" />
        <div className="absolute top-1/3 -right-40 size-[480px] rounded-full bg-[#e64ac4] opacity-20 blur-[120px] dark:opacity-25" />
        <div className="absolute -bottom-48 left-1/4 size-[420px] rounded-full bg-[#ff9a5a] opacity-15 blur-[120px]" />
      </div>

      {/* phones: gradient header, then the form on a raised sheet.  desktop: story left, form card right */}
      <div className="lg:mx-auto lg:grid lg:min-h-dvh lg:max-w-6xl lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:items-center lg:gap-16 lg:px-8 lg:py-10">
        <header className="hero px-5 pt-[max(env(safe-area-inset-top),18px)] pb-16 lg:hidden">
          <div className="flex items-center justify-between">
            <Link to="/" aria-label="LinkVault home"><Logo className="text-white" /></Link>
            <ThemeToggle className="text-white hover:bg-white/15" />
          </div>
          <p className="mt-7 max-w-[17ch] text-[26px] leading-[1.15] font-bold tracking-tight">Your study links, finally sorted.</p>
          <div className="mt-4 flex flex-wrap gap-2 text-[12.5px] font-semibold">
            {['🎬 Lectures', '🧩 Problems', '💼 Jobs', '📄 Notes'].map((c) => (
              <span key={c} className="rounded-full bg-white/18 px-3 py-1 ring-1 ring-white/25 backdrop-blur">{c}</span>
            ))}
          </div>
        </header>

        <section className="hidden lg:block">
          <Link to="/" aria-label="LinkVault home"><Logo /></Link>
          <h2 className="mt-12 max-w-[16ch] text-[46px] leading-[1.05] font-bold tracking-tight">
            Save it now. <span className="bg-clip-text text-transparent" style={{ backgroundImage: 'var(--grad-brand)' }}>Actually finish it</span> later.
          </h2>
          <ul className="mt-8 grid max-w-md gap-4">
            {POINTS.map(([icon, title, text]) => (
              <li key={title} className="flex gap-3.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-surface text-[19px] shadow-card ring-1 ring-line/70">{icon}</span>
                <span>
                  <span className="block text-[15px] font-bold">{title}</span>
                  <span className="block text-[14px] text-ink-soft">{text}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="hero mt-10 max-w-[480px] rounded-[30px] p-7 pt-9 shadow-lift">
            <Showcase />
          </div>
        </section>

        <section className="relative">
          <div className="absolute top-0 right-0 hidden lg:block"><ThemeToggle /></div>
          <main className="relative -mt-9 min-h-[72dvh] rounded-t-[32px] bg-canvas px-5 pt-8 pb-10 shadow-[0_-20px_40px_-20px_rgb(40_20_120/0.35)] lg:mx-auto lg:mt-12 lg:min-h-0 lg:max-w-[440px] lg:rounded-[32px] lg:bg-surface/90 lg:p-9 lg:shadow-lift lg:ring-1 lg:ring-line/70 lg:backdrop-blur-xl">
            {form}
            <div className="lg:hidden"><Trust /></div>
          </main>
          <div className="mx-auto hidden max-w-[440px] lg:block"><Trust /></div>
        </section>
      </div>
    </div>
  );
}

function Trust() {
  return (
    <p className="mt-7 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[12.5px] text-ink-faint">
      <span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-4 text-ok" /> Your links stay private</span>
      <span>Free</span>
      <span>No ads</span>
    </p>
  );
}
