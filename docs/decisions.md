# Decisions log

Decisions made by the project owner (Bhoomi), recorded 2026-12-13.

| # | Decision | Reason |
|---|----------|--------|
| 1 | Migrate the frontend to **Vite + React 18** (Phase 7) | CRA 3 needs `--openssl-legacy-provider` on current Node; most components are being rewritten anyway |
| 2 | Replace the 1.8 MB compiled CSS with a small **custom CSS design system** (CSS variables; teal, green, white, navy) | Easier to maintain and explain |
| 3 | Auth token: **short-lived JWT in an httpOnly, SameSite cookie**, Vite dev proxy, **CSRF protection** (double-submit token + Origin check) | Token is not readable by JavaScript (limits XSS impact) |
| 4 | **Fresh repository**, private first, no inherited git history; env files, logs, backups excluded | Old history contained committed `.env` files |
| 5 | **No `organPreferences` field** in the first version | Minimise sensitive data |
| 6 | **One donor-interest registration per user**, enforced by a database unique constraint; users may edit eligible registrations and withdraw. Rules for re-registering after withdrawal: *to be defined in Phase 3* | Prevent duplicates; keep rules explicit |
| 7 | Separate Atlas database `organease_dev`, dedicated least-privilege user, restricted network access | Legacy data is e-commerce test data; no migration |
| 8 | Legacy backend deleted in Phase 1 **after** the `legacy-baseline` tag exists | Fully recoverable from git |
| 9 | Phase 1 `env.js` and `errorHandler.js` are implemented by the owner in Code0, against tests supplied in advance | Honest Code0 evidence |

## Open items

- Verify the licence of the upstream e-commerce project (see NOTICE).
- Review `Data Privacy.pdf` (excluded from this repo) and decide whether it is yours to publish.
- Confirm the Braintree sandbox keys are revoked (owner action; not verified by the assistant).
- Phase 3: define the re-registration rule after withdrawal.
