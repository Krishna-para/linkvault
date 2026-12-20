import { Link } from 'react-router-dom';
import {
  ArrowDownToLine, Check, ChevronDown, FolderTree, Puzzle, Globe, Search, Smartphone, TriangleAlert,
} from 'lucide-react';
import Logo from '../components/ui/Logo';
import ThemeToggle from '../components/ui/ThemeToggle';
import HeroDemo from '../components/landing/HeroDemo';
import TryDemoButton from '../components/demo/TryDemoButton';
import { useAuth } from '../context/AuthContext';
import { folderColor } from '../lib/utils';

function Nav() {
  const { user } = useAuth();
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-canvas/85 backdrop-blur">
      <nav className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5">
        <Link to="/" aria-label="LinkVault home"><Logo /></Link>
        <div className="hidden items-center gap-5 text-sm text-ink-soft md:flex">
          <a href="#features" className="hover:text-ink">Features</a>
          <a href="#how" className="hover:text-ink">How it works</a>
          <a href="#faq" className="hover:text-ink">Questions</a>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <ThemeToggle />
          {user ? (
            <Link to="/app" className="btn btn-primary">Open LinkVault</Link>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost hidden sm:inline-flex">Log in</Link>
              <Link to="/signup" className="btn btn-primary">Get started</Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}

/* ---------- Small illustrations for the feature rows (built from real UI pieces) ---------- */

function SearchIllustration() {
  const rows = [
    ['PostgreSQL: Documentation — ', 'Indexes', 'postgresql.org'],
    ['Use the ', 'index', ', Luke — SQL performance explained', 'use-the-index-luke.com'],
  ];
  return (
    <div className="rounded-xl border border-line bg-surface p-3 shadow-card">
      <div className="flex items-center gap-2 rounded-lg border border-cobalt bg-surface px-3 py-2 ring-4 ring-cobalt/10">
        <Search className="size-4 text-ink-faint" />
        <span className="text-sm">index</span>
      </div>
      <ul className="mt-2">
        <li className="rounded-lg px-3 py-2.5">
          <div className="text-sm font-semibold">{rows[0][0]}<mark>{rows[0][1]}</mark></div>
          <div className="text-[12px] text-ink-faint">{rows[0][2]}</div>
        </li>
        <li className="rounded-lg px-3 py-2.5">
          <div className="text-sm font-semibold">{rows[1][0]}<mark>{rows[1][1]}</mark>{rows[1][2]}</div>
          <div className="text-[12px] text-ink-faint">{rows[1][3]}</div>
        </li>
      </ul>
    </div>
  );
}

function FolderIllustration() {
  const folders = [['Job prep', 'amber', 34], ['Backend', 'teal', 18], ['Design ideas', 'rose', 9], ['Read later', 'violet', 52]];
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {folders.map(([name, color, n]) => (
        <div key={name} className="relative pt-[18px]">
          <div className="absolute top-0 left-3 h-[19px] w-16 rounded-t-md border border-b-0 border-line bg-surface" />
          <div className="relative rounded-lg border border-line bg-surface px-3 py-3 shadow-card" style={{ boxShadow: `inset 0 3px 0 ${folderColor(color)}` }}>
            <div className="text-sm font-semibold">{name}</div>
            <div className="text-[12px] text-ink-faint">{n} links</div>
          </div>
        </div>
      ))}
    </div>
  );
}

function ShareIllustration() {
  return (
    <div className="rounded-xl border border-line bg-surface p-4 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <div className="font-display text-lg font-semibold">Placement prep 2027</div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-ok/12 px-2.5 py-1 text-[12px] font-semibold text-ok">
          <Globe className="size-3.5" /> Public
        </span>
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-lg bg-raised px-3 py-2 text-[13px] text-ink-soft">
        <span className="truncate">linkvault.app/c/k3P9xQ2mVa</span>
        <span className="ml-auto shrink-0 font-semibold text-cobalt">Copied</span>
      </div>
      <p className="mt-3 text-[13px] text-ink-faint">Friends can open it without an account. Your private notes stay hidden.</p>
    </div>
  );
}

function HealthIllustration() {
  const rows = [['How to center a div — CSS Tricks', true], ['Old course notes on Google Sites', false], ['MDN: Array.prototype.map()', true]];
  return (
    <ul className="rounded-xl border border-line bg-surface shadow-card">
      {rows.map(([title, ok]) => (
        <li key={title} className="flex items-center gap-3 border-b border-line px-4 py-3 text-sm last:border-b-0">
          <span className="min-w-0 flex-1 truncate font-medium">{title}</span>
          {ok ? (
            <span className="inline-flex items-center gap-1 text-[12px] text-ok"><Check className="size-3.5" /> Loads fine</span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-danger/10 px-2 py-0.5 text-[12px] font-semibold text-danger">
              <TriangleAlert className="size-3.5" /> Not loading
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

const FEATURES = [
  {
    icon: Search,
    title: 'Find it by any word you remember',
    body: 'Search looks through titles, page descriptions and your own notes. Matches are highlighted, so you can see why each result came up.',
    art: <SearchIllustration />,
  },
  {
    icon: FolderTree,
    title: 'Folders and tags, the way you already think',
    body: 'Give each folder a colour and drag links onto it from anywhere. Tags cut across folders, so “interview” can live in Backend and in DSA at the same time.',
    art: <FolderIllustration />,
  },
  {
    icon: Globe,
    title: 'Share a whole folder with one link',
    body: 'Turn any folder public to send your study list to a friend or post your reading list. Switch it back to private whenever you like.',
    art: <ShareIllustration />,
  },
  {
    icon: TriangleAlert,
    title: 'Know when a page disappears',
    body: 'Every night LinkVault checks your links and flags the ones that stopped loading, before you need them for an exam or an interview.',
    art: <HealthIllustration />,
  },
];

const STEPS = [
  ['Paste a link', 'From your browser, the Chrome extension or an imported bookmarks file.'],
  ['LinkVault fills in the card', 'Title, description, site icon and preview image are fetched for you. Add a folder, tags or a note.'],
  ['Find it again in seconds', 'Search, filter by tag, or press Ctrl K and type a few letters.'],
];

const FAQ = [
  ['Is LinkVault free?', 'Yes. It is an open-source project, so you can use it for free or run your own copy.'],
  ['Can other people see my links?', 'No. Your links are private to your account. Only folders you deliberately make public can be opened by others, and your notes are never shown on public pages.'],
  ['Can I bring my existing bookmarks?', 'Yes. Export your bookmarks from Chrome, Edge or Firefox as an HTML file and import it. Your folders come along too, and duplicates are skipped.'],
  ['Does it work on my phone?', 'Yes. Open LinkVault in your phone’s browser and the layout switches to a phone-friendly version with a bottom menu.'],
  ['What happens if a website goes offline?', 'The nightly check marks it as “Not loading” and it appears in the Broken list, so you can replace or delete it.'],
  ['Can I get my data out?', 'Any time. Export everything as JSON, CSV or a bookmarks file that browsers can import.'],
];

export default function Landing() {
  const { user } = useAuth();
  return (
    <div className="min-h-screen">
      <Nav />

      <main>
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-5 pt-14 pb-20 md:pt-20 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-16">
          <div>
            <h1 className="max-w-[13ch] text-[44px] leading-[1.02] font-bold tracking-[-0.035em] sm:text-[64px]">
              Every link you save, filed and findable.
            </h1>
            <p className="mt-6 max-w-[46ch] text-lg leading-relaxed text-ink-soft">
              Paste a URL and LinkVault fetches its title and preview, files it in a folder,
              and finds it again when you search, even months later.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/signup" className="btn btn-primary px-6 py-3 text-[15px]">Create your vault</Link>
              {!user && <TryDemoButton className="btn btn-quiet px-6 py-3 text-[15px]">Try the demo</TryDemoButton>}
            </div>
            <p className="mt-5 text-sm text-ink-faint">Free and open source. The demo needs no sign-up.</p>
          </div>
          <HeroDemo />
        </section>

        {/* Features */}
        <section id="features" className="border-y border-line bg-surface/60 py-20">
          <div className="mx-auto max-w-6xl px-5">
            <h2 className="max-w-[22ch] text-[34px] leading-tight font-bold tracking-tight sm:text-[42px]">
              Built for the hundreds of tabs you meant to come back to
            </h2>
            <div className="mt-14 grid gap-16">
              {FEATURES.map((f, i) => (
                <div key={f.title} className="grid items-center gap-8 md:grid-cols-2 md:gap-14">
                  <div className={i % 2 ? 'md:order-2' : ''}>
                    <f.icon className="size-6 text-cobalt" strokeWidth={2} />
                    <h3 className="mt-4 text-2xl font-semibold tracking-tight">{f.title}</h3>
                    <p className="mt-3 max-w-[52ch] leading-relaxed text-ink-soft">{f.body}</p>
                  </div>
                  <div className={i % 2 ? 'md:order-1' : ''}>{f.art}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How it works — a real sequence, so numbered */}
        <section id="how" className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="text-[34px] font-bold tracking-tight sm:text-[42px]">How it works</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {STEPS.map(([title, body], i) => (
              <li key={title} className="border-t-2 border-ink pt-5">
                <span className="font-display text-[44px] leading-none font-bold text-cobalt tabular-nums">{i + 1}</span>
                <h3 className="mt-4 text-xl font-semibold">{title}</h3>
                <p className="mt-2 leading-relaxed text-ink-soft">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Ways to save */}
        <section className="mx-auto max-w-6xl px-5 pb-20">
          <div className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-3">
            {[
              [Puzzle, 'Chrome extension', 'Save the page you are reading with one click, or press Ctrl Shift S.'],
              [ArrowDownToLine, 'Import your bookmarks', 'Bring years of browser bookmarks across in one upload, folders included.'],
              [Smartphone, 'On your phone', 'Open LinkVault in any mobile browser. The layout adapts, with a bottom menu.'],
            ].map(([Icon, title, body]) => (
              <div key={title} className="bg-surface p-7">
                <Icon className="size-6 text-ink" />
                <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-ink-soft">{body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-line py-20">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
            <h2 className="text-[34px] font-bold tracking-tight sm:text-[42px]">Questions</h2>
            <div className="divide-y divide-line border-y border-line">
              {FAQ.map(([q, a]) => (
                <details key={q} className="group py-1">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-[17px] font-semibold [&::-webkit-details-marker]:hidden">
                    {q}
                    <ChevronDown className="size-5 shrink-0 text-ink-faint transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="max-w-[62ch] pb-5 leading-relaxed text-ink-soft">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final call to action */}
        <section className="hero">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-5 py-16 md:flex-row md:items-center md:justify-between">
            <h2 className="max-w-[20ch] text-[32px] leading-tight font-bold tracking-tight">
              Start your catalog with the link you have open right now.
            </h2>
            <Link to="/signup" className="btn btn-warm px-6 py-3 text-[15px]">Create your vault</Link>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-sm text-ink-faint sm:flex-row sm:items-center sm:justify-between">
        <Logo className="text-base text-ink" markClassName="size-6" />
        <span>Built with React, Node.js, Express and PostgreSQL.</span>
      </footer>
    </div>
  );
}
