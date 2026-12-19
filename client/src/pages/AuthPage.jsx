import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useAnimationControls } from 'motion/react';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Loader2, Mail, Smartphone } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import OtpInput from '../components/auth/OtpInput';
import { firebaseMessage, sendFirebaseCode } from '../lib/firebasePhone';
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
          <div className="absolute top-0 left-4 flex h-[21px] items-center gap-1.5 rounded-t-md bg-white/20 px-2.5 text-[11px] font-semibold text-white backdrop-blur-md">
            <span className="size-2 rounded-full" style={{ background: folderColor(c.color) }} />
            {c.folder}
          </div>
          <div
            className="rounded-2xl bg-white/15 px-4 py-3.5 ring-1 ring-white/25 backdrop-blur-md"
            style={{ boxShadow: `inset 0 3px 0 ${folderColor(c.color)}, 0 20px 40px -20px rgb(0 0 0 / 0.35)` }}
          >
            <div className="text-[12px] text-white/70">{c.host}</div>
            <div className="mt-1 font-display text-[16px] font-semibold text-white">{c.title}</div>
            <div className="mt-2 flex gap-1.5">
              {c.tags.map((t) => <span key={t} className="rounded-md bg-white/15 px-2 py-0.5 text-[11px] text-white/90">#{t}</span>)}
            </div>
          </div>
        </motion.div>
      ))}
    </div>
  );
}

/* ---------- small pieces ---------- */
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
    <button id={id} type="submit" className="btn btn-primary mt-2 w-full py-3 text-[15px]" disabled={loading}>
      {loading && <Loader2 className="size-4 animate-spin" />}
      {loading ? loadingText : children}
    </button>
  );
}

function PasswordInput({ value, onChange, isNew, error, name = 'password', autoFocus }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        name={name} type={show ? 'text' : 'password'} autoFocus={autoFocus}
        className={cn('input pr-11', error && 'border-danger')} value={value} onChange={onChange}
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
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function submit(e) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(form.email) || !form.password) { setError('Enter your email and password.'); shake(); return; }
    setLoading(true); setError('');
    try {
      await login(form.email.trim(), form.password);
    } catch (err) {
      if (err.data?.code === 'EMAIL_NOT_VERIFIED') { onNeedsVerify(form.email.trim().toLowerCase()); return; }
      setError(err.message); shake();
    } finally { setLoading(false); }
  }
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <Field label="Email">
        <input name="email" type="email" inputMode="email" className="input" autoComplete="email" placeholder="you@example.com" autoFocus
          value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      </Field>
      <Field label={<span className="flex justify-between">Password <Link to="/forgot" className="font-semibold text-cobalt">Forgot password?</Link></span>}>
        <PasswordInput value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
      </Field>
      <ErrorBox error={error} />
      <Submit loading={loading} loadingText="Logging in…">Log in</Submit>
    </form>
  );
}

/* ---------- email: sign up ---------- */
function EmailSignup({ onNeedsVerify, shake }) {
  const { register } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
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
        <input name="name" className={cn('input', fieldErrors.name && 'border-danger')} value={form.name} onChange={update} autoComplete="name" placeholder="Asha Verma" autoFocus />
      </Field>
      <Field label="Email" error={fieldErrors.email}>
        <input name="email" type="email" inputMode="email" className={cn('input', fieldErrors.email && 'border-danger')} value={form.email} onChange={update} autoComplete="email" placeholder="you@example.com" />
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
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Asha Verma" autoFocus />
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
          {prefix && <span className="input grid w-auto shrink-0 place-items-center px-3 text-ink-soft">🇮🇳 {prefix}</span>}
          <input
            type="tel" inputMode="tel" autoComplete="tel-national" className="input" autoFocus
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
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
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
        <input type="email" inputMode="email" className="input" autoComplete="email" placeholder="you@example.com" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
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

  const step = verifyFor ? 'verify' : mode;
  const copy = COPY[step];
  const showMethods = (mode === 'login' || mode === 'signup') && !verifyFor && options.phone;

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="hero hidden p-12 lg:flex lg:flex-col">
        <Link to="/" aria-label="LinkVault home"><Logo className="text-white" /></Link>
        <div className="flex flex-1 flex-col justify-center">
          <CardStack />
          <h2 className="mt-14 max-w-[18ch] text-[34px] leading-[1.1] font-bold tracking-tight">Your links, filed like a library catalog.</h2>
          <p className="mt-4 max-w-[40ch] leading-relaxed text-white/80">Folders with colour tabs, tags that cut across them, and search that reads your notes.</p>
        </div>
      </aside>

      <main className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link to="/" className="lg:invisible" aria-label="LinkVault home"><Logo /></Link>
          <ThemeToggle />
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <motion.div animate={shakeControls} className="w-full max-w-[400px]">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={step + method}
                initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
              >
                <h1 className="text-[32px] leading-tight font-bold tracking-tight">{copy.title}</h1>
                {copy.alt && (
                  <p className="mt-2 text-ink-soft">
                    {copy.alt}
                    <Link to={`${copy.altTo}${search}`} className="font-semibold text-cobalt hover:underline">{copy.altLink}</Link>
                  </p>
                )}

                {showMethods && (
                  <div className="mt-7 grid grid-cols-2 gap-1 rounded-2xl bg-raised p-1" role="tablist" aria-label="Sign-in method">
                    {[['email', 'Email', Mail], ['phone', 'Phone', Smartphone]].map(([id, label, Icon]) => (
                      <button
                        key={id} type="button" role="tab" aria-selected={method === id} onClick={() => setMethod(id)}
                        className={cn('flex items-center justify-center gap-2 rounded-xl py-2.5 text-[14px] font-semibold', method === id ? 'bg-surface text-ink shadow-card' : 'text-ink-soft')}
                      >
                        <Icon className="size-4" /> {label}
                      </button>
                    ))}
                  </div>
                )}

                <div className={showMethods ? 'mt-6' : 'mt-8'}>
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

                {mode === 'signup' && !verifyFor && (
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
