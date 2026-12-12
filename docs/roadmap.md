# Roadmap

Phases are small enough to finish and verify in one sitting. Each phase ends with the
checks in its "done when" line and a summary of what changed. Phase numbers match
[decisions.md](decisions.md) and [ai-development-log.md](ai-development-log.md).

## Phase 0 — Baseline and planning ✅

Legacy code imported and cleaned of secrets, licence/attribution recorded, repo created
without inherited history, decisions 1–9 agreed, this documentation set written.

**Done when:** the baseline is recoverable (the `legacy-baseline` tag still has to be
created on commit `569d6e9` — see open items in decisions.md), and NOTICE, decisions,
architecture and roadmap are present.

## Phase 1 — Backend foundation

- Split `app.js` (exports the app) from `server.js` (connect + listen).
- `src/config/env.js`: load and validate `NODE_ENV`, `PORT`, `MONGO_URI`, `JWT_SECRET`
  (min length, refuses the legacy value), `CLIENT_ORIGIN` (`env.test.js` written first).
- `src/middleware/errorHandler.js`: normalise `ApiError`, Mongoose validation/duplicate
  key, JSON parse errors; hide internals in production (`errorHandler.test.js` first).
- Helmet, `express.json({ limit: '100kb' })`, cookie-parser, morgan (off in tests),
  origin-restricted CORS, `/api/v1/health`, JSON 404 handler.
- Jest + Supertest harness; delete `server/config/keys.js`, `config/db.js`,
  `config/function.js`, `uploadFolderCreateScript.js` and every legacy route/controller
  still mounted in `server.js` (the client stays until Phase 7).
- `server/.env.example` with placeholders only.

**Done when:** `npm test` passes, `GET /api/v1/health` returns `200` with no DB required,
and starting without `JWT_SECRET` exits with a clear message.

**Code0 candidates:** `env.js` and `errorHandler.js` (decision 9).

## Phase 2 — Auth and users

- `User` model, bcrypt hashing, register/login/logout/me, cookie JWT, CSRF middleware.
- Zod validators for register/login; 409 on duplicate email; generic login failures;
  `express-rate-limit` on `/auth/*`.
- Integration tests: register → login → me → logout, duplicate email, bad password,
  missing CSRF, foreign `Origin`, role escalation attempt.

**Done when:** all auth tests pass and the token never appears in a response body.

## Phase 3 — Donor registration

- `DonorRegistration` model with the unique `user` index.
- Submit, view, edit-while-pending, withdraw; duplicate submission returns `409`.
- Record the `declaration` with a server-set `acceptedAt`; contact is the account email,
  with no separate contact address and no contact-preference field.
- Statuses are `pending`, `under_review`, `reviewed`, `rejected`, `withdrawn`.
  `reviewed` means an administrator reviewed the submission, never that anyone is
  eligible, suitable, or approved to donate; `verified` must not appear as a status.
- Withdrawal is allowed only while `pending` or `under_review`; a decided registration
  keeps its outcome.
- `note` is optional and capped at 500 characters, with a visible warning not to submit
  medical information; `reviewNote`, `decidedBy` and `decidedAt` are admin-only.
- Decide the re-registration rule (open item in decisions 6) and encode it in one place.
- Tests: duplicate blocked, edit after decision rejected, withdraw transitions, withdrawal
  refused once decided, `acceptedAt` set whenever `declaration` is true.

**Done when:** rules above are enforced by tests, not just controller code.

## Phase 4 — Assistance requests and status machine

- `AssistanceRequest` model + submit/list/detail for the owner.
- `topic` values are `donation_process`, `documentation`, `official_guidance`, `other`;
  `official_guidance` refers to official authorities and procedures, never a clinical or
  hospital referral.
- `services/statusMachine.js` for both workflows, with an append-only `history` that only
  admin controllers may append to; users can never set or change `status`, `adminNote`
  or `history`.
- Tests: transition matrix (allowed → 200, forbidden → 409), ownership isolation, and a
  user attempt to write `status` or `adminNote` rejected.

**Done when:** a second user's request returns `404`, never another user's data.

## Phase 5 — Resources and admin API

- `Resource` model, public published-only reads, admin CRUD, seed script.
- `externalUrl` validated as absolute `https:` only (parsed, hostname required, no
  `javascript:`/`data:`), invalid → `422`; the Markdown `body` is sanitised on write and
  again on render with an allow-list, so content cannot become stored XSS.
- Admin overview aggregation and filtered lists.
- Tests: unpublished resources hidden, admin-only routes reject `user` role, invalid URL
  rejected, hostile Markdown stripped.

**Done when:** public list contains zero unpublished items in tests.

## Phase 6 — Uploads decision

Decide whether resources need images. Default: **no uploads** (external URLs only),
removing multer entirely. If uploads are approved: single endpoint, MIME + size
validation, object storage, no local disk.

**Done when:** decision recorded in decisions.md; multer is either gone or correctly
scoped.

## Phase 7 — Frontend migration

- Replace CRA with Vite + React 18 + React Router; delete `client/src/components/shop`.
- Design tokens, base styles, UI primitives (Button, Field, Input, Textarea, Select,
  Alert, Badge, Modal, Table, EmptyState, Spinner), header/footer, page shells.
- Public pages: Home, About, Resources, FAQ, official links, medical-scope disclaimer,
  404.
- Axios client with `withCredentials` and CSRF header; dev proxy.

**Done when:** `npm run build` succeeds, no shop asset remains, pages are responsive and
keyboard-navigable.

## Phase 8 — Auth UI and user dashboard

- Register/login forms with field-level errors, session restore via `/auth/me`.
- Dashboard: registration status card, requests list, next-step guidance.
- Donor registration form with confirmation state, declaration acceptance, and the
  no-medical-advice notice; withdraw/edit flows limited as in Phase 3.
- Assistance request form and detail view with status timeline.

**Done when:** a full journey (register → register interest → submit request → see
status) works against the real API.

## Phase 9 — Admin dashboard

- Overview counts, donor table with status filter and decision dialog, assistance queue
  with note + status update, resource editor.
- Route guard by role; no admin data fetch attempted for plain users.

**Done when:** admin can complete a decision end-to-end and the user sees the new status.

**Code0 candidate:** admin dashboard component or debugging an API integration.

## Phase 10 — Hardening and submission

- Security review: headers, cookie flags, rate limits, input limits, index review, and a
  vocabulary check that no status implies medical eligibility or verification.
- Accessibility pass (labels, focus order, contrast), empty/loading/error states.
- README (features, stack, architecture, setup, env, screenshots, testing results),
  refreshed decisions and honest AI/Code0 log, demo data script.
- Full test run recorded with commands and results.

**Done when:** README claims match verified behaviour and every phase's tests pass in one
`npm test` run.

## Explicitly out of scope

Payments, medical advice, donor–recipient matching, eligibility decisions, organ
allocation, medical records, organ preferences, real-time chat, mobile apps, e-mail
sending (official guidance is shown in the UI; nothing is delivered by the system in
v1).
