# Setup prompt: Vercel

Paste this into Claude Code or Codex, from the root of this repo.

---

Set up this repo as my own Job Search Board on Vercel, with a Neon Postgres database. Read `AGENTS.md` first and follow its rules.

1. Check that the Vercel CLI is installed and that I am logged in (`vercel whoami`). If not, stop and tell me what to run.
2. Link the project (`vercel link`), and tell me the project name and team before going further.
3. Create the database with `vercel install neon`. Do not create it any other way, and do not run it a second time if it appears to have worked; check with `vercel storage status` first.
4. Generate a long random password. Add it as `APP_PASSWORD` for production, preview and development with `vercel env add`, piping the value in. Do not write it to any file and do not print it in the transcript. Tell me to read it from the Vercel dashboard (Settings, Environment Variables) or to set my own there.
5. Ask me before deploying. Then run `vercel deploy --prod`.
6. Check that it worked: `GET /api/session` on the deployed URL should return `{"mode":"server","authed":false}`. If it returns `needs-password`, the variable did not reach the deployment, so redeploy.
7. Tell me the URL and what to do next: open it, sign in, and press Add Lead to start.
8. Then offer to fill the board from my email and keep it updated. If I say yes, follow `prompts/fill-leads.md`, then `prompts/schedule-leads.md`.

Do not commit anything unless I ask.
