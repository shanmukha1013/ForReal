# ForReal

**Don’t just post it. Defend it.**

ForReal is a debate platform for meaningful conversation. Social feeds reward whoever is loudest; ForReal rewards whoever makes the better case. Members open a question, pick a side, back their argument with evidence, and let the community’s vote decide when the clock runs out.

> Challenge ideas. Defend your opinions. Respect the conversation.

![The landing page](docs/screenshots/01-landing.jpg)

---

## What it does

### Debates — the core of the product
- **Open a motion** with 2–4 sides, a category and a timer (1 hour to 1 week).
- **Evidence-required mode**: the creator can require every top-level argument to include a source link.
- **Vote and switch**: members take a side and can change it while the debate is live. Vote counts update atomically and in real time for everyone in the room.
- **The floor**: arguments are labelled with the side they support, can cite a source, and can be filtered by side and sorted by *Newest* or *Strongest*.
- **Endorse strong points** (not your own). The most endorsed argument on each side is marked as the strongest.
- **Challenge this** quotes an argument so you can answer it directly, and **Needs proof** asks where an unsourced claim comes from. Both are ordinary replies, so they need nothing extra from the API.
- **Changed my mind**: moving your vote is a named action, not an undo.
- **Real numbers only**: participants, arguments per side, share of arguments with a source, replies and endorsements all come from the database.
- **A final record**: when the timer ends the debate closes automatically, the vote becomes the verdict (ties are reported honestly), the floor becomes read-only, and the creator is notified.
- Live updates over WebSockets: new arguments, replies, vote shifts and “drafting an argument…” typing indicators.

### Complaint Box
**Raise an issue. Make it visible. Build support. Drive change.**

- **Raise a complaint** about the police, a public office, a road, a school, a hospital or anything else around you: nine categories, a place, up to four photos or PDFs, and a preview before it is published. If somebody has already raised something similar, you see theirs first.
- **With your name or without it.** The account behind an anonymous complaint is never part of an API answer. Only an admin can look it up, has to give a reason, and every look is recorded.
- **Build support**: support, comments with replies, save, follow, share. Every complaint has a page and a link that opens without an account.
- **Open → Under review → Action reported → Resolved, or Closed.** Authors can report that something was done, or withdraw. Only a moderator can take a complaint up, confirm that it is resolved, or reject it. The public history keeps what the author says, verified information, official responses and confirmed results apart.
- **Find it**: by category, status, place and words, sorted by latest, most supported, most discussed, recently updated or recently resolved. Every count comes from the database.
- **Safe for the people in it**: phone numbers, email and home addresses, ID and card numbers are refused; photos lose their location and camera data; PDFs and sensitive photos stay hidden until a moderator has looked at them.
- **Moderation on the record**: reports, evidence and removals each leave an entry, a removed complaint shows the reason, and nobody reviews their own. Criticism of an institution is not a reason to remove one.

### Around the debates
- **Feed** — short “talks” with images, Agree/Disagree/Like/Dislike reactions, comments, bookmarks, hashtags, safe auto-linked URLs and shareable talk pages.
- **Explore** — search across debates, people and talks; hashtags link straight into search.
- **Messages** — a full one-to-one chat, described below.
- **Notifications** — follows, comments, replies, endorsements, reactions, debate verdicts and news about your complaints, delivered live with an unread badge.
- **Profiles** — follow/unfollow, and tabs for a member’s debates, arguments and talks.
- **Introduction** — a ten-second film (claims without proof → ForReal → two sides, each with a source). It only plays when somebody asks for it, and never for visitors who prefer reduced motion.

### Chat
- **Messages that behave the way people expect**: sent, delivered and read ticks, typing and recording indicators, online and last seen, drafts, unread divider, and a “Try again” when something could not be sent.
- **Emoji everywhere**: a searchable picker with 1,800 emoji, large single emoji, and reactions with any of them.
- **Photos, documents and voice messages**, with captions, previews before sending, drag and drop, paste, and playback at 1×, 1.5× and 2×.
- **Reply, forward, edit (15 minutes), star, copy, delete for me or for everyone (48 hours)**, from a right click, a long press or a swipe.
- **Pin, mute, archive, mark as unread, clear, delete and block**, plus search inside one chat or across all of them.
- Not included: calls, group chats and end-to-end encryption. Messages are private to the two people in the chat, but the server can read them.

| | |
|---|---|
| ![All debates](docs/screenshots/02-debates.jpg) | ![A debate and its vote](docs/screenshots/03-debate.jpg) |
| ![Arguments side by side](docs/screenshots/04-arguments.jpg) | ![The introduction](docs/screenshots/05-intro.jpg) |

![The Complaint Box](docs/screenshots/10-complaints.jpg)

![The chat](docs/screenshots/08-chat.jpg)

<p align="center">
  <img src="docs/screenshots/06-mobile-debate.jpg" width="260" alt="A debate on a phone" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/07-mobile-arguments.jpg" width="260" alt="Arguments on a phone" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/09-mobile-chat.jpg" width="260" alt="A chat on a phone" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/11-mobile-complaint.jpg" width="260" alt="The history of a complaint on a phone" />
</p>

<p align="center"><sub>The people, debates and complaints in these screenshots are sample data from a local database.</sub></p>

---

## Design system

Six colours, each with a job. Everything else (hover states, borders, tints, muted text) is mixed from them.

| Token | Hex | Where it is used |
|---|---|---|
| `primary` dark green | `#2F4A36` | Logo, headings, buttons, the **For** side |
| `background` white | `#FFFFFF` | Page background, the **Against** side |
| `ivory` | `#E5E8CE` | Source added, strongest argument, buttons on dark green |
| `sage` | `#789575` | Changed my mind, illustrations, secondary accents |
| `terracotta` | `#B8593B` | **Needs proof** and **Challenge this** only. Not an error colour. |
| `text` near black | `#1A231C` | Body text |
| `muted` grey | `#6B7280` | Handles, times, counts and other second-level text |

- **Single source of truth:** `client/src/index.css` defines the tokens for colour, type, shape and motion, and removes Tailwind’s default palette, so a class like `bg-blue-500` generates no CSS.
- **Measured contrast (WCAG 2.2):** body text on white 16.1:1, green on white 9.8:1, muted text on white 4.8:1, terracotta on white 4.6:1. White on sage is only 3.3:1, so sage always carries near-black text.
- **Colour is never the only cue:** sides carry their label, errors use an icon, a border and a message next to the field that caused them.
- **The logo is FR**, two letters in a speech bubble (`components/ui/Logo.jsx`). The same shapes make the favicon, the app icons and the chat wallpaper.
- **Typography:** Schibsted Grotesk throughout, served from the app itself. Body text is 15px with a mouse and 16px on touch.
- **One shell, one menu:** `layouts/Sidebar.jsx` is the only side menu and takes no per-page options, so it has the same size and position on every route. Pages sit in `layouts/Page.jsx`, which sets the title bar, the width and the right-hand column. The `--shell-*` and `--page-*` tokens in `index.css` hold every layout size.
- **Three columns, one block:** menu, page and related things stand side by side in the middle of the window. Messages and a single debate use the room of the second and third column, so the outer edges are the same everywhere. A page is made of blocks and rows that run edge to edge and end in a hairline (`.block-x`, `.rows`, `.row`), not of floating cards.
- **One icon family:** every icon keeps the same line thickness at any size (`.lucide` in `index.css`). A chosen action fills its icon.
- **Motion explains something or it isn’t there:** the line under the tabs shows where you went, menus open from the control you pressed, and a button only says “Posted” after the server has confirmed it. All of it is reduced under `prefers-reduced-motion`.

---

## Architecture

```
client/  React 19 · Vite · Tailwind CSS v4 · React Router 7 · Zustand · Socket.IO client
server/  Node.js · Express 5 · MongoDB (Mongoose 9) · Socket.IO · JWT · Winston
```

```
Browser ──HTTPS──▶ Express API ──▶ MongoDB
   ▲                  │
   └──── WebSocket ◀──┘  (debate rooms, private user rooms, conversations)
```

- `server/app.js` builds the Express app (testable without a network port); `server/server.js` owns the process lifecycle — DB connection with retries, Socket.IO, a debate-lifecycle scheduler and graceful shutdown.
- `server/services/debateLifecycle.js` closes expired debates idempotently and flags debates that are ending soon.
- `client/src/layouts` holds the signed-in shell; `client/src/pages` are route-level, lazily loaded chunks inside it; shared primitives live in `client/src/components/ui`.

### Engineering highlights

**Authentication**
- Short-lived access tokens (15 min) kept in memory; rotating refresh tokens in an `httpOnly` cookie scoped to `/api/auth`.
- Refreshes are single-flight on the client, and the server allows a 60-second grace window for the previous token, so parallel requests and multiple tabs never sign each other out.
- Changing a password requires the current password.

**Security**
- Helmet, a CORS allow-list (including the project’s own Vercel preview URLs), global and credential-specific rate limits, and `trust proxy` for correct client IPs behind a PaaS.
- NoSQL-injection sanitiser compatible with Express 5; search input is regex-escaped; evidence links accept only `http(s)` URLs.
- Socket rooms are authorised from the verified token — a client cannot join another user’s private room or a conversation it is not part of.
- Uploads are validated by MIME type with server-generated filenames; user content is always rendered as text.
- Evidence is checked by its content, not its name, and photos are rebuilt without metadata on the server as well. Files are served only to people who may see them.
- Who may change a complaint is decided on the server for every request; the app only hides what would be refused. Limits per account apply to raising, commenting, supporting and reporting.
- Public profiles and author payloads never include email addresses or password hashes.

**Data integrity and performance**
- Vote, reaction, bookmark, endorsement and comment counters use atomic `$inc` updates (no read-modify-write races).
- The viewer’s own reactions, bookmarks and endorsements are attached with batched `$in` queries instead of one query per item.
- Cursor pagination for feeds and messages; indexes for timelines, debate lists and arguments.
- Lists join their authors inside MongoDB, and independent reads run side by side, so a page costs as few database round trips as possible.
- The client remembers what it last showed (`client/src/lib/cache.js`): pages are drawn at once and refreshed behind the scenes. The copy belongs to one account and is wiped on sign-out.
- When the server is asleep or restarting, reads are repeated and the page loads by itself as soon as it answers.
- The client is split per route. Socket.IO loads only after sign-in, and the animation library loads only while the intro plays. The emoji picker loads when it is first opened.

---

## Getting started

**Requirements:** Node.js 20+ and a MongoDB connection string (local or Atlas).

```bash
git clone https://github.com/shanmukha1013/ForReal.git
cd ForReal

# API
cd server
cp .env.example .env        # then fill in MONGODB_URI and JWT_SECRET
npm install
npm run dev                 # http://localhost:5000  (health: /api/health)

# Web app (second terminal)
cd client
npm install
npm run dev                 # http://localhost:5173
```

### Environment variables

`server/.env` (see `server/.env.example`)

| Variable | Required | Description |
|---|---|---|
| `MONGODB_URI` | yes | MongoDB connection string |
| `JWT_SECRET` | yes | Long random string used to sign access tokens |
| `CLIENT_URL` | yes | Allowed browser origin(s), comma-separated |
| `JWT_REFRESH_SECRET` | no | Defaults to a value derived from `JWT_SECRET` |
| `PORT`, `NODE_ENV` | no | Default `5000` / `development` |

`client/.env` (see `client/.env.example`)

| Variable | Description |
|---|---|
| `VITE_API_URL` | API base URL, e.g. `http://localhost:5000/api` |
| `VITE_SOCKET_URL` | Socket/asset origin, e.g. `http://localhost:5000` |

---

## Scripts and quality checks

| Where | Command | What it does |
|---|---|---|
| `server/` | `npm test` | 64 API integration tests against an in-memory MongoDB (auth and session rotation, injection attempts, CORS, profiles, feed, debates, lifecycle, chat, complaints and their permissions) |
| `server/` | `npm run role -- <username> Moderator` | Makes somebody a `Moderator`, an `Admin` or a `User` again, in the database of `MONGODB_URI` |
| `server/` | `npm run dev` / `npm start` | Development (nodemon) / production server |
| `client/` | `npm run lint` | oxlint |
| `client/` | `npm run build` | Production build |

CI (`.github/workflows/ci.yml`) installs both packages, audits server dependencies, runs the API tests, lints and builds the client.

---

## Deployment notes

- **API** (e.g. Render): set the environment variables above; `NODE_ENV=production` enables secure, cross-site refresh cookies. Health check path: `/api/health`.
- **Web app** (e.g. Vercel): set `VITE_API_URL` and `VITE_SOCKET_URL` to the API origin. `client/vercel.json` provides SPA rewrites and long-term caching for hashed assets.
- **Appoint a moderator.** A new database has none, and nothing in the app or its API can grant the role. Until somebody has it, complaints can be raised, supported and discussed, but reports and hidden evidence wait, and nothing can be marked as under review or resolved. Run `npm run role` once with the production `MONGODB_URI`.
- Files sent in a chat (up to 8 MB each) are stored in MongoDB, so they survive redeploys, are only served to the two people in the chat, and count towards the database’s storage limit. Evidence in the Complaint Box (up to four files of 5 MB) is stored the same way. Videos need object storage first and are not accepted.
- Host the API and the database in the same region. Every query waits for the trip between them.
- Profile pictures and feed images are stored on the API server’s disk. On hosts with ephemeral filesystems (such as Render’s free tier) they are lost on redeploy; production use should move uploads to object storage.

---

## Project structure

```
client/src/
  components/ui        design-system primitives (Button, Field, Modal, Avatar, …)
  components/feed      talks: composer, card, reactions, comments
  components/intro     the ten-second introduction
  features/chat        chat list, thread, composer, emoji, voice messages
  features/complaints  the Complaint Box: card, form, filters, history, moderation
  features/debates     debate card, voting, verdict, arguments and replies
  features/landing     the example debate and the marks explorer
  pages                route-level screens (lazy-loaded)
  services, store, hooks, lib
server/
  controllers, routes, models, middleware
  services             debate lifecycle, notifications, messaging, complaints
  config               environment, database, rules for debates and complaints
  scripts              giving somebody the moderator role
  sockets              authenticated Socket.IO rooms and presence
  tests                API integration tests
```
