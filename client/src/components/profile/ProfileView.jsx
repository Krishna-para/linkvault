import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BadgeCheck, Check, Crown, Download, Eye, Globe, KeyRound, LogOut, Mail, Monitor, Moon, Pencil, Phone, Sun, Trash2, X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { timeZone } from '../../lib/remind';
import { cn, folderColor, plural } from '../../lib/utils';
import ChangePasswordDialog from '../auth/ChangePasswordDialog';
import Modal from '../ui/Modal';
import BottomSheet from '../mobile/BottomSheet';
import { Group, Row, ToolsGroups } from '../mobile/SettingsParts';

const card = 'rounded-[24px] bg-surface shadow-card ring-1 ring-line/70';

/** Your name, editable in place. */
function NameEditor({ user }) {
  const { updateUser } = useAuth();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.name);
  async function save(e) {
    e.preventDefault();
    if (!name.trim() || name.trim() === user.name) { setEditing(false); return; }
    try {
      const r = await api.patch('/auth/me', { name: name.trim() });
      updateUser(r.user);
      toast('Name updated', 'success');
      setEditing(false);
    } catch (err) { toast(err.message, 'error'); }
  }
  if (!editing) {
    return (
      <button type="button" onClick={() => { setName(user.name); setEditing(true); }} className="group inline-flex max-w-full items-center gap-2 text-left" aria-label="Edit your name">
        <span className="truncate text-[26px] leading-tight font-bold tracking-tight sm:text-[30px]">{user.name}</span>
        <Pencil className="size-4 shrink-0 text-white/70 group-hover:text-white" />
      </button>
    );
  }
  return (
    <form onSubmit={save} className="flex items-center gap-2">
      <input
        value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoFocus aria-label="Your name"
        className="min-w-0 flex-1 rounded-xl bg-white/20 px-3 py-1.5 text-[20px] font-bold text-white ring-1 ring-white/40 outline-none placeholder:text-white/60 focus:ring-2 focus:ring-white"
      />
      <button type="submit" className="grid size-9 place-items-center rounded-full bg-white text-cobalt" aria-label="Save name"><Check className="size-5" /></button>
      <button type="button" onClick={() => setEditing(false)} className="grid size-9 place-items-center rounded-full bg-white/20" aria-label="Cancel"><X className="size-5" /></button>
    </form>
  );
}

function Stat({ value, label, accent }) {
  return (
    <div className={cn(card, 'px-4 py-3.5')}>
      <p className={cn('font-display text-[26px] leading-none font-bold tabular-nums', accent)}>{value}</p>
      <p className="mt-1.5 text-[12.5px] text-ink-faint">{label}</p>
    </div>
  );
}

/** Delete your account: type DELETE (and your password if you have one). */
function DeleteAccount({ open, onClose, user, isMobile }) {
  const { forget } = useAuth();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await api.del('/auth/me', { confirm, password: password || undefined });
      forget();
      navigate('/', { replace: true });
    } catch (err) { setError(err.message); setBusy(false); }
  }
  const body = (
    <form onSubmit={submit} className="grid gap-4">
      <p className="text-[15px] text-ink-soft">
        All your links, folders, tags and shared lists will be removed for good. Download a backup first from Export if you want to keep them.
      </p>
      {user.hasPassword && (
        <label className="grid gap-1.5">
          <span className="text-sm font-medium text-ink-soft">Your password</span>
          <input type="password" className="input" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
      )}
      <label className="grid gap-1.5">
        <span className="text-sm font-medium text-ink-soft">Type <strong className="text-ink">DELETE</strong> to confirm</span>
        <input className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoCapitalize="characters" />
      </label>
      {error && <p className="text-[13px] text-danger" role="alert">{error}</p>}
      <button type="submit" disabled={confirm !== 'DELETE' || busy} className="btn bg-danger py-3 text-white hover:bg-danger/90">
        <Trash2 className="size-4" /> Delete my account
      </button>
    </form>
  );
  if (isMobile) {
    return (
      <BottomSheet open={open} onClose={onClose} label="Delete account">
        <div className="px-5 pb-4"><p className="pt-1 pb-3 text-[18px] font-bold">Delete your account?</p>{open && body}</div>
      </BottomSheet>
    );
  }
  return <Modal open={open} onClose={onClose} title="Delete your account?" width="max-w-md">{open && body}</Modal>;
}

/**
 * Your profile: who you are, how you're doing, what you've shared, and account settings.
 * On phones it also holds the lists and tools that live in the sidebar on desktop.
 */
export default function ProfileView({ folders, stats, isMobile, tools, onLogout, onOpenFolder }) {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const [progress, setProgress] = useState(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    api.get(`/links/progress?tz=${encodeURIComponent(timeZone())}`).then(setProgress).catch(() => {});
  }, []);

  if (!user) return null;
  const shared = folders.filter((f) => f.isPublic);
  const joined = new Date(user.createdAt).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const themes = [['light', 'Light', Sun], ['dark', 'Dark', Moon], ['system', 'Auto', Monitor]];

  return (
    <div className={cn('pb-10', !isMobile && 'mx-auto max-w-[920px]')}>
      {/* header */}
      <section className="hero relative rounded-[28px] p-6 shadow-lift sm:p-8">
        <div className={cn('flex gap-5', isMobile ? 'flex-col' : 'items-center')}>
          <span className="grid size-20 shrink-0 place-items-center rounded-full bg-white/20 p-1 ring-2 ring-white/50 sm:size-24">
            <span className="grid size-full place-items-center rounded-full bg-white font-display text-[34px] font-bold text-cobalt sm:text-[40px]">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
          </span>
          <div className="min-w-0 flex-1">
            <NameEditor user={user} />
            <div className="mt-2 flex flex-wrap gap-2 text-[13px]">
              {user.email && !user.isDemo && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 ring-1 ring-white/25">
                  <Mail className="size-3.5" /> {user.email}
                  {user.emailVerified && <BadgeCheck className="size-4 text-emerald-300" aria-label="Confirmed" />}
                </span>
              )}
              {user.phone && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 ring-1 ring-white/25">
                  <Phone className="size-3.5" /> {user.phone} <BadgeCheck className="size-4 text-emerald-300" aria-label="Confirmed" />
                </span>
              )}
              {user.role === 'admin' && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-300 px-3 py-1 font-bold text-amber-950"><Crown className="size-3.5" /> Admin</span>
              )}
            </div>
            <p className="mt-2.5 text-[13px] text-white/75">Member since {joined}</p>
          </div>
          <button
            type="button" onClick={onLogout}
            className={cn('btn shrink-0 bg-white/15 text-white ring-1 ring-white/30 hover:bg-white/25', isMobile ? 'absolute top-5 right-5 btn-sm' : 'self-start')}
          >
            <LogOut className="size-4" /> Log out
          </button>
        </div>
      </section>

      {/* numbers */}
      <section className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat value={stats.total} label="links saved" accent="text-cobalt" />
        <Stat value={progress?.done ?? '–'} label="finished" accent="text-ok" />
        <Stat value={progress ? `🔥 ${progress.streak}` : '–'} label={`day streak · best ${progress?.bestStreak ?? 0}`} />
        <Stat value={shared.length} label={shared.length === 1 ? 'list shared' : 'lists shared'} accent="text-[#d946ef]" />
      </section>

      <div className={cn(!isMobile && 'mt-2 grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-6')}>
        <div>
          {/* shared lists */}
          <section className="mt-6">
            <div className="mb-2 flex items-baseline justify-between px-1">
              <h2 className="text-[13px] font-semibold text-ink-faint">Lists you've shared</h2>
              <Link to="/explore" className="text-[13px] font-semibold text-cobalt">Explore</Link>
            </div>
            {shared.length ? (
              <ul className={cn(card, 'divide-y divide-line overflow-hidden')}>
                {shared.map((f) => (
                  <li key={f.id} className="flex items-center gap-3 px-4 py-3">
                    <button type="button" onClick={() => onOpenFolder(f.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl text-[19px]" style={{ background: `linear-gradient(145deg, ${folderColor(f.color)}, color-mix(in srgb, ${folderColor(f.color)} 70%, #3b0764))` }}>
                        {f.emoji || '📁'}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-semibold">{f.name}</span>
                        <span className="flex items-center gap-2.5 text-[12.5px] text-ink-faint">
                          {f.isListed ? <span className="font-semibold text-ok">On Explore</span> : <span>Link only</span>}
                          <span className="inline-flex items-center gap-1"><Eye className="size-3.5" />{f.viewCount}</span>
                          <span className="inline-flex items-center gap-1"><Download className="size-3.5" />{f.copyCount}</span>
                        </span>
                      </span>
                    </button>
                    <a href={f.publicUrl} target="_blank" rel="noopener noreferrer" className="grid size-9 place-items-center rounded-full text-ink-soft hover:bg-raised" aria-label={`Open the public page of ${f.name}`}>
                      <Globe className="size-[18px]" />
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={cn(card, 'px-4 py-5 text-[14px] text-ink-soft')}>
                Nothing shared yet. Open a folder and tap <strong>Share</strong> to give friends a link or put it on Explore.
              </p>
            )}
          </section>

          {isMobile && tools && <ToolsGroups {...tools} />}
        </div>

        <div>
          <section className="mt-6">
            <h2 className="mb-2 px-1 text-[13px] font-semibold text-ink-faint">Appearance</h2>
            <div className={cn(card, 'grid grid-cols-3 gap-1 p-1')} role="radiogroup" aria-label="Theme">
              {themes.map(([id, label, Icon]) => (
                <button
                  key={id} type="button" role="radio" aria-checked={theme === id} onClick={() => setTheme(id)}
                  className={cn('flex items-center justify-center gap-1.5 rounded-[18px] py-2.5 text-[14px] font-semibold', theme === id ? 'bg-cobalt text-white' : 'text-ink-soft hover:bg-raised')}
                >
                  <Icon className="size-4" /> {label}
                </button>
              ))}
            </div>
          </section>

          <Group title="Account">
            {!user.isDemo && (
              <Row icon={KeyRound} color="#7c3aed" onClick={() => setPwOpen(true)}>{user.hasPassword ? 'Change password' : 'Set a password'}</Row>
            )}
            {user.role === 'admin' && (
              <Link to="/admin" className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left hover:bg-raised">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300"><Crown className="size-[18px]" /></span>
                <span className="flex-1 text-[16px] font-medium">Admin panel</span>
              </Link>
            )}
            <Row icon={LogOut} color="#e11d48" danger onClick={onLogout}>Log out</Row>
          </Group>

          <section className="mt-6">
            <h2 className="mb-2 px-1 text-[13px] font-semibold text-ink-faint">Danger zone</h2>
            <div className={cn(card, 'flex items-center gap-3 px-4 py-3.5 ring-danger/25')}>
              <p className="flex-1 text-[14px] text-ink-soft">Delete your account and everything in it.</p>
              <button type="button" onClick={() => setDeleteOpen(true)} className="btn btn-sm shrink-0 bg-danger/10 text-danger hover:bg-danger/15">
                <Trash2 className="size-4" /> Delete
              </button>
            </div>
          </section>
        </div>
      </div>

      <ChangePasswordDialog open={pwOpen} onClose={() => setPwOpen(false)} hasPassword={user.hasPassword !== false} isMobile={isMobile} toast={toast} />
      <DeleteAccount open={deleteOpen} onClose={() => setDeleteOpen(false)} user={user} isMobile={isMobile} />
    </div>
  );
}
