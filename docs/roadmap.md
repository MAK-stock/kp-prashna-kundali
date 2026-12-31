# Roadmap

Initial implementation and validation checklist for the KP Prashna Kundali app.

## Core validation

- [ ] Accept only whole-number Prashna numbers from 1 through 249, inclusive.
- [ ] Reject empty, fractional, non-numeric, and out-of-range values with a clear, accessible validation message.
- [ ] Add focused tests for the lower and upper boundaries and invalid inputs.

## Single-asking guard

- [ ] Require one sincere, specific question for each selected 1-249 number.
- [ ] Prevent reuse of a number for a different question within the app's defined session or submission flow.
- [ ] Explain the guard before submission and provide a clear recovery path for accidental duplicate or unclear asks.

## Ayanamsa and calculation transparency

- [ ] Track the ayanamsa variant used for every calculation (KP-New or legacy KP).
- [ ] Show the active variant in the result and retain enough calculation metadata to make results reproducible without storing secrets.
- [ ] Detect and disclose proximity to sub-border boundaries; avoid presenting borderline values as certain.

## Disclaimers and user safety

- [ ] Display that results are probabilistic guidance, not guaranteed predictions or professional advice.
- [ ] State that the app is not a substitute for medical, legal, financial, or emergency services.
- [ ] Keep disclaimers visible with results and avoid overstating certainty.

## Deployment hygiene

- [ ] Keep API keys and other secrets in Cloudflare environment variables/secrets; never commit them to Git.
- [ ] Keep only non-secret variable names and placeholders in any environment example file.
