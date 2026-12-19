import { Download, LogOut, Monitor, Moon, Sun } from 'lucide-react';
import BottomSheet, { SheetButton } from './BottomSheet';
import { useTheme } from '../../context/ThemeContext';
import { usePwaInstall } from '../../lib/pwa';
import { cn } from '../../lib/utils';

/** Opened from your avatar: theme, install the app, log out. */
export default function AccountSheet({ open, onClose, user, onLogout }) {
  const { theme, setTheme } = useTheme();
  const { canInstall, install } = usePwaInstall();
  const themes = [['light', 'Light', Sun], ['dark', 'Dark', Moon], ['system', 'Auto', Monitor]];

  return (
    <BottomSheet open={open} onClose={onClose} label="Account">
      <div className="flex items-center gap-3.5 px-5 pt-2 pb-5">
        <span className="grid size-12 place-items-center rounded-full bg-cobalt-soft font-display text-xl font-bold text-cobalt">
          {(user?.name || '?').slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[17px] font-semibold">{user?.name}</p>
          <p className="truncate text-[14px] text-ink-faint">{user?.email}</p>
        </div>
      </div>

      <div className="px-5">
        <p className="mb-2 text-[14px] font-medium text-ink-soft">Appearance</p>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-raised p-1" role="radiogroup" aria-label="Theme">
          {themes.map(([id, label, Icon]) => (
            <button
              key={id} type="button" role="radio" aria-checked={theme === id} onClick={() => setTheme(id)}
              className={cn('flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-[14px] font-medium', theme === id ? 'bg-surface text-ink shadow-card' : 'text-ink-soft')}
            >
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 border-t border-line py-1.5">
        {canInstall && <SheetButton icon={Download} onClick={() => { onClose(); install(); }}>Install the app</SheetButton>}
        <SheetButton icon={LogOut} danger onClick={() => { onClose(); onLogout(); }}>Log out</SheetButton>
      </div>
    </BottomSheet>
  );
}
