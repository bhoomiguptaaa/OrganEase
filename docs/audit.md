# Legacy baseline audit

An audit of the code imported in the baseline commit (`569d6e9`, "Import cleaned
legacy baseline"), read file by file on 2026-12-13. Nothing here is inherited by the
new OrganEase design; the file exists to justify what gets deleted and to avoid
re-introducing the same mistakes.

## What the legacy code actually is

- `server/` is an e-commerce backend (products, categories, orders, reviews, cart,
  wishlist, Braintree payments). `server/package.json` still declares the upstream
  project as its repository and author.
- `client/` is the matching Create React App 3 storefront (`src/components/shop/...`)
  with a 1.8 MB compiled stylesheet.
- The "organ" layer consists of one icon (`client/src/components/shop/assets/organ.svg`),
  a README, and order-status strings (`"Request Accepted"`, `"Expired"`) reused as
  donation states. There is no donor, registration, or assistance domain model.

## Security findings (verified by reading the code)

| # | Location | Finding |
|---|----------|---------|
| 1 | `server/config/keys.js` | JWT secret is the literal string `"SecretKey"`, committed to git and shared by every deployment. |
| 2 | `server/middleware/auth.js` | Token is read from a custom `req.headers.token` header and the same secret verifies every token. There is no expiry, so a token never becomes invalid. |
| 3 | `server/middleware/auth.js` | `isAuth` and `isAdmin` send a `403` and then still call `next()`. A rejected request continues into the controller, which can then read/write data. |
| 4 | `server/middleware/auth.js` | `isAdmin` looks the caller up with `req.body.loggedInUserId`, an ID the client supplies, instead of the verified token subject. Roles can be spoofed by sending another user's ID. |
| 5 | `server/middleware/auth.js` | `catch {}` in `isAdmin` calls `res.status(404)` without ending the response; the request then hangs. |
| 6 | `server/controller/auth.js` | Signup and signin return `200` with `{ error }` on failure, so clients cannot distinguish success from failure by status code. |
| 7 | `server/controller/auth.js` | Login returns different messages/timing for unknown email vs wrong password, enabling account enumeration. No rate limiting or lockout. |
| 8 | `server/routes/users.js` | `GET /api/user/all-user` and `POST /api/user/delete-user` have **no auth middleware at all** — anyone can list or delete users. |
| 9 | `server/routes/products.js` | `add/edit/delete-product`, reviews, and `customize` upload endpoints are unauthenticated; uploads accept any file type with no size limit. |
| 10 | `server/routes/orders.js` | Admin order operations (list all, update status, delete) are unauthenticated. |
| 11 | `server/server.js` | `cors()` with no origin allow-list, no Helmet/security headers, no CSRF protection, no body size limit, no 404 or central error handler. |
| 12 | `server/config/function.js` | `emailCheckInDatabase`/`phoneNumberCheckInDatabase` return `undefined` (they return inside a callback and the awaited value is already consumed) — dead, misleading code. |
| 13 | `server/controller/orders.js` | `postCreateOrder` catches and returns `{ error: error }` while `error` is an undefined identifier inside its own block. Same failure mode would crash the request. |
| 14 | `server/controller/auth.js` | `password.length` is compared with a bitwise `\|`; validation is ad-hoc and duplicated per controller instead of shared. |
| 15 | `server/models/users.js` | Password hash and `secretKey` live on the user document with no `select: false`; `history` is an untyped `Array`. |
| 16 | `server/config/db.js` | Unused duplicate connection with a hardcoded local URI and Mongoose options removed in Mongoose 6+. |

## Data handling findings

- `orders` stores `address` and `phone` as free text and requires both; nothing explains
  why, how long they are kept, or who can see them.
- `transactionId` and Braintree payment endpoints exist in the same database as any
  organ-related data. Payment and organ-donation data must never share a schema.
- `products.pRatingsReviews[].createdAt` uses `default: Date.now()` (invoked at schema
  definition, so every review shares one timestamp) instead of `Date.now`.

## Endpoint inventory (to be deleted, not migrated)

```
POST /api/signup            POST /api/signin         POST /api/isadmin
POST /api/user              GET  /api/user/all-user  POST /api/user/signle-user
POST /api/user/add-user     POST /api/user/edit-user POST /api/user/delete-user
POST /api/user/change-password
GET  /api/category/all-category   POST /api/category/{add,edit,delete}-category
GET  /api/product/all-product     POST /api/product/{product-by-category,...}
POST /api/product/{add,edit,delete,single}-product, add-review, delete-review
POST /api/order/{get-all-orders,order-by-user,create,update,delete}-order
POST /api/braintree/{get-token,payment}
GET  /api/customize/get-slide-image, POST /api/customize/{upload,delete}-slide-image,
POST /api/customize/dashboard-data
```

## Conclusion

None of this is reused. The new OrganEase domain (users, donor registrations,
assistance requests, resources) shares no model with products/orders/payments, and the
auth weaknesses above are the reason for decisions 3 and 6 in
[decisions.md](decisions.md). Deletion is scheduled per phase in [roadmap.md](roadmap.md)
so the baseline stays recoverable (from commit `569d6e9` for now; the
`legacy-baseline` tag named in decisions.md #8 has not been created yet).
