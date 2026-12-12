# Architecture

Target design for OrganEase. Phase status lives in [roadmap.md](roadmap.md); nothing
below exists until its phase is complete. Where a decision is still the owner's, it is
marked **proposed**. The data model and security rules below were confirmed by the
owner's decisions on 2026-12-13; the only remaining open item is re-registration after
withdrawal.

## Scope boundary: not a medical system

OrganEase is an information and administration platform. It does **not** provide medical
advice, does **not** determine or imply donor eligibility or transplant suitability,
does **not** match donors to recipients, and does **not** allocate organs. The `reviewed`
registration state means an administrator looked at the submission; it is not a medical
clearance. No form submission on this platform guarantees donation or transplantation.
Medical assessment, compatibility and allocation remain with authorised medical
professionals and transplant authorities; the platform only helps people reach them.
This statement is repeated in the UI on the donor registration form and the resources
pages.

## Shape

```
client/  React 18 + Vite SPA (dev server proxies /api to the backend)
server/  Express 4 REST API, stateless, JWT in an httpOnly cookie
         MongoDB via Mongoose
docs/    audit, architecture, roadmap, decisions, AI development log
```

Single origin in production: Express serves the built client and the API. In
development Vite proxies `/api` to `http://localhost:8000`, so cookies are first-party
and CORS stays closed.

## Backend layout

```
server/
  src/
    app.js                 express app, no listen (supertest needs this)
    server.js              loads env, connects db, listens, graceful shutdown
    config/env.js          reads + validates env vars, fails fast (Code0, Phase 1)
    config/db.js           mongoose connection helper
    middleware/errorHandler.js   central error handler (Code0, Phase 1)
    middleware/auth.js     requireAuth, requireRole('admin')
    middleware/validate.js turns zod results into 400 responses
    middleware/csrf.js     double-submit token + Origin check
    models/                User, DonorRegistration, AssistanceRequest, Resource
    validators/            zod schemas per endpoint
    services/              status-transition rules, ownership checks
    controllers/           thin: validate -> service/model -> response
    routes/                /api/v1/... router tree
  tests/
    unit/                  pure modules (env, errorHandler, transitions)
    integration/           supertest + mongodb-memory-server
  .env.example
```

Rules: controllers never trust a body-supplied user ID; identity always comes from the
verified token. Every route is either explicitly public or carries `requireAuth` /
`requireRole`.

## Authentication flow (decision 3)

1. `POST /api/v1/auth/register` creates a user with a bcrypt hash (cost 12).
   Only `name`, `email`, `password` are collected.
2. `POST /api/v1/auth/login` sets an httpOnly, `SameSite=Lax`, `Secure` (in production)
   JWT cookie valid for 2 hours. The response body contains the user's public profile
   but never the token.
3. Every mutating request carries a CSRF token from `GET /api/v1/auth/csrf`; the server
   compares it with a companion readable cookie and checks the `Origin` header.
4. `GET /api/v1/auth/me` returns the current profile or `401`.
5. `POST /api/v1/auth/logout` clears the cookie.
6. Roles are `user` and `admin`. Admin accounts are only created by a seed script that
   is run outside the public API; public registration can never create an admin, and a
   `role` field in the request body is rejected rather than ignored.

## Data model (minimum-necessary fields)

**User** — `name` (2–60), `email` (unique, lowercased), `passwordHash` (`select: false`),
`role` (`user` | `admin`), `lastLoginAt`, timestamps. No address, phone, or medical data.

**DonorRegistration** — one document per user, enforced by `unique: true` on `user`
(decision 6).

```
user             ObjectId -> User (unique, indexed)
status           'pending' | 'under_review' | 'reviewed' | 'rejected' | 'withdrawn'
declaration      Boolean       // must be true: understands this is not a transplant guarantee
acceptedAt       Date          // server-set when the declaration is accepted
note             String, <=500 // optional; the form warns not to submit medical information
reviewNote       String, <=500 // admin only, never returned to the user
decidedBy        ObjectId -> User
decidedAt        Date
timestamps
```

- Contact uses the account email. No separate contact address is collected, so the
  registration carries no contact data of its own.
- `reviewed` replaces the earlier `verified` status: an administrator has reviewed the
  registration, which does **not** mean the person is eligible, suitable, or approved to
  donate. `verified` must not be used as a status value in UI copy, responses, or API
  documentation; this section only names it to explain the replacement.
- `declaration` cannot be true without `acceptedAt`; both are required on create.
- `note` is free text with a visible warning not to include medical information; it is
  length-limited server-side, not only in the form.
- `reviewNote`, `decidedBy` and `decidedAt` are admin-only and never appear in a
  user-facing response.

No organ preferences (decision 5), no blood group, no medical history, and no separate
contact preferences: an optional-contact workflow is deliberately not implemented, so
no `consentToContact` field exists.

**Proposed:** whether a withdrawn registration blocks a new one is still open
(decision 6); the plan is to allow exactly one re-registration, keeping the previous
document with `status: 'withdrawn'` by moving history to a separate collection, **or**
simply forbidding re-registration. Owner to choose in Phase 3.

**AssistanceRequest** —

```
user        ObjectId -> User (indexed)
topic       'donation_process' | 'documentation' | 'official_guidance' | 'other'
message     String, 20–2000
status      'submitted' | 'in_review' | 'awaiting_user' | 'resolved' | 'closed'
adminNote   String, <=1000 (admin only)
history     [{ status, changedBy, changedAt, note }]  // append-only
timestamps
```

Users may create requests and read their own, and nothing else: `status`, `adminNote` and
`history` are admin-only fields. A user request can never set or change them, and the
history array is only appended to by admin controllers, never rewritten or emptied.
`topic` uses `official_guidance` (guidance toward official authorities and procedures),
never a hospital or clinical referral.

**Resource** (admin-managed educational content) —
`title`, `slug` (unique), `summary`, `body` (plain text / markdown subset),
`category` (`awareness` | `faq` | `official_link`), `externalUrl` (for official links),
`isPublished`, `sortOrder`, `updatedBy`, timestamps. Seeded content is explicitly about
awareness and referral, not medical advice.

- `externalUrl` is validated server-side: absolute `https:` only, parsed with the `URL`
  constructor, hostname required, no `javascript:`/`data:` or other schemes, and length
  capped. Invalid URLs are a `422`, not a silently stored string.
- `body` is a restricted Markdown subset and is sanitised before storage and again
  before rendering (allow-list HTML, no raw HTML, no inline event handlers, no
  `javascript:` links), so a malicious admin entry or a copy-paste of hostile content
  cannot become stored XSS. The client renders through the same sanitiser.
- Public reads return published resources only; `updatedBy` is admin-only.

## Status transitions

Enforced server-side in `src/services/`, never by the client:

- Donor: `pending -> under_review -> reviewed | rejected`; user may `-> withdrawn` only
  while `pending` or `under_review`. Terminal states `reviewed`, `rejected`, `withdrawn`
  cannot be reopened or edited by the user, and withdrawal from a decided registration
  is refused (the outcome stands and is already recorded).
- Assistance: `submitted -> in_review -> awaiting_user | resolved`; `awaiting_user ->
  in_review`; `resolved -> closed`. Every change appends to `history`.

## API surface (`/api/v1`)

| Method | Path | Access | Purpose |
|--------|------|--------|---------|
| POST | `/auth/register` | public | create account |
| POST | `/auth/login` | public | start session (sets cookie) |
| POST | `/auth/logout` | user | clear session |
| GET | `/auth/me` | user | current profile |
| GET | `/auth/csrf` | public | issue CSRF token |
| PATCH | `/users/me/password` | user | change password (requires current) |
| GET | `/donor-registrations/me` | user | own registration + status |
| POST | `/donor-registrations` | user | submit interest (one per user) |
| PATCH | `/donor-registrations/me` | user | edit while `pending` |
| POST | `/donor-registrations/me/withdraw` | user | withdraw |
| POST | `/assistance-requests` | user | submit request |
| GET | `/assistance-requests/me` | user | list own requests |
| GET | `/assistance-requests/me/:id` | owner | one of own requests |
| GET | `/resources` | public | published resources |
| GET | `/resources/:slug` | public | one published resource |
| GET | `/users/me/summary` | user | dashboard counts/statuses |
| GET | `/admin/overview` | admin | platform counts |
| GET | `/admin/donor-registrations` | admin | list, filter by status |
| PATCH | `/admin/donor-registrations/:id/status` | admin | decide |
| GET | `/admin/assistance-requests` | admin | list, filter |
| GET | `/admin/assistance-requests/:id` | admin | detail |
| PATCH | `/admin/assistance-requests/:id/status` | admin | update + note |
| POST/PATCH/DELETE | `/admin/resources[/:id]` | admin | manage content |

Conventions: JSON only; `{ data }` on success; errors are
`{ error: { code, message, details? } }` with 400/401/403/404/409/422/429/500; no stack
traces or Mongo error text in responses; `429` from rate limiting on auth routes.

The paths above are unchanged by the 2026-12-13 decisions: `reviewed` is a new value of
an existing status field, and `official_guidance` a new value of an existing enum, so no
route, verb or payload shape had to move.

## Security rules

- **No public admin registration.** Role is assigned server-side. `POST /auth/register`
  always creates `user`, a supplied `role` is rejected with `422`, and admins come only
  from the seed script.
- **Ownership on every user endpoint.** Identity comes from the verified cookie, never
  from the body or a query parameter. Reads and writes are scoped to
  `user: req.user._id`; another user's record answers `404` rather than `403`, so the
  response does not reveal that the record exists.
- **No secret fields in responses.** `passwordHash` is `select: false` and responses use
  an explicit projection; `reviewNote`, `adminNote` and `updatedBy` are serialised only by
  admin controllers.
- **Admin actions are recorded.** Donor decisions set `decidedBy` and `decidedAt`, status
  changes for requests append to `history` with `changedBy` and `changedAt`, and resource
  edits set `updatedBy`. Nothing is updated without leaving that trace.
- **Rate limiting on authentication.** Stricter limits apply to `/auth/login` than to
  `/auth/register` and password change; failures stay generic and timed similarly so
  accounts cannot be enumerated.
- **CSRF on cookie-authenticated writes.** Every non-safe request using the session
  cookie must present the double-submit token plus a matching `Origin`; missing or
  mismatched tokens are `403`. This is enforced centrally in `middleware/csrf.js`, not
  per controller.

## Frontend structure

```
client/src/
  app/           router, providers (AuthProvider), layout
  pages/         Home, About, Resources, Faq, Login, Register,
                 Dashboard, DonorRegistration, AssistanceRequests,
                 AdminOverview, AdminDonors, AdminRequests, AdminResources
  components/    ui/ (Button, Field, Input, Select, Textarea, Alert, Badge,
                 Modal, Table, EmptyState, Spinner), layout/ (Header, Footer, Guard)
  api/           axios client (withCredentials, CSRF header), endpoint modules
  styles/        tokens.css + base.css + component styles
```

Design system: CSS custom properties for colour, spacing, radius and type; teal/white/
navy palette from decision 2; one button and one field component used everywhere; no
gradient hero, no decorative animation, no invented statistics.
