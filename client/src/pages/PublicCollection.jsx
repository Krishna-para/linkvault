import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { Check, Download, Eye, Loader2, Plus, Share2, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import PublicHeader from '../components/share/PublicHeader';
import LinkCover from '../components/ui/LinkCover';
import LinkFacts from '../components/ui/LinkFacts';
import { folderColor, hostname, plural, safeUrl } from '../lib/utils';

/** One link in a shared collection, with a Save button for signed-in visitors. */
function PublicLinkRow({ link, onSave, canSave }) {
  return (
    <li className="relative flex gap-3.5 p-3.5 sm:p-4">
      <LinkCover link={link} size="thumb" className="h-[68px] w-[104px] shrink-0 rounded-2xl sm:h-[78px] sm:w-[124px]" />
      <div className="min-w-0 flex-1">
        <a
          href={safeUrl(link.url)} target="_blank" rel="noopener noreferrer"
          className="line-clamp-2 text-[15px] leading-snug font-semibold hover:text-cobalt after:absolute after:inset-0 after:content-['']"
        >
          {link.title || hostname(link.url)}
        </a>
        <div className="mt-1">
          {link.kind && link.kind !== 'website' ? <LinkFacts link={link} compact /> : <span className="text-[12.5px] text-ink-faint">{hostname(link.url)}</span>}
        </div>
        {(link.summary || link.description) && (
          <p className="mt-1.5 line-clamp-2 hidden text-[13px] leading-snug text-ink-soft sm:block">
            {link.summary && <Sparkles className="mr-1 inline size-3 -translate-y-px text-cobalt" aria-label="AI summary" />}
            {link.summary || link.description}
          </p>
        )}
      </div>
      {canSave && (
        <div className="relative z-10 shrink-0 self-center">
          {link.saved ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-ok/12 px-3 py-1.5 text-[13px] font-semibold text-ok"><Check className="size-4" /> Saved</span>
          ) : (
            <button type="button" onClick={() => onSave(link)} className="inline-flex items-center gap-1 rounded-full bg-raised px-3 py-1.5 text-[13px] font-semibold hover:bg-cobalt-soft hover:text-cobalt" aria-label={`Save ${link.title || 'link'}`}>
              <Plus className="size-4" /> Save
            </button>
          )}
        </div>
      )}
    </li>
  );
}

export default function PublicCollection() {
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(null);
  const autoCopied = useRef(false);

  useEffect(() => {
    api.get(`/public/collections/${encodeURIComponent(slug)}`, { auth: !!user })
      .then((c) => { setData(c); document.title = `${c.name} — shared on LinkVault`; })
      .catch(() => setError(true));
  }, [slug, user]);

  const loginFirst = (extra = '') => navigate(`/login?next=${encodeURIComponent(`/c/${slug}${extra}`)}`);

  const copyAll = useCallback(async () => {
    if (!user) { loginFirst('?copy=1'); return; }
    setCopying(true);
    try {
      const r = await api.post(`/collections/${encodeURIComponent(slug)}/copy`);
      setCopied(r);
      setData((d) => d && { ...d, copyCount: d.copyCount + 1, links: d.links.map((l) => ({ ...l, saved: true })) });
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setCopying(false);
    }
  }, [user, slug]); // eslint-disable-line react-hooks/exhaustive-deps

  // came back from logging in after pressing "Copy to my vault"
  useEffect(() => {
    if (params.get('copy') === '1' && user && data && !data.mine && !autoCopied.current) {
      autoCopied.current = true;
      setParams({}, { replace: true });
      copyAll();
    }
  }, [params, user, data, copyAll, setParams]);

  async function saveOne(link) {
    if (!user) { loginFirst(); return; }
    try {
      await api.post('/links', { url: link.url, title: link.title || undefined, summary: link.summary || undefined, inbox: true });
      toast('Saved to your Inbox');
    } catch (err) {
      if (!/already saved/i.test(err.message)) { toast(err.message, 'error'); return; }
      toast('Already in your vault');
    }
    setData((d) => ({ ...d, links: d.links.map((l) => (l.url === link.url ? { ...l, saved: true } : l)) }));
  }

  const share = async () => {
    const url = window.location.href.split('?')[0];
    if (navigator.share) navigator.share({ title: data.name, url }).catch(() => {});
    else { await navigator.clipboard.writeText(url); toast('Link copied'); }
  };

  const color = folderColor(data?.color);

  return (
    <div className="min-h-dvh">
      <PublicHeader />
      <main className="mx-auto max-w-3xl px-4 pt-8 pb-24 sm:px-5 sm:pt-12">
        {error ? (
          <div className="max-w-md py-16">
            <h1 className="text-3xl font-bold tracking-tight">This collection isn’t available</h1>
            <p className="mt-3 text-ink-soft">Its owner may have made it private or deleted it. Ask them for a new link.</p>
            <Link to="/explore" className="btn btn-primary mt-6">Browse Explore</Link>
          </div>
        ) : !data ? (
          <div className="h-40 animate-pulse rounded-[28px] bg-surface" />
        ) : (
          <>
            <section className="relative overflow-hidden rounded-[28px] p-6 text-white shadow-lift sm:p-8" style={{ background: `linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 55%, #1e1b4b))` }}>
              <span aria-hidden="true" className="absolute -top-16 -right-10 size-56 rounded-full bg-white/10" />
              <span className="relative grid size-14 place-items-center rounded-2xl bg-white/20 text-[30px] ring-1 ring-white/30 backdrop-blur">{data.emoji || '📁'}</span>
              <h1 className="relative mt-4 text-[28px] leading-tight font-bold tracking-tight sm:text-[36px]">{data.name}</h1>
              {data.description && <p className="relative mt-2 max-w-xl text-[15px] text-white/90">{data.description}</p>}
              <p className="relative mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-white/80">
                <span>by {data.owner}</span>
                <span>{plural(data.links.length, 'link')}</span>
                <span className="inline-flex items-center gap-1"><Eye className="size-3.5" />{data.viewCount}</span>
                <span className="inline-flex items-center gap-1"><Download className="size-3.5" />{plural(data.copyCount, 'copy', 'copies')}</span>
              </p>
              <div className="relative mt-6 flex flex-wrap gap-2">
                {data.mine ? (
                  <span className="inline-flex items-center gap-2 rounded-full bg-white/20 px-4 py-2.5 text-[14px] font-semibold ring-1 ring-white/30">
                    <Check className="size-4" /> This is your collection{data.listed ? ', shown on Explore' : ''}
                  </span>
                ) : (
                  <button type="button" onClick={copyAll} disabled={copying || !!copied} className="btn bg-white px-5 py-3 text-[15px] text-ink shadow-lg hover:bg-white/90">
                    {copying ? <Loader2 className="size-5 animate-spin" /> : copied ? <Check className="size-5 text-ok" /> : <Download className="size-5" />}
                    {copied ? 'Copied to your vault' : 'Copy to my vault'}
                  </button>
                )}
                <button type="button" onClick={share} className="btn bg-white/15 px-5 py-3 text-[15px] text-white ring-1 ring-white/30 hover:bg-white/25">
                  <Share2 className="size-5" /> Share
                </button>
              </div>
            </section>

            {copied && (
              <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-ok/12 px-4 py-3.5 ring-1 ring-ok/25">
                <Check className="size-5 shrink-0 text-ok" />
                <p className="flex-1 text-[14px]">
                  Added <strong>{copied.folder.emoji} {copied.folder.name}</strong> to your vault with {plural(copied.added, 'link')}
                  {copied.skipped ? ` (${copied.skipped} you already had)` : ''}.
                </p>
                <Link to={`/app?folder=${copied.folder.id}`} className="btn btn-primary btn-sm">Open it</Link>
              </motion.div>
            )}

            {!user && (
              <p className="mt-4 text-center text-[13px] text-ink-faint">
                <Link to="/signup" className="font-semibold text-cobalt">Make a free account</Link> to copy this list and tick links off as you study.
              </p>
            )}

            <ul className="mt-6 divide-y divide-line overflow-hidden rounded-[24px] bg-surface shadow-card ring-1 ring-line/70">
              {data.links.map((l, i) => (
                <PublicLinkRow key={l.url} link={{ ...l, id: i }} onSave={saveOne} canSave={!data.mine} />
              ))}
            </ul>
            {data.links.length === 0 && <p className="mt-8 text-ink-soft">This collection has no links yet.</p>}

            <p className="mt-10 text-center text-[14px] text-ink-faint">
              Looking for more? <Link to="/explore" className="font-semibold text-cobalt">Browse other collections</Link>
            </p>
          </>
        )}
      </main>
    </div>
  );
}
