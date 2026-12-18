# Verify before release (needs network, keys and a database)

All unit suites pass offline, but these steps need your environment. Do them in order.

## 1. Install and build
- `cd gsrtc-backend && npm install && npm run test:unit`
- `cd gsrtc-tracker && npm install && npm test && npm run build`
- `cd "safarix admin site" && npm install && npm run lint && npm run build`

## 2. Configure
- Backend `.env`: `MONGODB_URI`, long random `JWT_SECRET`, `CORS_ALLOWED_ORIGINS`, `FRONTEND_URL`.
- Email: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`.
- Payments (test mode): `RAZORPAY_MODE=test`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`; point the Razorpay webhook at `https://<your-host>/api/v1/payments/webhook`.

## 3. Click-through checklist
- [ ] Register, log in, forgot password -> email arrives -> set new password -> log in
- [ ] Search, pick seats, pay with Razorpay test card, ticket issued
- [ ] Cancel the booking -> refund quote correct -> refund shows PROCESSED (or appears in admin Refunds if the provider call failed)
- [ ] Cancellation email and "Account updates" notification arrive; navbar bell count matches
- [ ] Contact form -> message appears in admin Contact Messages
- [ ] Group booking request -> admin approves -> passenger notified
- [ ] Conductor starts trip, shares location, submits crowd report -> admin Crowd page updates; passenger Live Tracking shows position
- [ ] Passenger SOS -> admin SOS Alerts -> acknowledge/resolve -> passenger notified
- [ ] Admin: reset a conductor password, conductor logs in with it
- [ ] Home page "Popular routes" and the From/To suggestions match your database (create a route + future schedule and confirm it appears)
- [ ] Local Bus page lists your LOCAL routes and stops (needs LOCAL routes with stops, and LOCAL buses with a schedule on that route)
- [ ] Admin Live Tracking lists buses on RUNNING trips with the conductor's last location (no animated demo buses)
- [ ] Admin header bell shows real alerts (open SOS, pending refunds, new messages, pending group requests, delayed trips)
- [ ] Admin profile menu shows the logged-in admin's own name and email

## 4. Before going live
- Rotate `JWT_SECRET` and database password, and remove `.env` from any shared archive or repository.
- Set `NODE_ENV=production`.
