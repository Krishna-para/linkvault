export const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : undefined);

export function hostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function timeAgo(date) {
  const s = (Date.now() - new Date(date)) / 1000;
  if (s < 60) return 'just now';
  const units = [['y', 31536000], ['mo', 2592000], ['d', 86400], ['h', 3600], ['m', 60]];
  for (const [u, n] of units) if (s >= n) return `${Math.floor(s / n)}${u} ago`;
  return '';
}

export const parseTags = (s) => s.split(',').map((t) => t.trim()).filter(Boolean);

export const cn = (...classes) => classes.filter(Boolean).join(' ');

/** Folder "drawer tab" colours. Keys match the backend's allowed values. */
export const FOLDER_COLORS = {
  indigo: '#5b6cf0',
  sky: '#3a9bdc',
  teal: '#1f9e8f',
  lime: '#7da52a',
  amber: '#e0a21b',
  orange: '#e5733a',
  rose: '#e0567a',
  violet: '#8b5cf6',
  slate: '#7a8597',
};
export const folderColor = (name) => FOLDER_COLORS[name] || FOLDER_COLORS.indigo;

/** Pluralize: plural(3, 'link') → "3 links" */
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
