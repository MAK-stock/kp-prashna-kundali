# KP Prashna Kundali App

Horary (Prashna) web app starter based on Prof. K.S. Krishnamurti's 1–249 system. It uses a Cloudflare Worker to serve static assets and a D1 database for submissions, the single-asking guard, and rate limits. It is designed to fit Cloudflare's free tier; provider quotas and terms can change.

## Guardrails
- One sincere, specific question per 1–249 number for each anonymous visitor.
- Probabilistic guidance only; never store secrets or DB credentials in this repo.
- Track KP ayanamsa version (`KP-New` vs. `legacy-KP`) and sub-border proximity.
- The included ephemeris provider is a mock. It returns the v1 response shape but does not calculate astronomical positions.

## Local development

1. Install or run Wrangler with `npx wrangler`.
2. Create the D1 database with `npx wrangler d1 create kp-prashna-kundali`, then replace the placeholder `database_id` in `wrangler.toml` with the returned ID.
3. Initialize the local D1 database: `npx wrangler d1 execute kp-prashna-kundali --local --file=./schema.sql`.
4. Create an untracked `.dev.vars` file containing `RATE_LIMIT_SECRET="<at-least-32-random-characters>"`. Generate a unique value locally; do not commit it.
5. Run `npx wrangler dev` and open the local URL Wrangler prints.

For deployment, apply the schema to the remote database with `npx wrangler d1 execute kp-prashna-kundali --remote --file=./schema.sql`, set the secret interactively with `npx wrangler secret put RATE_LIMIT_SECRET`, and deploy with `npx wrangler deploy`. Cloudflare account credentials, API keys, and secrets belong in Cloudflare environment variables/secrets, never Git.

The D1 guard stores a keyed HMAC digest of Cloudflare's client IP (not the raw IP) and permits each visitor digest to use a horary number once. The D1 rate limit permits up to 10 submissions per visitor per UTC hour. Rotating `RATE_LIMIT_SECRET` changes visitor digests and resets these guard identities. Questions and supplied locations are stored in D1; avoid submitting sensitive personal information.
