import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { plural } from '../lib/utils';
import Logo from '../components/ui/Logo';
import ThemeToggle from '../components/ui/ThemeToggle';
import LinkCard from '../components/dashboard/LinkCard';

export default function PublicCollection() {
  const { slug } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    api.get(`/public/collections/${encodeURIComponent(slug)}`, { auth: false })
      .then((c) => { setData(c); document.title = `${c.name} — shared on LinkVault`; })
      .catch(() => setError(true));
  }, [slug]);

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link to="/" aria-label="LinkVault home"><Logo /></Link>
        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          <Link to="/signup" className="btn btn-quiet">Make your own</Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pt-8 pb-20">
        {error ? (
          <div className="max-w-md py-16">
            <h1 className="text-3xl font-bold tracking-tight">This collection isn’t available</h1>
            <p className="mt-3 text-ink-soft">Its owner may have made it private or deleted it. Ask them for a new link.</p>
          </div>
        ) : !data ? (
          <div className="h-10 w-72 animate-pulse rounded-lg bg-raised" />
        ) : (
          <>
            <h1 className="text-[38px] leading-tight font-bold tracking-tight">{data.name}</h1>
            <p className="mt-2 text-ink-faint">Shared by {data.owner}, {plural(data.links.length, 'link')}</p>
            <div className="mt-10 grid grid-cols-[repeat(auto-fill,minmax(min(100%,290px),1fr))] gap-x-4 gap-y-5">
              {data.links.map((l, i) => (
                <LinkCard key={l.url} link={{ ...l, id: i }} showFolder={false} demo draggable={false} />
              ))}
            </div>
            {data.links.length === 0 && <p className="mt-8 text-ink-soft">This collection has no links yet.</p>}
          </>
        )}
      </main>
    </div>
  );
}
