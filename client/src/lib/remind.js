/** Ready-made "Remind me later" times, worked out from the current time. */
export const timeZone = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; }
};

const at = (base, days, hour) => {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d;
};

export function remindOptions(now = new Date()) {
  const opts = [];
  const h = now.getHours();
  if (h < 18) opts.push({ id: 'later', label: 'Later today', date: new Date(now.getTime() + 3 * 3_600_000) });
  if (h < 19) opts.push({ id: 'tonight', label: 'Tonight', date: at(now, 0, 20) });
  opts.push({ id: 'tomorrow', label: 'Tomorrow morning', date: at(now, 1, 9) });
  const day = now.getDay(); // 0 Sun … 6 Sat
  if (day >= 1 && day <= 4) opts.push({ id: 'weekend', label: 'This weekend', date: at(now, 6 - day, 10) });
  opts.push({ id: 'week', label: 'Next week', date: at(now, ((8 - day) % 7) || 7, 9) });
  return opts;
}

/** "Today, 8 PM" · "Tomorrow, 9 AM" · "Sat, 10 AM" · "22 Dec, 9 AM" */
export function formatRemind(iso) {
  const d = new Date(iso);
  const now = new Date();
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: d.getMinutes() ? '2-digit' : undefined }).replace(/\s?(am|pm)$/i, (m) => ` ${m.trim().toUpperCase()}`);
  const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Tomorrow, ${time}`;
  if (days > 1 && days < 7) return `${d.toLocaleDateString('en-IN', { weekday: 'short' })}, ${time}`;
  return `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${time}`;
}
