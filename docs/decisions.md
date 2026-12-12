# Decisions log

Decisions made by the project owner (Bhoomi), recorded 2026-12-13.

| # | Decision | Reason |
|---|----------|--------|
| 1 | Migrate the frontend to **Vite + React 18** (Phase 7) | CRA 3 needs `--openssl-legacy-provider` on current Node; most components are being rewritten anyway |
| 2 | Replace the 1.8 MB compiled CSS with a small **custom CSS design system** (CSS variables; teal, green, white, navy) | Easier to maintain and explain |
| 3 | Auth token: **short-lived JWT in an httpOnly, SameSite cookie**, Vite dev proxy, **CSRF protection** (double-submit token + Origin check) | Token is not readable by JavaScript (limits XSS impact) |
| 4 | **Fresh repository**, private first, no inherited git history; env files, logs, backups excluded | Old history contained committed `.env` files |
| 5 | **No `organPreferences` field** in the first version | Minimise sensitive data |
| 6 | **One donor-interest registration per user**, enforced by a database unique constraint; users may edit while `pending` and withdraw while `pending` or `under_review`. Rules for re-registering after withdrawal: *to be defined in Phase 3* | Prevent duplicates; keep rules explicit |
| 7 | Separate Atlas database `organease_dev`, dedicated least-privilege user, restricted network access | Legacy data is e-commerce test data; no migration |
| 8 | Legacy backend deleted in Phase 1 **after** the `legacy-baseline` tag exists | Fully recoverable from git |
| 9 | Phase 1 `env.js` and `errorHandler.js` are implemented by the owner in Code0, against tests supplied in advance | Honest Code0 evidence |

## Canonical vocabulary

Reference terms already approved in [architecture.md](architecture.md) on 2026-12-13. This
section records terminology only; it adds no new scope or decisions.

- **Donor registration statuses:** `pending`, `under_review`, `reviewed`, `rejected`,
  `withdrawn`. `reviewed` means an administrator reviewed the submission and must never
  be presented as eligibility, verification, or medical clearance.
- **Donor registration fields:** `declaration` and its server-set `acceptedAt`, optional
  `note` (500 characters, no medical information), and admin-only `reviewNote`,
  `decidedBy`, `decidedAt`. No `contactEmail` and no `consentToContact`: contact uses the
  account email.
- **Assistance request topics:** `donation_process`, `documentation`, `official_guidance`,
  `other`. `official_guidance` replaces any hospital-referral wording; status history is
  append-only and admin-only, as are `status` and `adminNote`.
- **Medical scope:** OrganEase does not provide medical advice, determine eligibility,
  match donors to recipients, or allocate organs. Decisions 3 and 6 above, plus the
  security rules in architecture.md (no public admin registration, ownership checks on
  every user endpoint, no password hashes or admin notes in responses, recorded admin
  actions, auth rate limiting, CSRF on cookie-authenticated writes), implement this
  boundary without changing it.

## Open items

- The `legacy-baseline` tag required by decision 8 does **not** exist in this clone
  (`git tag -l` is empty; the baseline import is `71a5ef0`, Phase 0 docs are at `aabbf6d`).
  Either create the tag on `71a5ef0` before the legacy code is deleted, or record where
  the baseline is actually kept.
- Verify the licence of the upstream e-commerce project (see NOTICE).
- Review `Data Privacy.pdf` (excluded from this repo) and decide whether it is yours to publish.
- Confirm the Braintree sandbox keys are revoked (owner action; not verified by the assistant).
- Phase 3: define the re-registration rule after withdrawal.
