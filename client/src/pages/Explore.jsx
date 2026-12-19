import { useEffect, useState } from 'react';
import { Compass, Loader2, Search, X } from 'lucide-react';
import { api } from '../lib/api';
import useDebounce from '../hooks/useDebounce';
import PublicHeader from '../components/share/PublicHeader';
import CollectionCard from '../components/share/CollectionCard';
import { cn } from '../lib/utils';

const TOPICS = ['dsa', 'system-design', 'web', 'interview', 'react', 'os', 'sql'];

/** Collections other students chose to show on Explore. Anyone can browse; copying needs an account. */
export default function Explore() {
  const [search, setSearch] = useState('');
  const query = useDebounce(search.trim(), 300);
  const [sort, setSort] = useState('popular');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => { document.title = 'Explore study collections — LinkVault'; }, []);
  useEffect(() => { setPage(1); }, [query, sort]);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    const p = new URLSearchParams({ sort, page });
    if (query) p.set('search', query);
    api.get(`/public/explore?${p}`, { auth: false })
      .then((r) => { if (!alive) return; setItems((prev) => (page > 1 ? [...(prev || []), ...r.data] : r.data)); setHasMore(r.hasMore); })
      .catch(() => alive && setItems([]))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [query, sort, page]);

  return (
    <div className="min-h-dvh">
      <PublicHeader showExplore={false} />
      <main className="mx-auto max-w-6xl px-4 pt-8 pb-24 sm:px-5 sm:pt-12">
        <p className="flex items-center gap-2 text-[14px] font-semibold text-cobalt"><Compass className="size-4" /> Explore</p>
        <h1 className="mt-2 text-[32px] leading-tight font-bold tracking-tight sm:text-[42px]">Study lists from other students</h1>
        <p className="mt-2 max-w-xl text-[16px] text-ink-soft">
          Open one to look inside, or copy it into your vault in one tap and tick links off as you go.
        </p>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-ink-faint" />
            <input
              type="search" value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Search: dsa, react, system design…" aria-label="Search collections"
              className="input rounded-full py-3 pr-10 pl-11 text-[15px] [&::-webkit-search-cancel-button]:hidden"
            />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-ink-faint hover:bg-raised" aria-label="Clear search">
                <X className="size-4" />
              </button>
            )}
          </div>
          <div className="inline-flex shrink-0 self-start rounded-full bg-raised p-1 sm:self-auto" role="radiogroup" aria-label="Sort">
            {[['popular', 'Popular'], ['new', 'New']].map(([id, label]) => (
              <button
                key={id} type="button" role="radio" aria-checked={sort === id} onClick={() => setSort(id)}
                className={cn('rounded-full px-4 py-2 text-[14px] font-semibold', sort === id ? 'bg-surface text-ink shadow-card' : 'text-ink-soft')}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
          {TOPICS.map((t) => (
            <button
              key={t} type="button" onClick={() => setSearch(search === t ? '' : t)}
              className={cn('shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-medium', search === t ? 'border-ink bg-ink text-canvas' : 'border-line bg-surface text-ink-soft hover:bg-raised')}
            >
              #{t}
            </button>
          ))}
        </div>

        {items === null ? (
          <div className="mt-8 grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-5">
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-[290px] animate-pulse rounded-[24px] bg-surface" />)}
          </div>
        ) : items.length === 0 ? (
          <div className="mx-auto max-w-sm py-20 text-center">
            <span className="text-[40px]" aria-hidden="true">🔭</span>
            <p className="mt-3 text-[16px] text-ink-soft">
              {query ? `No collections match “${query}” yet.` : 'No collections here yet.'} Share one of your folders and turn on “Show on Explore” to be the first.
            </p>
          </div>
        ) : (
          <>
            <div className="mt-8 grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-5">
              {items.map((c) => <CollectionCard key={c.slug} c={c} />)}
            </div>
            {hasMore && (
              <div className="mt-10 text-center">
                <button type="button" className="btn btn-quiet px-6" onClick={() => setPage(page + 1)} disabled={loading}>
                  {loading && <Loader2 className="size-4 animate-spin" />} Show more
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
