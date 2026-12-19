import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ChangePasswordDialog from '../auth/ChangePasswordDialog';
import { useToast } from '../../context/ToastContext';
import {
  Archive, ChevronRight, Crown, Download, FileDown, Inbox, KeyRound, LogOut, Monitor, Moon, Stethoscope, Sun, TriangleAlert, Upload, AlarmClock,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { usePwaInstall } from '../../lib/pwa';
import { cn } from '../../lib/utils';

function Group({ title, children }) {
  return (
    <section className="mt-6">
      {title && <h2 className="mb-2 px-1 text-[13px] font-semibold text-ink-faint">{title}</h2>}
      <div className="overflow-hidden rounded-[22px] bg-surface shadow-card ring-1 ring-line/70 [&>*+*]:border-t [&>*+*]:border-line">{children}</div>
    </section>
  );
}

function Row({ icon: Icon, color = '#5b4bef', children, hint, onClick, danger, badge }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left active:bg-raised">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in srgb, ${color} 15%, transparent)`, color }}>
        <Icon className="size-[18px]" />
      </span>
      <span className={cn('flex-1 text-[16px] font-medium', danger && 'text-danger')}>{children}</span>
      {badge > 0 && <span className="rounded-full bg-danger px-2 py-0.5 text-[12px] font-bold text-white">{badge}</span>}
      {hint != null && <span className="text-[14px] text-ink-faint tabular-nums">{hint}</span>}
      {!danger && <ChevronRight className="size-5 text-ink-faint" />}
    </button>
  );
}

/** Opened from your avatar: account, look, your lists, import/export and link checks. */
export default function SettingsView({ user, stats, onView, onImport, onExport, onCheckLinks, onLogout }) {
  const { theme, setTheme } = useTheme();
  const { canInstall, install } = usePwaInstall();
  const fileRef = useRef(null);
  const [pwOpen, setPwOpen] = useState(false);
  const toast = useToast();
  const themes = [['light', 'Light', Sun], ['dark', 'Dark', Moon], ['system', 'Auto', Monitor]];

  return (
    <div className="pb-6">
      <div className="mt-2 flex items-center gap-4 rounded-[24px] bg-surface p-4 shadow-card ring-1 ring-line/70">
        <span className="grid size-14 shrink-0 place-items-center rounded-full p-[2.5px]" style={{ background: 'var(--grad-brand)' }}>
          <span className="grid size-full place-items-center rounded-full bg-surface font-display text-[22px] font-bold text-cobalt">
            {(user?.name || '?').slice(0, 1).toUpperCase()}
          </span>
        </span>
        <div className="min-w-0">
          <p className="truncate text-[18px] font-bold">{user?.name}</p>
          <p className="truncate text-[14px] text-ink-faint">{user?.email || user?.phone}</p>
        </div>
      </div>

      {user?.role === 'admin' && (
        <Link to="/admin" className="mt-3 flex items-center gap-3 rounded-[20px] bg-amber-50 px-4 py-3.5 text-[16px] font-semibold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-400/10 dark:text-amber-300 dark:ring-amber-400/20">
          <Crown className="size-5" /> <span className="flex-1">Admin panel</span> <ChevronRight className="size-5" />
        </Link>
      )}

      <section className="mt-6">
        <h2 className="mb-2 px-1 text-[13px] font-semibold text-ink-faint">Appearance</h2>
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-surface p-1 shadow-card ring-1 ring-line/70" role="radiogroup" aria-label="Theme">
          {themes.map(([id, label, Icon]) => (
            <button
              key={id} type="button" role="radio" aria-checked={theme === id} onClick={() => setTheme(id)}
              className={cn('flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-[14px] font-semibold', theme === id ? 'bg-cobalt text-white' : 'text-ink-soft')}
            >
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>
      </section>

      <Group title="Your lists">
        <Row icon={Inbox} color="#5b4bef" hint={stats.inbox || 0} onClick={() => onView('inbox')}>Inbox</Row>
        <Row icon={AlarmClock} color="#f59e0b" hint={stats.reminders || 0} onClick={() => onView('reminders')}>Reminders</Row>
        <Row icon={TriangleAlert} color="#f43f5e" badge={stats.broken} hint={stats.broken ? null : 0} onClick={() => onView('broken')}>Links that stopped loading</Row>
        <Row icon={Archive} color="#14b8a6" hint={stats.archived || 0} onClick={() => onView('archived')}>Archive</Row>
      </Group>

      <Group title="Import and export">
        <Row icon={Upload} color="#3b82f6" onClick={() => fileRef.current?.click()}>Import browser bookmarks</Row>
        <Row icon={FileDown} color="#64748b" hint="JSON" onClick={() => onExport('json')}>Export a backup</Row>
        <Row icon={FileDown} color="#64748b" hint="CSV" onClick={() => onExport('csv')}>Export for spreadsheets</Row>
        <Row icon={FileDown} color="#64748b" hint="HTML" onClick={() => onExport('html')}>Export as bookmarks file</Row>
        <Row icon={Stethoscope} color="#16a34a" onClick={onCheckLinks}>Check all links now</Row>
      </Group>
      <input
        ref={fileRef} type="file" accept=".html,.htm" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onImport(f); e.target.value = ''; }}
      />

      <Group title="Account">
        <Row icon={KeyRound} color="#7c3aed" onClick={() => setPwOpen(true)}>{user?.hasPassword === false ? 'Set a password' : 'Change password'}</Row>
      </Group>
      <ChangePasswordDialog open={pwOpen} onClose={() => setPwOpen(false)} hasPassword={user?.hasPassword !== false} isMobile toast={toast} />

      <Group>
        {canInstall && <Row icon={Download} color="#7c3aed" onClick={install}>Install the app</Row>}
        <Row icon={LogOut} color="#e11d48" danger onClick={onLogout}>Log out</Row>
      </Group>
    </div>
  );
}
