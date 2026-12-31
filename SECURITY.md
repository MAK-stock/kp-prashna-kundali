# Security Policy

## Secrets and configuration

- Never commit API keys, tokens, passwords, private keys, or database credentials to Git.
- Store API keys and other deployment secrets in Cloudflare environment variables/secrets. Do not expose secret values in client-side code or logs.
- Keep local environment files out of version control; `.env.example` may document variable names using non-secret placeholders only.
- If a secret is committed, revoke or rotate it immediately. Removing it in a later commit does not make it safe.

## Reporting a vulnerability

Please report suspected security vulnerabilities privately to the repository maintainers rather than opening a public issue. Include the affected component, impact, and steps to reproduce when safe to do so. Allow maintainers reasonable time to investigate and remediate before public disclosure.

## Data and safety

Do not submit sensitive personal information. Prashna results are informational and probabilistic, not professional, medical, legal, financial, or emergency advice.
