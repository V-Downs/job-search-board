# Job Search Board

A kanban board for tracking a job search. One HTML file (`index.html`) plus a small Node API. No framework and no build step for the app. Keep it that way. It runs on Vercel, Render, DigitalOcean, or anywhere Node runs.

## Layout

- `index.html` holds the markup, CSS and JS. It runs in two modes, picked at startup by calling `GET /api/session`: **demo** (saved in `localStorage`) or **server** (saved through `/api/leads`).
- `api/leads.js` and `api/session.js` are plain `(req, res)` handlers. Vercel runs them as functions; `bin/start.js` runs the same handlers in a Node server for Render and local use. Do not rename `bin/start.js` to `server.js` or `index.js`: Vercel may then treat it as the whole app.
- The real logic is in `lib/leads-handler.js`, `lib/settings-handler.js` and `lib/auth.js`. `lib/db.js` is the only database code: it wraps `pg` in a `sql` tagged template, and picks TLS from the connection string.
- `render.yaml` is the Render config and `.do/deploy.template.yaml` is the DigitalOcean one. `prompts/` holds the agent prompts, and `site/` is the landing page, built from them by `npm run build:site`. Edit `prompts/` and `site/index.src.html`, never the generated `site/index.html` or `site/agent.md`.
- `db/schema.sql` documents the one table. The API creates it on first use.

## Commands

```bash
npm install
python3 -m http.server 8000     # demo mode, no API
DATABASE_URL=... APP_PASSWORD=... npm start   # the real server, against any Postgres
vercel dev                      # Vercel's runtime (needs `vercel link` and `vercel env pull .env.local`)
npm run build:site              # rebuild the landing page
```

`npm test` runs `test/e2e.mjs`: it starts the real `bin/start.js` against PGlite (a Postgres wire-protocol server, a dev dependency) and checks auth, the API, headers and lockouts. It takes a couple of minutes. If you change `lib/` or `bin/`, run it; do not mock SQL.

## The API

Auth is a signed cookie (browser) or `Authorization: Bearer <APP_PASSWORD>` (agents). Mutating requests must send `Content-Type: application/json`.

- `GET /api/leads` returns `{ leads }` ordered by `pos`.
- `POST /api/leads` takes a lead, an array, or `{ leads }` and returns `{ created, skipped }`. New leads go to the end.
- `PATCH /api/leads?id=ID` merges fields into one lead. `DELETE /api/leads?id=ID` removes it.
- `GET /api/settings` and `PATCH /api/settings` read and set board-wide settings. Today that is `{ title }` (60 characters, empty restores the default).
- `PATCH /api/leads` with `{ upsert, remove }` is the web app's sync. Do not use it to add leads from scripts; use `POST`.
- Lead fields: `company`, `person`, `role`, `status` (`leads|waiting|scheduled|interviewing|closed`), `source`, `next`, `at` (`YYYY-MM-DDTHH:MM`, local time, or empty), `when` (free text), `notes`. A lead needs a `company` or a `person`.

## Rules

- **Secrets.** Never commit `.env*` files or print `APP_PASSWORD`, `SESSION_SECRET` or `DATABASE_URL` into files, logs or chat. Set them with `vercel env add`.
- **Fail closed.** If `DATABASE_URL` is set and `APP_PASSWORD` is not, the API must refuse requests. Do not add a bypass.
- **Real data stays out of the repo.** Do not put real names, emails, phone numbers or links into code, docs, tests or commit messages.
- **Ask before** deploying to production, creating or deleting a database, or reading someone's email, messages or calendar.
- Keep runtime dependencies minimal. `pg` is the only one; the PGlite packages are for tests only, and the deploy files install with `--omit=dev`.
- `bin/start.js` serves only `index.html` and `logos/`. Never widen that to the repo root; it would expose source and config.
- UI motion is deliberate and small: ease-out, `transform` and `opacity` only, and it respects `prefers-reduced-motion`. Match that when adding any.
