# Phase 9 — Razorpay test-mode payment lifecycle

## Current readiness

The payment APIs and persistence lifecycle are implemented, but this checkout has no Razorpay test credentials configured. The Razorpay adapter therefore reports disabled and refuses order creation. No sandbox or real provider transaction was performed. There is no endpoint that marks a payment successful based on a client claim.

The local API (port 5000) and MongoDB (port 27017) were not listening during this phase. No process was started, and no database records were read or changed. The local transaction/replica-set mode therefore could not be verified.

## APIs

| Method | Endpoint | Access | Behavior |
| --- | --- | --- | --- |
| GET | `/api/v1/payments/config` | Public | Reports enabled/disabled test-mode state and public checkout key ID only. |
| POST | `/api/v1/payments/bookings/:bookingId/order` | Authenticated USER, booking owner | Revalidates the pending hold, live schedule fare and held seats; creates/reuses one server-side Razorpay order. Disabled without explicit test-mode config. |
| GET | `/api/v1/payments/bookings/:bookingId` | Authenticated USER, booking owner | Returns payment/booking status and ticket reference only when the booking is confirmed. |
| POST | `/api/v1/payments/bookings/:bookingId/verify` | Authenticated USER, booking owner | Checks Checkout HMAC using the stored order ID, fetches the payment from Razorpay, then validates captured status/order/amount/currency. |
| POST | `/api/v1/payments/razorpay/webhook` | Public provider callback, HMAC protected | Verifies signature over exact raw bytes, deduplicates event ID and fetches captured payment before confirmation. Handles `payment.captured` and `payment.failed`. |

The Passenger checkout reads the public config and launches Razorpay Checkout only when test mode is enabled. Otherwise, the existing unpaid hold flow remains available. The confirmation screen displays a ticket only if the backend returned a confirmed booking and persisted ticket reference. Admin payment records now include read-only attempts; Admin bookings show actual payment state. Existing Conductor filtering continues to require both `CONFIRMED` booking and `BOOKED` seat rows.

## Persistence and transition rules

New collections/models:

- `payment_attempts`: booking/user references, idempotency key, server-computed minor-unit amount, INR currency, Razorpay order/payment IDs, state/outcome timestamps, and bounded safe error codes. Unique indexes cover booking, idempotency key, non-null provider order ID, and non-null provider payment ID.
- `payment_webhook_events`: provider event ID, SHA-256 payload digest and processing state. The unique `(provider,eventId)` index makes retries idempotent without storing raw provider payloads.

The historical `payments` collection is not migrated. A `PAID` Payment record is upserted only after a provider payment fetch reports captured and matches the attempt. The existing ticket collection stores a deterministic `T-<PNR>` reference only after booking confirmation. PNRs already identify holds, but are not presented as tickets.

```text
PENDING hold / UNPAID
  -> CREATING order -> PENDING payment attempt
  -> CAPTURED only after provider API fetch and exact order/amount/currency match
  -> CONFIRMED booking + BOOKED seat rows + one ticket reference

PENDING attempt -> FAILED on signed provider failure
Any verified capture that cannot safely confirm -> REVIEW; no ticket
Hold elapsed before capture/seat claim -> EXPIRED or REVIEW; no ticket
```

Only verified `captured` payments can proceed. An authorization, redirect, frontend callback, or signed webhook without a matching fetched provider payment cannot issue a ticket. The checkout verification is idempotent; webhook retries are deduplicated and same-order retries reuse one attempt. A different payload under an already-used event ID is rejected.

## Concurrency and recovery limits

The app does not rely on MongoDB transactions. It uses the existing unique `(scheduleId,seatNumber)` seat index, one unique payment attempt per booking, conditional booking state changes, stable ticket numbers, unique provider IDs, and idempotent upserts. Seat rows are changed to `BOOKED` with `holdExpiresAt: null` before the booking becomes `CONFIRMED`, so TTL cleanup cannot release confirmed seats.

This is a recoverable multi-write sequence, not an atomic cross-document transaction. A matching provider capture is persisted first, then seats are claimed, booking is confirmed, ticket/payment records are upserted, and the attempt is marked confirmed. Repeated signed webhooks or checkout verification can finish a crash-interrupted sequence. If only some seats were claimed and the hold then expires, the attempt is marked `REVIEW`; those claimed seats can remain blocked until an operator reconciles the booking/payment. If a matching payment is captured after the hold expires or a seat claim cannot be completed, its captured payment is recorded for Admin review but no ticket is issued. If provider order, amount or currency does not match, the attempt is marked `REVIEW` and no trusted PAID record is written; an operator must check the provider dashboard. Refund processing and operator reconciliation tools are not implemented, so those cases require manual provider/dashboard handling. Do not deploy for production until those procedures and MongoDB topology have been reviewed.

## Test-mode setup

An operator must have an activated Razorpay merchant account with required business/KYC approval and set these values only in the backend process/deployment secret store:

- `RAZORPAY_MODE=test`
- `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` from the provider test-mode dashboard
- `RAZORPAY_WEBHOOK_SECRET`, configured separately for a test-mode webhook subscribed to `payment.captured` and `payment.failed`

Never put the secret key or webhook secret in a frontend or database. Configure the webhook destination as `https://<public-test-host>/api/v1/payments/razorpay/webhook`; localhost requires a secure HTTPS tunnel or deployed test host. Keep test and live keys/webhook secrets separate. Do not use live keys or make real charges in test runs. The actual sandbox still needs manual validation after these prerequisites are supplied.

## Automated validation

`npm run test:phase9` uses an injected in-memory store and a mock provider for lifecycle tests, plus the real Express app for unauthenticated/role/config route checks without MongoDB. It does not perform database, Razorpay sandbox, browser, Admin API or Conductor API integration. `npm run test:phase8` still tests signature helpers and transition gates. Do not run the unsafe Phase 3.5 script.
