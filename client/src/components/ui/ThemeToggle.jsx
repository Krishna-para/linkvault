import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { cn } from '../../lib/utils';

export default function ThemeToggle({ className }) {
  const { toggle } = useTheme();
  return (
    <button type="button" onClick={toggle} className={cn('icon-btn', className)} aria-label="Switch light or dark mode" title="Switch theme">
      <Sun className="size-[18px] dark:hidden" />
      <Moon className="hidden size-[18px] dark:block" />
    </button>
  );
}
