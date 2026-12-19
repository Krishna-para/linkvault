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

/** Folder colours (vivid, used for filled tiles). Keys match the backend's allowed values. */
export const FOLDER_COLORS = {
  indigo: '#6366f1',
  sky: '#0ea5e9',
  teal: '#14b8a6',
  lime: '#65a30d',
  amber: '#f59e0b',
  orange: '#f97316',
  rose: '#f43f5e',
  violet: '#8b5cf6',
  slate: '#64748b',
};
export const folderColor = (name) => FOLDER_COLORS[name] || FOLDER_COLORS.indigo;

/** Pluralize: plural(3, 'link') → "3 links", plural(2, 'copy', 'copies') → "2 copies" */
export const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/** YouTube video id from any YouTube URL (watch, youtu.be, shorts, live, embed). */
export function youtubeId(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^(www\.|m\.)/, '');
    if (host === 'youtu.be') return u.pathname.slice(1).split('/')[0] || null;
    if (!host.endsWith('youtube.com')) return null;
    if (u.searchParams.get('v')) return u.searchParams.get('v');
    const [first, second] = u.pathname.split('/').filter(Boolean);
    return ['shorts', 'live', 'embed', 'v'].includes(first) ? second || null : null;
  } catch {
    return null;
  }
}

/** The picture for a link: its own preview image, or the YouTube thumbnail worked out from the URL. */
export function coverImage(link) {
  if (safeUrl(link.image)) return link.image;
  const id = link.meta?.videoId || youtubeId(link.url);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Up late';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}
