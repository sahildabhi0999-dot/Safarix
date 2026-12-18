# Safarix / GSRTC Backend

Express + MongoDB API for the passenger site, conductor app and admin portal.

## Run
1. `cp .env.example .env` and fill in `MONGODB_URI`, `JWT_SECRET` (long random value), CORS origins.
2. `npm install`
3. `npm run dev` (or `npm start`). API base: `/api/v1`.

## Tests (no database needed)
`npm run test:unit` runs the dependency-free suites (cancellation, contact, features, refunds, mailer). The older `test:*` integration scripts need `npm install` first.
Some older integration tests need `npm install` first (they import mongoose).

## Feature notes
- **Cancellation:** `GET /bookings/:id/cancellation-quote`, `POST /bookings/:id/cancel`. Refund tiers live in `src/bookings/cancellationService.js` (90% > 24h, 50% 6-24h, 0% < 6h). Demo-payment refunds are simulated. Razorpay refunds are attempted automatically after cancellation and can be retried or settled manually from the admin Refunds page (`/admin/refunds`).
- **Password reset:** `POST /auth/forgot-password`, `POST /auth/reset-password`. Set `SMTP_HOST`, `MAIL_FROM`, `FRONTEND_URL` (see `.env.example`) to email the reset link and cancellation notices. Without SMTP, outside `NODE_ENV=production` the token is returned as `devResetToken` for testing; in production it is never returned. Conductor passwords are reset by admins (`POST /admin/conductors/:id/reset-password`).
- **Contact, group requests, SOS, crowd, notifications:** `/contact`, `/users/group-requests`, `/users/sos`, `/conductor/trips/:id/crowd`, `/users/notifications`; admin views under `/admin/*`.
- **Live tracking:** `GET /tracking/buses/:busId` (passenger with a confirmed booking on that bus).
- **Payments:** Razorpay stays disabled until keys are set (`RAZORPAY_*`) and the sandbox flow is verified with `VERIFY.md`.

## Data endpoints added for database-driven screens
`GET /search/meta` (cities + popular routes), `GET /tracking/local-network` (local routes, stops, buses), `GET /admin/live-buses`, `GET /admin/alerts`.
The only static content left in the apps is marketing text (FAQs, team, steps) and a development-only local-conductor demo login.
