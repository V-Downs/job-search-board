# Security

This is a single-user app: one password protects one board. Please read the "Security notes" section of the README before deploying it.

## Reporting a problem

Please do not open a public issue for a security problem. Use GitHub's private vulnerability reporting (the repository's **Security** tab, then **Report a vulnerability**). Include what you found, how to reproduce it, and what you think the impact is.

## What is in scope

The API (`api/`, `lib/`), the Node server (`bin/start.js`), the board page (`index.html`) and the deploy templates. Problems in Vercel, Render, DigitalOcean or your database provider are theirs to fix.

## Keeping your own deploy safe

- Use a long, unique `APP_PASSWORD`, and set `SESSION_SECRET` to a long random value.
- Never commit `.env` files.
- Keep dependencies current (`npm audit`).
