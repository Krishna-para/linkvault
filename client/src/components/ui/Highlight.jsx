/** Wraps every match of `query` in <mark> — the yellow highlighter is reserved for search hits. */
export default function Highlight({ text, query }) {
  if (!text) return null;
  const words = (query || '').trim().split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return text;
  const pattern = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  return text.split(pattern).map((part, i) => (i % 2 === 1 ? <mark key={i}>{part}</mark> : part));
}
