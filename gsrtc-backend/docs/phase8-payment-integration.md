# Phase 8 payment integration scaffold

## Audit and current behavior

The Passenger checkout explicitly creates a 15-minute `PENDING` seat hold and does not collect money. A pending hold remains `UNPAID`; there are no payment initiation, provider verification, webhook, confirmation, cancellation, or refund endpoints. `Payment` is currently a legacy record model whose states (`PAID`, `FAILED`, `REFUNDED`) are not evidence of a provider callback. The Admin payments view is read-only. Conductor manifests include only `CONFIRMED` bookings with `BOOKED` seat rows; pending holds are shown separately. This phase adds no route that can create a provider order or confirm a ticket.

The local configuration audit found no Razorpay merchant/test configuration. No values from `.env` are included here. Consequently there is no real-provider or sandbox transaction test in this phase, and tickets must remain unconfirmed.

## Provider recommendation and prerequisites

For an India-based bus booking service, use Razorpay Standard Checkout with server-created Orders, subject to the operator's business, settlement, and onboarding requirements. Before enabling it, the operator needs:

1. An activated Razorpay merchant account with required business/KYC review completed.
2. Test-mode API key ID and key secret, stored only in backend deployment secrets. Never put these in either frontend.
3. A separate test-mode webhook secret and a configured `payment.captured` webhook endpoint. The endpoint must be publicly reachable over HTTPS; local development needs a secure HTTPS tunnel or a deployed test environment. Do not put a live webhook secret on a local development server.
4. A reviewed operational policy for payments captured after the seat hold expires, refund reconciliation, customer support and settlement reconciliation.

Recommended flow: server calculates the fare from the schedule and creates a provider order; client opens checkout with that order; backend validates callback HMAC against its stored order ID; backend then fetches the payment from Razorpay and checks provider order, `captured` status, amount and currency. A verified webhook is separately signature-checked against the exact raw request bytes and deduplicated by provider event ID. Redirect parameters or a client-reported status never confirm a ticket. Use test mode and provider test cards/UPI only until a production readiness review is complete. See [Razorpay server integration](https://razorpay.com/docs/server-integration/python/test-app/), [security checklist](https://razorpay.com/security/checklist/), and [webhook testing](https://axisbank-docs.razorpay.com/webhooks/test/).

## Proposed lifecycle

```text
PENDING hold / UNPAID
  -> PAYMENT_INITIATED (server order is persisted)
  -> PAYMENT_VERIFIED (server fetched captured payment and validated order, amount, currency)
  -> CONFIRMED (atomic conditional booking transition; issue stable ticket reference once)

PENDING or PAYMENT_INITIATED
  -> FAILED (verified provider failure) OR EXPIRED (hold elapsed)
```

Only `PAYMENT_VERIFIED` may transition to `CONFIRMED`. Confirmation must require the booking still belongs to the authenticated passenger, is pending and unexpired, and the provider's captured order amount/currency match the server-computed fare. A unique provider order/payment/event key and conditional status updates must make retries idempotent. The ticket reference should be generated once and persisted under a unique index after existing records have been checked for conflicts. Confirmed seats must remain reserved even after the hold TTL; the current TTL-backed `BookingSeat` design must be changed safely before confirmation is enabled.

## MongoDB consistency and recovery

The existing local deployment's replica-set/transaction capability has not been verified; the current project uses a standalone-compatible setup and no transaction has been assumed. A unique `(scheduleId, seatNumber)` index prevents simultaneous duplicate seat rows, but booking, seat, payment and ticket documents are separate writes. Before enabling payment confirmation, use either a verified replica-set transaction or a documented idempotent saga: persist the provider event/attempt first, conditionally claim the still-active seat rows, conditionally confirm the booking, and make every step safely retryable. Add a reconciliation job for captured provider payments where the app crashed between provider capture and booking confirmation. Do not silently free or reassign a seat in that case; it needs explicit recovery/refund handling. The 15-minute hold can expire while an external payment is completing, so a captured late payment must not auto-confirm against released seats.

Existing `Payment` documents are historical records and must not be reinterpreted as verified provider captures. Schema/index changes require duplicate-data inspection and a migration plan before rollout.

## Scaffold added

`src/payments/razorpayScaffold.js` contains test-mode configuration gating, constant-time HMAC comparison for Checkout and raw-body webhook signatures, and a provider-neutral forward-only transition table. It is deliberately not mounted as an API and does not call Razorpay or issue confirmation. Signature validity alone does not establish capture, amount, currency, or booking eligibility.

Run `npm run test:phase8` for isolated Node unit tests using synthetic test secrets/payloads. These are scaffold unit tests only: they do not contact Razorpay, MongoDB, the local API or create bookings, payments, or tickets.
