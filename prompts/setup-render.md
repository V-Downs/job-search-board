# Setup prompt: Render

Paste this into Claude Code or Codex, from the root of this repo.

---

Set up this repo as my own Job Search Board on Render, with a Postgres database. Read `AGENTS.md` first and follow its rules.

The repo has a `render.yaml` Blueprint that creates a web service and a Postgres database and wires them together. It also generates a random `APP_PASSWORD`. You should not need to change it.

1. Check `render.yaml` is valid. If the Render CLI is installed, run `render blueprints validate`. If it is not, read the file and check it by eye, and tell me you could not run the validator.
2. Check this repo is on my GitHub account, because Render deploys from a connected repo. If it is not pushed yet, tell me and ask whether to create the repo and push. Do not push without my yes.
3. Tell me the plan names in `render.yaml` (free or paid) and remind me that free web services sleep when idle and free databases have limits, so I can decide before creating anything.
4. Give me the link to create it: `https://render.com/deploy?repo=<my repo URL>`. Creating the services and connecting my GitHub is something I click through myself. Do not try to do it for me.
5. After I say it is deployed, ask for the service URL and check that `GET /healthz` returns `{"ok":true}` and `GET /api/session` returns `{"mode":"server","authed":false}`. If it returns `demo`, the database did not connect; look at the service logs and the `DATABASE_URL` variable (without printing its value).
6. Tell me how to get my password: Render dashboard, the web service, Environment, `APP_PASSWORD`. Do not ask me to paste it into the chat. Remind me I can replace it with my own.
7. Then offer to fill the board from my email and keep it updated. If I say yes, follow `prompts/fill-leads.md`, then `prompts/schedule-leads.md`.

Do not commit anything unless I ask.
