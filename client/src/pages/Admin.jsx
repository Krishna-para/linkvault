import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  ArrowLeft, Ban, Crown, ExternalLink, MoreVertical, Search, ShieldCheck, Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import useDebounce from '../hooks/useDebounce';
import Logo from '../components/ui/Logo';
import ThemeToggle from '../components/ui/ThemeToggle';
import Modal from '../components/ui/Modal';
import { cn, plural, timeAgo } from '../lib/utils';

const card = 'rounded-[22px] bg-surface p-5 shadow-card ring-1 ring-line/70';

function Stat({ label, value, sub, color = 'text-ink' }) {
  return (
    <div className={card}>
      <p className="text-[13px] text-ink-faint">{label}</p>
      <p className={cn('mt-1 font-display text-[30px] leading-none font-bold tabular-nums', color)}>{value}</p>
      {sub && <p className="mt-2 text-[12.5px] text-ink-soft">{sub}</p>}
    </div>
  );
}

/** 30 days of sign-ups and saved links as two rows of bars. */
function DailyBars({ daily }) {
  const rows = [['signups', 'New accounts', 'bg-cobalt'], ['links', 'Links saved', 'bg-[#e64ac4]']];
  return (
    <div className={cn(card, 'grid gap-6')}>
      {rows.map(([key, label, color]) => {
        const max = Math.max(1, ...daily.map((d) => d[key]));
        const total = daily.reduce((s, d) => s + d[key], 0);
        return (
          <div key={key}>
            <div className="mb-2 flex items-baseline justify-between">
              <h3 className="text-[15px] font-bold">{label}</h3>
              <span className="text-[13px] text-ink-faint">{total} in 30 days</span>
            </div>
            <div className="flex h-24 items-end gap-[3px]">
              {daily.map((d) => (
                <span
                  key={d.day} title={`${d.day}: ${d[key]}`}
                  className={cn('flex-1 rounded-t-[3px]', d[key] ? color : 'bg-raised')}
                  style={{ height: `${d[key] ? Math.max(6, (d[key] / max) * 100) : 4}%` }}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Overview() {
  const [s, setS] = useState(null);
  useEffect(() => { api.get('/admin/stats').then(setS).catch(() => {}); }, []);
  if (!s) return <div className="h-64 animate-pulse rounded-[22px] bg-surface" />;
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Accounts" value={s.users.total} sub={`+${s.users.newThisWeek} this week`} color="text-cobalt" />
        <Stat label="Active this week" value={s.users.activeThisWeek} sub={`${s.users.withPhone} use phone sign-in`} />
        <Stat label="Links saved" value={s.links.total} sub={`+${s.links.newThisWeek} this week · ${s.links.done} done`} />
        <Stat label="On Explore" value={s.collections.listed} sub={`${s.collections.public} public · ${plural(s.collections.copies, 'copy', 'copies')}`} />
      </div>
      {(s.users.blocked > 0 || s.users.unverified > 0) && (
        <p className="text-[13px] text-ink-soft">{s.users.blocked} blocked · {s.users.unverified} haven't confirmed their email yet</p>
      )}
      <DailyBars daily={s.daily} />
    </div>
  );
}

function UserMenu({ u, me, onChange, onDelete }) {
  const [open, setOpen] = useState(false);
  if (u.id === me.id) return <span className="text-[12px] text-ink-faint">You</span>;
  const item = 'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[14px] hover:bg-raised';
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen(!open)} className="grid size-9 place-items-center rounded-full hover:bg-raised" aria-label={`Actions for ${u.name}`}>
        <MoreVertical className="size-5" />
      </button>
      {open && (
        <>
          <button type="button" className="fixed inset-0 z-10 cursor-default" aria-label="Close menu" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-1 w-52 rounded-2xl bg-surface p-1.5 shadow-lift ring-1 ring-line">
            <button type="button" className={item} onClick={() => { setOpen(false); onChange(u, { isBlocked: !u.isBlocked }); }}>
              {u.isBlocked ? <ShieldCheck className="size-4 text-ok" /> : <Ban className="size-4 text-danger" />}
              {u.isBlocked ? 'Unblock' : 'Block'}
            </button>
            <button type="button" className={item} onClick={() => { setOpen(false); onChange(u, { role: u.role === 'admin' ? 'user' : 'admin' }); }}>
              <Crown className="size-4 text-amber-500" /> {u.role === 'admin' ? 'Remove admin' : 'Make admin'}
            </button>
            <button type="button" className={cn(item, 'text-danger')} onClick={() => { setOpen(false); onDelete(u); }}>
              <Trash2 className="size-4" /> Delete account
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function UsersTab({ me }) {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const q = useDebounce(search.trim(), 300);
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [res, setRes] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const load = useCallback(() => {
    const p = new URLSearchParams({ filter, page });
    if (q) p.set('search', q);
    api.get(`/admin/users?${p}`).then(setRes).catch((err) => toast(err.message, 'error'));
  }, [q, filter, page]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setPage(1); }, [q, filter]);
  useEffect(load, [load]);

  async function change(u, patch) {
    try {
      await api.patch(`/admin/users/${u.id}`, patch);
      toast(patch.isBlocked === true ? `${u.name} is blocked and signed out` : patch.isBlocked === false ? `${u.name} is unblocked` : patch.role === 'admin' ? `${u.name} is now an admin` : `${u.name} is no longer an admin`);
      load();
    } catch (err) { toast(err.message, 'error'); }
  }
  async function remove() {
    try {
      await api.del(`/admin/users/${deleting.id}`);
      toast(`Deleted ${deleting.name}'s account`);
      setDeleting(null);
      load();
    } catch (err) { toast(err.message, 'error'); }
  }

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-faint" />
          <input className="input pl-10" placeholder="Search name, email or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="flex gap-1 overflow-x-auto rounded-full bg-raised p-1">
          {[['all', 'All'], ['admins', 'Admins'], ['blocked', 'Blocked'], ['unverified', 'Unconfirmed']].map(([id, label]) => (
            <button key={id} type="button" onClick={() => setFilter(id)}
              className={cn('shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold', filter === id ? 'bg-surface shadow-card' : 'text-ink-soft')}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {!res ? <div className="mt-4 h-64 animate-pulse rounded-[22px] bg-surface" /> : (
        <>
          <ul className="mt-4 divide-y divide-line rounded-[22px] bg-surface shadow-card ring-1 ring-line/70">
            {res.data.map((u) => (
              <li key={u.id} className={cn('flex items-center gap-3 px-4 py-3 first:rounded-t-[22px] last:rounded-b-[22px]', u.isBlocked && 'bg-danger/5')}>
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-cobalt-soft font-display font-bold text-cobalt">{u.name.slice(0, 1).toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-1.5 text-[15px] font-semibold">
                    <span className="truncate">{u.name}</span>
                    {u.role === 'admin' && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">Admin</span>}
                    {u.isBlocked && <span className="rounded-full bg-danger/15 px-2 py-0.5 text-[11px] font-bold text-danger">Blocked</span>}
                    {u.email && !u.emailVerified && <span className="rounded-full bg-raised px-2 py-0.5 text-[11px] font-semibold text-ink-soft">Unconfirmed</span>}
                  </p>
                  <p className="truncate text-[13px] text-ink-faint">{[u.email, u.phone].filter(Boolean).join(' · ')}</p>
                </div>
                <div className="hidden shrink-0 text-right text-[12.5px] text-ink-soft sm:block">
                  <p>{plural(u.linkCount, 'link')} · {plural(u.folderCount, 'folder')}</p>
                  <p className="text-ink-faint">joined {timeAgo(u.createdAt)}{u.lastLoginAt ? ` · seen ${timeAgo(u.lastLoginAt)}` : ''}</p>
                </div>
                <UserMenu u={u} me={me} onChange={change} onDelete={setDeleting} />
              </li>
            ))}
            {res.data.length === 0 && <li className="px-4 py-10 text-center text-ink-soft">No one matches.</li>}
          </ul>
          {res.pagination.pages > 1 && (
            <div className="mt-4 flex items-center justify-center gap-3 text-[14px]">
              <button type="button" className="btn btn-quiet btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <span className="text-ink-faint">Page {page} of {res.pagination.pages}</span>
              <button type="button" className="btn btn-quiet btn-sm" disabled={page >= res.pagination.pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          )}
        </>
      )}

      <Modal open={!!deleting} onClose={() => setDeleting(null)} title="Delete this account?" width="max-w-sm">
        {deleting && (
          <>
            <p className="text-ink-soft"><strong className="text-ink">{deleting.name}</strong> and all {plural(deleting.linkCount, 'link')} and {plural(deleting.folderCount, 'folder')} will be removed for good. This can't be undone.</p>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className="btn btn-quiet" onClick={() => setDeleting(null)}>Cancel</button>
              <button type="button" className="btn bg-danger text-white hover:bg-danger/90" onClick={remove}>Delete account</button>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}

function ExploreTab() {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const load = () => api.get('/admin/collections').then((r) => setItems(r.data)).catch(() => setItems([]));
  useEffect(() => { load(); }, []);
  async function unlist(c) {
    try { await api.post(`/admin/collections/${c.id}/unlist`); toast(`“${c.name}” is off Explore`); load(); } catch (err) { toast(err.message, 'error'); }
  }
  if (!items) return <div className="h-64 animate-pulse rounded-[22px] bg-surface" />;
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-[22px] bg-surface shadow-card ring-1 ring-line/70">
      {items.map((c) => (
        <li key={c.id} className="flex items-center gap-3 px-4 py-3">
          <span className="text-[24px]">{c.emoji || '📁'}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold">{c.name}</p>
            <p className="truncate text-[13px] text-ink-faint">by {c.owner} · {plural(c.linkCount, 'link')} · {c.viewCount} views · {plural(c.copyCount, 'copy', 'copies')}</p>
          </div>
          <a href={`/c/${c.slug}`} target="_blank" rel="noopener noreferrer" className="grid size-9 place-items-center rounded-full hover:bg-raised" aria-label="Open"><ExternalLink className="size-4" /></a>
          <button type="button" onClick={() => unlist(c)} className="btn btn-quiet btn-sm">Take off Explore</button>
        </li>
      ))}
      {items.length === 0 && <li className="px-4 py-10 text-center text-ink-soft">Nothing is on Explore yet.</li>}
    </ul>
  );
}

/** For admins: site numbers, people (block, make admin, delete) and what's on Explore. */
export default function Admin() {
  const { user } = useAuth();
  const [tab, setTab] = useState('overview');
  useEffect(() => { document.title = 'Admin — LinkVault'; }, []);
  if (!user) return null;
  if (user.role !== 'admin') return <Navigate to="/app" replace />;

  const tabs = [['overview', 'Overview'], ['users', 'People'], ['explore', 'Explore']];
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-line/60 bg-canvas/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-4">
          <Link to="/app" className="grid size-9 place-items-center rounded-full hover:bg-raised" aria-label="Back to my vault"><ArrowLeft className="size-5" /></Link>
          <Logo />
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[12px] font-bold text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">Admin</span>
          <span className="ml-auto"><ThemeToggle /></span>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 pt-6 pb-20">
        <div className="mb-6 flex gap-1 rounded-full bg-raised p-1 sm:inline-flex" role="tablist">
          {tabs.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
              className={cn('flex-1 rounded-full px-5 py-2 text-[14px] font-semibold sm:flex-none', tab === id ? 'bg-surface shadow-card' : 'text-ink-soft')}>
              {label}
            </button>
          ))}
        </div>
        {tab === 'overview' && <Overview />}
        {tab === 'users' && <UsersTab me={user} />}
        {tab === 'explore' && <ExploreTab />}
      </main>
    </div>
  );
}
