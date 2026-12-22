# Safarix / GSRTC Backend

Express API for the passenger site, conductor app, and admin portal. MongoDB Atlas is the only supported database in development, tests that connect to a database, and production.

## Configure and run

1. Copy `.env.example` to `.env`.
2. Set `ATLAS_MONGODB_URI` to the private Atlas connection string for `gsrtc_tracker` and set a unique `JWT_SECRET`.
3. Run `npm install` once.
4. Run `npm run dev` for development, or `npm start` for a normal start.

The backend loads this directory's `.env` automatically. No database-selection flags are needed. Startup fails with a safe error if the Atlas URI is missing, malformed, points to localhost, or Atlas cannot be reached. The URI is never included in startup logs.

Demo booking/payment writes to the shared Atlas database require both a feature-specific enablement and the additional shared-write acknowledgement. Keep these disabled for normal development and production. Payment-hold reconciliation defaults on in production and off elsewhere; use an explicit setting only when an operator deliberately wants to run it outside production.

`npm run test:concurrency` is intentionally disabled because its former implementation wrote seat rows and synchronized indexes against the configured database. Its legacy source is retained as inert text under `legacy-scripts/`; do not run legacy scripts against the shared Atlas database.

## Run the full site locally

Open separate terminals from the repository root:

```powershell
cd gsrtc-backend
npm run dev
```

```powershell
cd gsrtc-tracker
npm run dev
```

```powershell
cd "safarix admin site"
npm run start
```

The passenger frontend uses `http://127.0.0.1:5000/api/v1` by default. The API base path is `/api/v1`.

## Tests

`npm run test:unit` runs the dependency-free unit suites. `npm run test:db-config` checks Atlas-only configuration, fail-closed behavior, and safe connection logging without connecting to a live database. Do not run database-backed integration scripts against the shared application database.

## Feature notes

- **Cancellation:** `GET /bookings/:id/cancellation-quote`, `POST /bookings/:id/cancel`. Refund tiers are in `src/bookings/cancellationService.js`. Demo-payment refunds are simulated. Razorpay refunds can be retried or settled through the admin Refunds page.
- **Password reset:** `POST /auth/forgot-password`, `POST /auth/reset-password`. Configure SMTP settings in `.env` to send reset links and notices.
- **Contact, group requests, SOS, crowd, notifications:** `/contact`, `/users/group-requests`, `/users/sos`, `/conductor/trips/:id/crowd`, `/users/notifications`; admin views are under `/admin/*`.
- **Live tracking:** `GET /tracking/buses/:busId` (passenger with a confirmed booking on that bus).
- **Payments:** Razorpay remains disabled until `RAZORPAY_*` secrets are configured and the sandbox flow is verified with `VERIFY.md`.

## Secrets and database safety

Never commit `.env` files, Atlas credentials, JWT secrets, SMTP credentials, or payment keys. `.gitignore` excludes private environment files. The backend rejects legacy local-database and generic MongoDB target variables; remove them from any shell, service, or process configuration. No startup path falls back to localhost.
