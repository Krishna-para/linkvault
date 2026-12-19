import { Briefcase, Code2, FileText, FolderGit2, Globe, Newspaper, PlayCircle } from 'lucide-react';

/** Display info for each smart link type. Keys match the backend's `kind`. */
export const KINDS = {
  youtube: { label: 'Video', plural: 'Videos', icon: PlayCircle, color: '#e5383b' },
  problem: { label: 'Problem', plural: 'Problems', icon: Code2, color: '#e0a21b' },
  github: { label: 'Repo', plural: 'Repos', icon: FolderGit2, color: '#7a8597' },
  article: { label: 'Article', plural: 'Articles', icon: Newspaper, color: '#3a9bdc' },
  pdf: { label: 'PDF', plural: 'PDFs', icon: FileText, color: '#e5733a' },
  job: { label: 'Job', plural: 'Jobs', icon: Briefcase, color: '#1f9e8f' },
  website: { label: 'Page', plural: 'Pages', icon: Globe, color: '#7a8597' },
};
export const KIND_ORDER = ['youtube', 'problem', 'article', 'github', 'pdf', 'job', 'website'];

export const PROGRESS = {
  todo: { label: 'To do' },
  doing: { label: 'In progress' },
  done: { label: 'Done' },
};

/** 3723 → "1:02:03", 754 → "12:34" */
export function formatDuration(seconds) {
  if (!seconds) return '';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** 65800 → "65.8k" */
export function formatCount(n) {
  if (n == null) return '';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(n);
}

export function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Apply-by date: { text, urgent, closed } */
export function deadlineInfo(iso) {
  if (!iso) return null;
  const date = new Date(iso);
  const days = Math.ceil((date - Date.now()) / 86_400_000);
  if (days < 0) return { text: 'Applications closed', closed: true };
  if (days === 0) return { text: 'Apply today', urgent: true };
  if (days === 1) return { text: 'Apply by tomorrow', urgent: true };
  const text = `Apply by ${date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
  return { text, urgent: days <= 3 };
}

export const DIFFICULTY_STYLE = {
  Easy: 'bg-[#18875f]/12 text-[#18875f] dark:text-[#3ccf95]',
  Medium: 'bg-[#e0a21b]/15 text-[#a8740a] dark:text-[#f0c14b]',
  Hard: 'bg-[#d6344d]/12 text-[#d6344d] dark:text-[#ff6b81]',
};

/** GitHub's language colours for the most common languages. */
export const LANGUAGE_COLORS = {
  JavaScript: '#f1e05a', TypeScript: '#3178c6', Python: '#3572A5', Java: '#b07219', 'C++': '#f34b7d', C: '#555555',
  Go: '#00ADD8', Rust: '#dea584', Kotlin: '#A97BFF', Swift: '#F05138', Dart: '#00B4AB', PHP: '#4F5D95', Ruby: '#701516',
  'C#': '#178600', HTML: '#e34c26', CSS: '#563d7c', 'Jupyter Notebook': '#DA5B0B', Shell: '#89e051', Vue: '#41b883',
};
