# Job Search Board

A kanban board for a job search: who you are talking to, at which company, and what happens next. One HTML file, a small API, and an optional Postgres database. Deploy it to **Vercel, Render or DigitalOcean** in a few minutes and open it from any device, or hand the setup to your coding agent.

The board starts empty.

## Two modes

| | Demo mode | Database mode |
| --- | --- | --- |
| **Setup** | None. Open `index.html` or deploy as is | Connect a Neon database and set a password |
| **Where leads live** | Your browser's `localStorage` | Your Postgres database |
| **Across devices** | No | Yes |
| **Agents can add leads** | No | Yes, through the API |

The app picks the mode on its own: if `DATABASE_URL` is set it uses the database, otherwise it stays in demo mode. Either way it starts with an empty board.

## Deploy to Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FV-Downs%2Fjob-search-board&env=APP_PASSWORD&envDescription=The%20password%20that%20unlocks%20your%20board&project-name=job-search-board)

The button creates the project and asks for `APP_PASSWORD`. Then add the database:

1. In the Vercel dashboard, open your project, then **Storage**, then **Create Database** and pick **Neon** (Postgres). Connect it to the project. Vercel adds `DATABASE_URL` for you.
2. Make sure `APP_PASSWORD` is set (Settings, Environment Variables). Pick something long.
3. **Redeploy** so the new variables are picked up.
4. Open the site and sign in. The table is created on first use.

From the command line instead:

```bash
npm i -g vercel
vercel link
vercel install neon          # creates the database and adds DATABASE_URL
vercel env add APP_PASSWORD  # choose production, preview and development
vercel deploy --prod
```

Prefer to have an agent do it? Paste [`prompts/setup-vercel.md`](prompts/setup-vercel.md) into Claude Code or Codex.

## Deploy to Render

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2FV-Downs%2Fjob-search-board)

The repo's [`render.yaml`](render.yaml) is a Blueprint: it creates the web service and a Postgres database, connects them, and generates a random `APP_PASSWORD`. Click the button (or, in the dashboard, **New**, then **Blueprint**, and pick this repo), then read your password under the web service's **Environment** tab. Replace it with your own if you like.

The Blueprint uses Render's free plans by default. Free web services sleep when idle and free databases have limits, so check Render's current terms and switch `plan:` to a paid one if you want it always on and the data kept long term. Agent prompt: [`prompts/setup-render.md`](prompts/setup-render.md).

## Deploy to DigitalOcean

[![Deploy to DigitalOcean](https://www.deploytodo.com/do-btn-blue.svg)](https://cloud.digitalocean.com/apps/new?repo=https://github.com/V-Downs/job-search-board/tree/main)

[`.do/deploy.template.yaml`](.do/deploy.template.yaml) describes a Node web service and a development Postgres database, connected through `DATABASE_URL`. The button only works with a **public** repo. When it asks for `APP_PASSWORD`, replace the placeholder with your own long password.

**This costs money.** DigitalOcean's free tier covers static sites only, so the web service (the `apps-s-1vcpu-0.5gb` size) and the development database are both paid. Check [App Platform pricing](https://docs.digitalocean.com/products/app-platform/details/pricing/) before you create it.

**Untested.** This template follows DigitalOcean's docs but has not been deployed end to end. If `GET /api/session` returns `demo`, check the app's runtime logs and that `DATABASE_URL` holds a real connection string and not the literal text `${db.DATABASE_URL}`.

Agent prompt: [`prompts/setup-digitalocean.md`](prompts/setup-digitalocean.md).

## Anywhere else

Any host that runs Node 20 or newer and gives you a Postgres connection string works. Set `DATABASE_URL` and `APP_PASSWORD`, then run `npm install && npm start`. The server listens on `PORT` (default 3000) and has a health check at `/healthz`.

## The landing page

[`site/`](site/) is a one-page site with deploy buttons for all three platforms and copy-and-paste prompts for your agent. Put your repo URL in `site/config.json`, then build it:

```bash
npm run build:site
```

To build it and preview it at http://localhost:4179, run `npm run site`. Building writes `site/index.html` and `site/agent.md` from the prompts in `prompts/`. Host the `site/` folder anywhere static (GitHub Pages, Vercel, Netlify). Set `siteUrl` in the config so the page shows the real address of `agent.md`.

## Fill it from your own inbox

[`prompts/fill-leads.md`](prompts/fill-leads.md) is a prompt that has an agent read the messages and calendar you give it access to, and add leads through the API. It asks before reading anything private.

## The API

All requests need to be signed in: the browser uses a cookie, and agents send `Authorization: Bearer <APP_PASSWORD>`. Send JSON with `Content-Type: application/json`.

| Request | What it does |
| --- | --- |
| `GET /api/leads` | `{ "leads": [...] }`, in board order |
| `POST /api/leads` | Add one lead, a list, or `{ "leads": [...] }` (up to 500). Returns `{ created, skipped }` |
| `PATCH /api/leads?id=ID` | Change some fields of one lead |
| `DELETE /api/leads?id=ID` | Remove one lead |
| `PATCH /api/leads` | What the web app uses to sync: `{ "upsert": [...], "remove": ["id"] }` |
| `GET /api/settings` | `{ "title": "..." }`, or `{ "title": null }` for the default |
| `PATCH /api/settings` | `{ "title": "My 2027 Search" }` sets the board title (up to 60 characters); an empty title restores the default |
| `GET /api/session` | `{ "mode": "demo" }`, `{ "mode": "server", "authed": false }` or `{ "mode": "needs-password" }` |

A lead looks like this. A lead needs a `company` or a `person`; everything else is optional, and unknown fields are ignored.

```json
{
  "company": "Quillbright",
  "person": "Maya Lindqvist, recruiter",
  "role": "Senior Product Designer",
  "status": "scheduled",
  "source": "Email",
  "next": "Intro call on video",
  "at": "2027-01-12T10:30",
  "when": "Replied 3 days ago",
  "notes": "Bring the case study"
}
```

`status` is one of `leads`, `waiting`, `scheduled`, `interviewing`, `closed` (anything else becomes `leads`). `at` is a local date and time as `YYYY-MM-DDTHH:MM`, or empty.

```bash
curl -X POST https://YOUR-SITE.vercel.app/api/leads \
  -H "Authorization: Bearer $APP_PASSWORD" -H "Content-Type: application/json" \
  -d '{"company":"Quillbright","person":"Maya Lindqvist","status":"leads"}'
```

## Run it locally

Demo mode needs nothing:

```bash
python3 -m http.server 8000
```

To run with the API and a database, point it at any Postgres:

```bash
npm install
DATABASE_URL=postgres://user:pass@localhost:5432/jobsearch APP_PASSWORD=choose-a-long-one npm start
```

On Vercel, `vercel dev` runs the functions instead; use `vercel env pull .env.local` first.

## Tests

```bash
npm install
npm test
```

Use Node 20 or newer. The tests start the real server against an in-memory Postgres (PGlite) and cover sign-in, the API, input cleaning, security headers and the lockouts. They take a couple of minutes.

## Security notes

This is built for one person's board, not a multi-user app.

- **One password.** The API refuses to run if a database is connected but `APP_PASSWORD` is not set, so a public URL is never left open.
- **Login cookie** is signed, `HttpOnly`, `SameSite=Lax` and `Secure` on HTTPS, and lasts 30 days. Set `SESSION_SECRET` to a long random value (Render does this for you): it keeps the cookie from being used to guess your password offline, and lets you rotate the password without signing yourself out.
- **Bearer token.** Anyone holding `APP_PASSWORD` can use the API. Do not paste it into places you do not control.
- **Guessing.** Passwords must be at least 10 characters. A wrong password waits half a second, and 8 wrong tries in 15 minutes from one address pauses that address, whether they come through the sign-in form or as a bearer token. The count is kept in memory per server instance, so it is best effort; a long password is the real protection.
- **Your data stays with you.** Each deploy has its own database. Nothing is sent to anyone else, and the page loads two fonts from Google Fonts (remove the two `<link>` tags to avoid that).
- **Database connection.** Private-network database URLs (Render internal hosts) connect without TLS; everything else is encrypted. Add `?sslmode=verify-full` to `DATABASE_URL` if you want the certificate checked too.

## Make it yours

- **Title:** click it on the page to rename it. In database mode it is saved to the database, so every device shows the same one; in demo mode it is kept in your browser. The default is `DEFAULT_TITLE` in `index.html`.
- **Stages:** edit `COLS` in `index.html` and `STAGES` in `lib/leads-handler.js`. Rename labels rather than ids; the summary numbers and the calendar logic use them.
- **Logos:** put an image in a `logos/` folder and map the lower-case company name to it in `LOGOS`. Cards without one show initials. Only use logos you have the right to use.
- **Theme:** light, dark or auto, and an accent colour, from the button in the nav. Presets are in `PRESETS`; the dark palette is the `:root[data-theme="dark"]` block.

## What is in the box

```
index.html            the whole app
api/                  the endpoints: leads, settings, session (Vercel runs these directly)
bin/start.js          a small Node server for Render and anywhere else
lib/                  database client, auth, and the endpoint logic
db/schema.sql         the table, for reference (the API creates it for you)
render.yaml           Render Blueprint: web service and Postgres
.do/                  DigitalOcean App Platform template (the Deploy to DigitalOcean button)
prompts/              setup prompts for each platform, and a fill-my-board prompt
site/                 the landing page (build it with npm run build:site)
AGENTS.md             notes for coding agents (CLAUDE.md points to it)
```
