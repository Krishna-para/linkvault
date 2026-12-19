import { useRef } from 'react';
import { cn } from '../../lib/utils';

/**
 * Six boxes for a one-time code. It's really one input underneath, so paste,
 * phone SMS autofill (autocomplete="one-time-code") and backspace all just work.
 */
export default function OtpInput({ value, onChange, onComplete, disabled, error, autoFocus = true }) {
  const ref = useRef(null);
  const digits = value.padEnd(6, ' ').slice(0, 6).split('');
  const set = (raw) => {
    const v = raw.replace(/\D/g, '').slice(0, 6);
    onChange(v);
    if (v.length === 6) onComplete?.(v);
  };
  return (
    <div className="relative" onClick={() => ref.current?.focus()}>
      <input
        ref={ref} value={value} onChange={(e) => set(e.target.value)} disabled={disabled} autoFocus={autoFocus}
        inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} aria-label="6-digit code"
        className="peer absolute inset-0 z-10 w-full cursor-text bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent"
      />
      <div className="grid grid-cols-6 gap-2" aria-hidden="true">
        {digits.map((d, i) => {
          const active = i === Math.min(value.length, 5);
          return (
            <span
              key={i}
              className={cn(
                'grid h-14 place-items-center rounded-xl border-2 bg-surface font-display text-[24px] font-bold tabular-nums transition-colors',
                error ? 'border-danger/60' : 'border-line',
                active && !disabled && 'peer-focus:border-cobalt',
              )}
            >
              {d.trim()}
            </span>
          );
        })}
      </div>
    </div>
  );
}
