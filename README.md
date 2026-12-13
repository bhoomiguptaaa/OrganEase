# OrganEase

OrganEase is an organ donation awareness, registration-of-interest, and assistance
platform. Visitors can read educational resources and FAQs; signed-in users can record
their interest in donation (and withdraw it), and raise assistance requests that an
administrator answers; administrators manage registrations, requests, and resource
content from a role-protected dashboard.

> **Scope & Non-Goals.** OrganEase is **not** a medical, clinical, or transplant
> allocation system. It does not match donors with recipients, assess medical
> eligibility, or provide medical advice, and it never facilitates organ buying or
> selling. There are no payments, no automated matching, and no collection of medical
> history. Registrations express interest only and are reviewed by a human
> administrator; official guidance is always linked rather than reproduced.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Runtime | Node.js (client requires `>=22.12.0`, server requires `>=20.19.0`) |
| Backend | Express `^4.18.2`, MongoDB via Mongoose `^9.13.4` |
| Validation | Zod `^4.6.7` |
| Auth | `jsonwebtoken` `^9.0.3` (HS256), `bcryptjs` `^2.4.3` |
| Hardening | Helmet `^8.3.1`, `express-rate-limit` `^8.7.6`, `cookie-parser` |
| Frontend | React `18.3.1`, React Router `6.30.6`, Axios `1.22.0`, Vite `8.4.2` |
| Testing | Jest `^30.5.2`, Supertest `^7.3.2`, `mongodb-memory-server` `^12.0.0` |

## Core Features

**Public**

- Home page introducing the awareness mission and scope.
- Educational resources list and resource detail pages (`/resources`, `/resources/:slug`).
- FAQ page covering the donation process and what OrganEase does — and does not — do.

**Authenticated user**

- Register and sign in; sessions are held in an HttpOnly cookie.
- Donor-interest registration with an explicit declaration and an optional note, plus
  withdrawal (allowed only while the registration is `pending` or `under_review`).
- Assistance requests on donation process, documentation, official guidance, or other
  topics, with the full status history of each request.

**Admin**

- Role-protected dashboard at `/admin` with three tabs:
  - **Donor Registrations** — filter by status, review details, and set a decision
    (`pending`, `under_review`, `reviewed`, `rejected`) with a review note; withdrawn
    registrations are read-only.
  - **Assistance Requests** — filter by status and topic, read the message and history,
    then update status (`submitted`, `in_review`, `awaiting_user`, `resolved`, `closed`)
    with an internal admin note.
  - **Resources** — filter by category and publication state, create or edit resources,
    toggle Publish/Unpublish, and delete with confirmation.

## Security Highlights

- **Session cookies:** JWT signed with HS256, delivered in an HttpOnly,
  `SameSite=Lax` cookie (2-hour lifetime, `Secure` in production) and never exposed in
  a response body.
- **CSRF protection:** double-submit token — a readable companion cookie echoed in the
  `x-csrf-token` header — combined with an `Origin` check on every mutating request.
- **Input validation:** every endpoint validates its body with a Zod schema; unknown
  keys are stripped before reaching services.
- **Ownership isolation:** user identity always comes from the verified token, never
  from a body or query parameter, and users can only read or change their own records.
- **Stored-XSS defence:** resource bodies are sanitised server-side (script/style
  blocks, tags, and `javascript:`/`vbscript:`/`data:` URLs removed) and are rendered as
  plain text; external resource URLs must be absolute `https://` links.
- **Transport and abuse controls:** Helmet security headers, a global limit of 300
  requests per 15 minutes on `/api`, and a tighter 20-per-15-minutes limit on auth
  endpoints. Errors return generic JSON without stack traces or database text.

## Project Structure

```
client/                 React + Vite single-page app
  src/api/              Axios client and endpoint modules (auth, donor, requests, resources, admin)
  src/app/              AuthContext provider
  src/components/       layout (Header, Footer, Layout, Guards)
  src/pages/            Home, Resources, ResourceDetail, FAQ, Login, Register,
                        Dashboard, AdminDashboard
  src/styles/           tokens.css + base.css
server/                 Express + Mongoose REST API
  src/app.js            builds the app (no listen, so Supertest can use it)
  src/server.js         loads env, connects to MongoDB, listens
  src/config/           env validation, db connection helper
  src/middleware/       auth, csrf, validate, errorHandler
  src/models/           User, DonorRegistration, AssistanceRequest, Resource
  src/validators/       Zod schemas per endpoint
  src/services/         ownership checks and status-transition rules
  src/controllers/      thin request/response handlers
  src/routes/           route groups mounted under /api
  src/scripts/          seedAdmin.js
  tests/                unit/ and integration/ (Jest + Supertest)
docs/                   audit, architecture, roadmap, decisions, AI development log
```

## Local Setup & Running the App

**Prerequisites:** Node.js `>=22.12.0` (satisfies both packages) and a running MongoDB
instance (local or remote).

1. Install dependencies:

   ```bash
   cd server && npm install
   cd ../client && npm install
   ```

2. Create `server/.env` (copy `server/.env.example` and replace the placeholders):

   ```env
   NODE_ENV=development
   PORT=8000
   MONGO_URI=mongodb://127.0.0.1:27017/organease_dev
   JWT_SECRET=replace-with-a-random-32-plus-character-secret
   CLIENT_ORIGIN=http://localhost:5173
   COOKIE_SECURE=false
   ```

   `JWT_SECRET` must be at least 32 characters; generate one with
   `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.
   Never commit `server/.env`.

3. Seed the administrator (single-quoted values keep it zsh-safe). Admin accounts
   cannot be created through registration:

   ```bash
   cd server
   ADMIN_NAME='Site Admin' \
   ADMIN_EMAIL='admin@example.com' \
   ADMIN_PASSWORD='change-this-password' \
   node src/scripts/seedAdmin.js
   ```

   The password must be at least 8 characters. Re-running is safe: an existing admin is
   left untouched, and an existing non-admin account is refused rather than promoted.

4. Start the backend on port 8000:

   ```bash
   cd server && npm run dev     # or: npm start
   ```

5. Start the frontend on port 5173 (Vite proxies `/api` to the backend, so cookies stay
   first-party):

   ```bash
   cd client && npm run dev
   ```

## Testing & Verification

Backend (Jest + Supertest, using `mongodb-memory-server` — no local MongoDB needed):

```bash
cd server && npm test
```

Current result: **7 suites, 100 tests passing.**

Frontend production build:

```bash
cd client && npm run build
```

## API Overview

All route groups are mounted under `/api`. Responses are JSON; errors are
`{ error: { code, message, details? } }`.

| Route group | Access | Purpose |
| --- | --- | --- |
| `GET /api/health` | public | health check (`status`, `service`, `timestamp`) |
| `/api/auth` | public / user | `register`, `login`, `logout`, `me`, `csrf-token` |
| `/api/donor-registrations` | user | `GET /me`, `POST /`, `POST /me/withdraw` |
| `/api/assistance-requests` | user | `GET /me`, `GET /me/:id`, `POST /` |
| `/api/resources` | public | `GET /` (published only), `GET /:slug` |
| `/api/admin/donor-registrations` | admin | `GET /` (filter by status), `PATCH /:id/status` |
| `/api/admin/assistance-requests` | admin | `GET /`, `GET /:id`, `PATCH /:id/status` |
| `/api/admin/resources` | admin | `GET /`, `POST /`, `PATCH /:id`, `DELETE /:id` |

## Documentation

- [docs/architecture.md](docs/architecture.md) — architecture, data model, API surface
- [docs/roadmap.md](docs/roadmap.md) — phased plan and acceptance criteria
- [docs/decisions.md](docs/decisions.md) — product and technical decisions
- [docs/audit.md](docs/audit.md) — what the imported baseline contained
- [docs/ai-development-log.md](docs/ai-development-log.md) — AI assistance, recorded honestly
