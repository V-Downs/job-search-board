# Setup prompt: DigitalOcean

Paste this into Claude Code or Codex, from the root of this repo.

---

Set up this repo as my own Job Search Board on DigitalOcean App Platform, with a Postgres database. Read `AGENTS.md` first and follow its rules.

The repo has `.do/deploy.template.yaml`, which describes a Node web service and a development Postgres database, wired together with `DATABASE_URL`. This setup has not been tested end to end, so tell me if anything in it looks wrong.

1. Read `.do/deploy.template.yaml`. Check the `repo_clone_url` points at my GitHub repo, and fix it if it still says `YOUR-USER` (ask me for my username).
2. Check this repo is on my GitHub account and public, because the Deploy to DigitalOcean button only supports public repos. If it is not pushed yet, tell me and ask whether to create the repo and push. Do not push without my yes.
3. Tell me the cost before I create anything: the web service uses the `apps-s-1vcpu-0.5gb` size and the development database is a paid add-on. Ask me to check DigitalOcean's current pricing, since there is no free tier for a Node service.
4. Give me the link to create it: `https://cloud.digitalocean.com/apps/new?repo=<my repo URL>/tree/main`. Creating the app, connecting my GitHub and choosing my password are things I click through myself. Do not try to do it for me. Remind me to replace the placeholder password with my own long one.
5. After I say it is deployed, ask for the app URL and check that `GET /healthz` returns `{"ok":true}` and `GET /api/session` returns `{"mode":"server","authed":false}`. If it returns `demo`, the database did not connect; look at the app's runtime logs and check that `DATABASE_URL` resolved to a real connection string and not the literal text `${db.DATABASE_URL}` (do not print its value).
6. My password is the one I chose in step 4. Do not ask me to paste it into the chat. I can change it any time under the app's Settings, then Environment Variables (`APP_PASSWORD`).
7. Then offer to fill the board from my email and keep it updated. If I say yes, follow `prompts/fill-leads.md`, then `prompts/schedule-leads.md`.

Do not commit anything unless I ask.
