# ⛓ LinkVault

**Save links once. Find them forever.**

LinkVault is a full-stack bookmark manager built with **React, Node.js, Express and PostgreSQL**. Paste a URL and it automatically fetches the page title, description, favicon and preview image. Organize links into folders and tags, search everything with full-text search, share folders publicly, import your browser bookmarks, and let a background job find links that have died.

![LinkVault dashboard](docs/screenshot.png)

| Landing page | Dark mode | Phone |
|---|---|---|
| ![Landing](docs/landing.png) | ![Dark mode](docs/dark-mode.png) | ![Mobile](docs/mobile.png) |

## 🧰 Tech stack

| Layer | Tech |
|---|---|
| Frontend | React 19, Vite, React Router, Tailwind CSS v4, Motion (animations), cmdk (command palette), Lucide icons |
| Backend | Node.js, Express, Zod, JWT, bcrypt, node-cron |
| Database | PostgreSQL (full-text search with `tsvector` + GIN index) |
| Testing & DevOps | Jest, Supertest, Docker (multi-stage), GitHub Actions |
| Extension | Chrome Manifest V3 |

## 🎨 Design

LinkVault is designed as **a card catalog for the internet**: every saved link is an index card, and every folder is a drawer with a coloured tab.

- **Landing page** with a live hero demo: a URL types itself in, becomes a card, and gets filed into its folder
- **Animated login and signup**: split-screen layout, password strength meter, show/hide password, inline errors
- **Dashboard home**: a greeting, recently saved links, most opened links, folders, and an alert for links that stopped loading
- **Cards or list view**, **light and dark mode** (follows your system setting), **search highlights** with a yellow marker
- **Command palette** (`Ctrl K`): search every link, jump to any folder or tag, run actions
- **Drag a card onto a folder** in the sidebar to move it
- **Undo** for archiving, and confirmation dialogs instead of browser pop-ups
- **Phone-first layout**: fixed bottom tabs (Home, Links, +, Search, Folders), compact rows with thumbnails, swipeable folder tiles and filter chips, and a bottom sheet of big actions on every link (Open, Share, Copy, Favorite, Move to folder, Edit, Archive, Delete)
- Keyboard shortcuts: `/` search, `N` add link, `Ctrl K` command palette
- Respects the "reduce motion" accessibility setting

## 🧠 Smart cards (built for students)

LinkVault recognises what you saved and shows the facts that matter for it:

| Link | What the card shows | Where it comes from |
|---|---|---|
| YouTube video / Short / playlist | Thumbnail, **duration**, channel | The page's own data |
| LeetCode problem | **Easy / Medium / Hard**, problem number, topics | LeetCode's public GraphQL API |
| Codeforces, GeeksforGeeks, HackerRank, CodeChef… | Platform name | The URL |
| GitHub repo | **Stars**, main language, forks | GitHub's public REST API (`GITHUB_TOKEN` optional) |
| Article / blog post | **Reading time**, author | Counting the real text (menus and code blocks ignored) |
| PDF | File size | The server's response headers |
| Job posting (LinkedIn, Naukri, Internshala, Wellfound, Greenhouse, Lever…) | **Company, location, apply-by date** (red when 3 days or less) | The page's `JobPosting` structured data |

Every link also has a status, **To do → In progress → Done**, set with one tap on the circle. Filter by status and by type ("Videos to do", "Problems done"), and the home page shows what you're in the middle of under *Continue where you left off*.

Links saved before this feature existed, and imported bookmarks, are analysed in the background a few at a time.

## 📱 Install it like an app (PWA)

LinkVault is a **Progressive Web App**: it installs on a phone or computer from the browser, gets its own icon, opens full screen, and keeps working when you lose signal.

- **Android Share menu:** in YouTube, LinkedIn, Instagram or Chrome, tap **Share → LinkVault**. The link opens in a quick-save screen with your last folder already selected, so saving is one more tap.
- **Home-screen shortcuts:** long-press the icon for **Add link** and **Search**.
- **Offline:** the app still opens with no internet and shows a clear "You're offline" banner.
- **iPhone:** installs from Safari (Share → Add to Home Screen). iOS doesn't let other apps share into web apps yet.

<img src="docs/share.png" alt="Share to LinkVault screen" width="260" />

### Test it on your phone (before deploying)

Phones only install apps from an **https** address, so give your laptop a temporary one:

```powershell
# 1. Build the React app so Express serves it on port 4000
npm run build

# 2. Start the backend (database must be running)
npm run dev

# 3. In another terminal: install Cloudflare's free tunnel tool (one time) and start it
winget install --id Cloudflare.cloudflared
cloudflared tunnel --url http://localhost:4000
```

Cloudflare prints a link like `https://random-words.trycloudflare.com`. Open it in **Chrome on your phone**, log in, then tap **Install** on the home screen card (or Chrome menu ⋮ → **Install app**). Now share any YouTube video → **LinkVault**.

The tunnel link changes every time you restart it, so this is only for testing. Deploying gives you a permanent address.

> The service worker only runs in the production build (`npm run build`), not in the Vite dev server on port 5173.

## ✨ Features

**Core**
- 🔐 JWT authentication with short-lived access tokens + rotating refresh tokens (stored hashed)
- 🔗 Save a link → title, description, favicon and Open Graph image are scraped automatically
- 🧹 Smart duplicate detection (URL normalization strips `utm_*`, `fbclid`, `www.`, trailing slashes, etc.)
- 📁 Folders and 🏷️ tags (many-to-many), favorites, archive, personal notes
- 🔎 Full-text search (PostgreSQL `tsvector` + GIN index, ranked by relevance), filters, sorting, pagination

**Extras**
- 🌐 Public collections: share any folder at `/c/<slug>` (no login needed, private notes stay hidden)
- ⬆️ Import Chrome / Firefox / Edge bookmarks (HTML), folders included
- ⬇️ Export as JSON, CSV (formula-injection safe) or browser-compatible bookmarks HTML
- 🩺 Dead-link checker: scheduled cron job with limited concurrency, also triggerable on demand
- ⚡ Bulk actions (tag, move, favorite, archive, delete many links at once)
- 📊 Click tracking and stats (most-opened links, links added this week)
- 🧩 Chrome extension (Manifest V3): save the current tab in one click (`Ctrl+Shift+S`)

## 🛡️ Security highlights

| Risk | How it's handled |
|---|---|
| **SSRF** (users make the server fetch internal URLs) | DNS is resolved and private, loopback, link-local and cloud-metadata IPs (`169.254.169.254`) are blocked. Redirects are followed manually and re-checked at every hop. Timeout + 2 MB response cap. |
| Password storage | bcrypt (cost 12), constant-time-ish login to avoid user enumeration |
| Token theft | 15-minute access tokens; refresh tokens are random, stored as SHA-256 hashes, and rotated on every use (reuse fails) |
| Brute force | Rate limiting on auth routes and the whole API |
| Broken access control | Every query is scoped by `user_id`; tests verify users can't read or edit each other's data |
| SQL injection | Parameterized queries only |
| XSS | Helmet with a strict Content-Security-Policy; React escapes all user content; only `http(s)` URLs are rendered as links |
| CSV injection | Cells starting with `= + - @` are neutralized on export |
| Bad input | Zod validation on every body, query and route param |

## 🏗️ Architecture

```
React app (Vite) / Chrome extension
          │  REST + JWT
          ▼
   Express API ── helmet, CORS, rate limit, Zod validation
     │      │
     │      └── safeFetch (SSRF-safe) ──► external websites (metadata, link checks)
     ▼
 PostgreSQL ── users, links (tsvector), folders, tags, link_tags, refresh_tokens
     ▲
     └── node-cron job: dead-link checker
```

```
linkvault/
├── src/
│   ├── app.js               # Express app (middleware + routes)
│   ├── server.js            # Boot: migrate DB, start server + cron job, graceful shutdown
│   ├── config.js
│   ├── db/                  # pg pool, schema.sql, migrate script
│   ├── middleware/          # auth, validation, error handling
│   ├── routes/              # auth, links, folders, tags, public, transfer (import/export)
│   ├── services/            # safeFetch, metadata scraper, bookmarks parser, tags, links queries
│   ├── jobs/linkChecker.js  # scheduled dead-link checker
│   └── utils/
├── client/                  # React frontend (Vite + Tailwind)
│   └── src/
│       ├── pages/           # Dashboard, AuthPage, PublicCollection
│       ├── components/      # Sidebar, Topbar, LinkCard, EditLinkModal, AddLinkForm, FolderActions
│       ├── context/         # AuthContext (login state), ToastContext
│       ├── hooks/           # useDebounce
│       └── lib/api.js       # fetch wrapper with automatic token refresh
├── extension/               # Chrome extension (Manifest V3)
├── tests/                   # Jest + Supertest (unit + integration with real Postgres)
├── Dockerfile               # Multi-stage: builds React, then runs the API
├── docker-compose.yml
└── .github/workflows/ci.yml # Runs tests against Postgres + builds Docker image
```

## 🚀 Getting started

### Option A: Docker (easiest)
```bash
docker compose up --build
```
Open http://localhost:4000

### Option B: Run locally
Requirements: Node 20+ and PostgreSQL 14+.

```bash
npm install
cp .env.example .env          # then set DATABASE_URL and JWT_ACCESS_SECRET
createdb linkvault            # or create it in pgAdmin
npm run migrate
```

Then run the backend and frontend in two terminals:

```bash
npm run dev                   # terminal 1: API on http://localhost:4000
npm run dev:client            # terminal 2: React app on http://localhost:5173 (open this one)
```

(Run `cd client` then `npm install` once before the first `dev:client`.) In development, Vite forwards `/api` requests to the Express server, so there are no CORS issues.

**Production build:** `npm run build` builds React into `client/dist`, and `npm start` serves the app and API together from port 4000.

### Run the tests
```bash
createdb linkvault_test
npm test
```
66 tests cover auth, token rotation, access control, CRUD, search, filters, pagination, bulk actions, sharing, import/export, URL normalization and SSRF blocking.

### Install the Chrome extension
1. Open `chrome://extensions` and turn on **Developer mode**
2. Click **Load unpacked** and select the `extension/` folder
3. Click the LinkVault icon, log in, and save any page

## 📡 API reference

All routes are under `/api`. Protected routes need `Authorization: Bearer <accessToken>`.

| Method | Route | Description |
|---|---|---|
| POST | `/auth/register` | Create account → `{ user, accessToken, refreshToken }` |
| POST | `/auth/login` | Log in |
| POST | `/auth/refresh` | Exchange refresh token for a new pair (rotation) |
| POST | `/auth/logout` | Revoke refresh token |
| GET | `/auth/me` | Current user |
| GET | `/links` | List. Query: `search, tag, folderId (id or "none"), favorite, archived, status, sort (newest/oldest/title/popular), page, limit` |
| GET | `/links/stats` | Totals, broken count, most opened |
| GET | `/links/:id` | One link |
| POST | `/links` | `{ url, title?, notes?, folderId?, tags?, isFavorite? }` (auto-fetches metadata) |
| PATCH | `/links/:id` | Update fields / replace tags |
| DELETE | `/links/:id` | Delete |
| POST | `/links/:id/refresh` | Re-fetch page metadata |
| POST | `/links/:id/click` | Track an open |
| POST | `/links/bulk` | `{ ids, action: delete/archive/unarchive/favorite/unfavorite/move/addTags, folderId?, tags? }` |
| GET/POST | `/folders` | List (with counts) / create |
| PATCH/DELETE | `/folders/:id` | Rename, toggle `isPublic` / delete (links become unfiled) |
| GET | `/tags` | Tags with usage counts |
| PATCH/DELETE | `/tags/:id` | Rename / delete |
| GET | `/public/collections/:slug` | Public folder (no auth) |
| POST | `/transfer/import` | Multipart upload, field `file` (bookmarks HTML) |
| GET | `/transfer/export?format=json\|csv\|html` | Download all links |
| POST | `/link-check` | Check your links now |
| GET | `/health` | Health check |

Example:
```bash
curl -X POST http://localhost:4000/api/links \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"url": "https://github.com/expressjs/express", "tags": ["node", "backend"]}'
```

## 🗺️ Roadmap
- [ ] AI auto-tagging and 2-line summaries (LLM API)
- [ ] Semantic search with embeddings + `pgvector`
- [ ] Wayback Machine fallback for dead links
- [ ] Move metadata fetching to a Redis/BullMQ queue

## 📄 License
MIT
