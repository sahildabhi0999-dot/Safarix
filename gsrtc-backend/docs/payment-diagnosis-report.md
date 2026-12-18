# GSRTC Smart Bus Tracker — Payment System Diagnosis

**Diagnosis date:** 2026-10-11  
**Scope:** Backend, Passenger frontend, Admin payment view, local backend environment metadata, and existing payment-focused automated tests.  
**Safety:** No payment/order was initiated, no Razorpay endpoint was contacted, no database records were read or changed for this diagnosis, and no source or configuration was modified. Only this report was added.

## Executive diagnosis

There are two different issues:

1. **Sandbox checkout is unavailable because the local backend has no Razorpay Test Mode configuration.** This is confirmed by the current `/api/v1/payments/config` response (`enabled: false`, `mode: disabled`) and a boolean-only inspection of `.env` showing all four required settings absent. This is a setup gap, not evidence of a defect in the provider configuration gate. The Passenger UI therefore deliberately creates an unpaid 15-minute seat hold and does not open checkout.
2. **Payment retry after a failed attempt is blocked by the application flow.** This is a confirmed code-path defect, although the exact failed-checkout scenario is not covered by the existing automated tests and was not exercised against a provider. The lifecycle rejects a second order attempt for a booking once its first attempt is no longer `PENDING`; the Passenger failure handler leaves the user on the payment page, whose next click creates a new booking and collides with the first booking's active seat hold.

There is also a **confirmed fare display inconsistency**: the Passenger summary calculates an illustrative GST and convenience fee, but the booking and eventual provider order use only `schedule.baseFare × seat count`. The UI discloses that those additions are illustrative, so this is not a provider amount-verification failure, but “Final payable amount” can mislead users.

No real checkout, payment verification, webhook delivery, or real ticket issuance was attempted. Existing mock tests pass and support the safety properties of the backend lifecycle, but they do not establish end-to-end Razorpay sandbox readiness.

## Configuration inspection

The backend enables its Razorpay adapter only when all conditions pass in `src/payments/razorpayScaffold.js`:

- `RAZORPAY_MODE` equals `test` exactly.
- `RAZORPAY_KEY_ID` is a clean nonempty Test Mode ID matching `rzp_test_[A-Za-z0-9]+`.
- `RAZORPAY_KEY_SECRET` is clean and nonempty.
- `RAZORPAY_WEBHOOK_SECRET` is clean and nonempty.

The local `.env` inspection emitted only presence/format booleans. All four settings are absent. The runtime `GET http://127.0.0.1:5000/api/v1/payments/config` returned HTTP 200 with provider `RAZORPAY`, `enabled: false`, and mode `disabled`. No secret or key value was printed. The Passenger frontend consequently has no enabled checkout key.

This missing configuration is **not a code defect**: the adapter fails closed, the API reports the disabled state, and the frontend avoids simulating a payment. With the current configuration, `startBookingPayment` would return HTTP 503 with `PAYMENT_PROVIDER_TEST_MODE_DISABLED`, but the UI does not call that endpoint while `enabled` is false.

## Traced payment flow

1. **Seat availability:** Passenger `SeatSelection.jsx` fetches `/bookings/schedules/:scheduleId/availability` and displays server availability and base fare. Seats selected in the browser are not yet reserved.
2. **Seat hold and booking creation:** After passenger details, `Payment.jsx` posts `/bookings` with the schedule, seats, and passenger data. `createPassengerBooking` rechecks the schedule, fare, seat layout, and current availability; creates a `PENDING` booking for 15 minutes at `baseFare × seats`; and inserts `HELD` seat rows protected by the schedule/seat unique index. This is a hold, not a paid booking.
3. **Checkout gate:** The page first reads `/payments/config`. If disabled, it creates the hold and routes to the booking confirmation page with no order or provider checkout. This is the current reproducible behavior. If enabled, it calls `POST /payments/bookings/:bookingId/order`.
4. **Payment order:** `paymentLifecycleService.start` verifies booking ownership and pending status. `createOrder` rechecks the current schedule fare, booking total, hold expiry, and held seats, then requests a server-side INR order in minor units. The attempt is persisted and the same pending provider order is reused for a repeated start. An unknown provider result is marked for review.
5. **Checkout:** Passenger `Payment.jsx` loads Razorpay Checkout and opens it with the server-returned key ID, amount, currency, and order ID. No client-side success state itself confirms the booking.
6. **Checkout verification:** The callback posts to `/payments/bookings/:bookingId/verify`. Backend verification checks the HMAC over the server-held order ID and payment ID, fetches payment details from Razorpay, and checks the returned ID, order association, `captured` status, amount, and currency.
7. **Webhook verification:** `POST /payments/razorpay/webhook` captures the exact JSON bytes in Express middleware. The lifecycle validates the webhook HMAC and event ID, hashes/deduplicates event payloads, and fetches captured payment details before it accepts capture. Failed events mark the attempt failed; they do not confirm a booking.
8. **Confirmation and ticket:** After valid capture, the backend saves the payment record, claims the held seats, conditionally confirms the booking, and upserts the stable ticket number `T-<PNR>`. Late capture or failed seat/booking confirmation enters review and does not issue a ticket. Passenger confirmation renders a ticket only when booking status is confirmed and a server ticket reference exists. Admin payments are read-only records/attempts; no Admin action initiates payment or issues a ticket.

## Findings and confidence

| Finding | Classification | Evidence and impact |
|---|---|---|
| Razorpay sandbox is disabled because the required local Test Mode settings are missing. | **Confirmed** | Boolean-only `.env` inspection and live config endpoint both report disabled. Current UI action creates only an unpaid hold, so there is no checkout or payment to verify. This is configuration/setup, not a provider-code defect. |
| Retry after a failed provider attempt is blocked while the original hold is active. | **Confirmed code defect; scenario untested** | `paymentLifecycleService.createOrder` returns an existing order only for `PENDING`; any other existing attempt returns `PAYMENT_ATTEMPT_ALREADY_EXISTS`. The webhook can mark the attempt `FAILED` while leaving the booking `PENDING`. The Passenger `payment.failed` handler only sets an error and re-enables the same button; its next click posts `/bookings` again, which tries to hold the same seats and will be rejected by the existing seat reservation. The user has no in-page path to retry the active booking. No existing test exercises failed-event followed by a retry. |
| Summary amount can differ from the actual server order amount. | **Confirmed UI inconsistency** | `fareUtils.js` adds illustrative 5% GST and a flat ₹15 convenience fee; `BookingSummary.jsx` labels the sum “Final payable amount.” `bookingController.js` stores only base fare × seats, and `paymentLifecycleService.js` creates/validates the order from that server amount. The summary discloses the fees are illustrative, but it does not make them the amount that will be charged. |
| Successful checkout, captured payment, booking confirmation, and ticket issuance work end to end against Razorpay. | **Untested** | Phase 9 tests exercise this sequence with an in-memory store and mock provider only. Sandbox credentials are absent; no real provider or browser checkout was used. |
| Webhook delivery through a public HTTPS endpoint, including provider retries and proxy byte/header preservation. | **Untested** | Signature logic, event replay, and raw-body handling have unit/mock coverage. No public tunnel/provider delivery was exercised. |
| Persisted MongoDB behavior under payment races/failures and reconciliation. | **Untested in this diagnosis** | Lifecycle tests use an in-memory store. No payment-related database scan or write was performed. |

## Safe automated test results

All selected tests are synthetic/mock tests. They do not use MongoDB or call Razorpay; the configuration test supplies an injected mock `fetch`, and Phase 9 uses an in-memory store plus a temporary local Express server for auth/config-route checks.

- `npm.cmd run test:phase8` — **4/4 passed**: checkout/webhook HMAC, test-mode configuration gate, and transition rules.
- `npm.cmd run test:phase9` — **17/17 passed**: mocked order creation, ownership, signature/capture validation, expiry review, webhook capture/replay, stable ticket, and route authorization/config behavior.
- `npm.cmd run test:payment-config` — **5/5 passed**: synthetic configuration and mocked provider behavior; no real provider request.
- `npm.cmd run test:payment-audit` — **16/16 passed**: synthetic reconciliation fixtures and mocked connection metadata; no database/provider access.

These tests validate important safeguards, including signature checks, captured-payment checks, and ticket gating. They do **not** cover the failed-attempt retry path or real sandbox/browser/webhook integration.

## Recommended fixes, in priority order

1. **Fix failed-payment recovery before sandbox testing.** Add an explicit retry path for the existing owned `PENDING` booking and active seat hold. Define safe attempt/order reuse or creation rules and keep capture verification, idempotency, seat ownership, expiry, and booking safeguards in force. Add mock tests for `payment.failed → retry → captured success`, repeated retries, and late capture.
2. **Make the displayed amount match the server charge.** Either remove/rename the illustrative additions so they cannot read as the payable amount, or implement an authoritative server-side quote and use that same amount for booking, order, and checkout. Do not collect an amount that has not been validated server-side.
3. **Only after the owner configures Test Mode privately, run a controlled sandbox checkout.** Keep secrets out of chat, frontend bundles, and reports. Confirm the config endpoint reports `enabled: true` and mode `test` before any checkout; then verify success, failure/retry, webhook, and ticket behavior. This diagnosis intentionally did not configure credentials or contact Razorpay.

**Best next step:** repair and add safe automated coverage for the failed-payment retry flow before enabling or exercising Razorpay sandbox checkout. The current disabled configuration already explains why checkout does not open; enabling it now would expose the confirmed retry gap during failure testing.

## Local demo booking implementation (2026-10-11)

The local unpaid booking flow is implemented behind the explicit backend setting `LOCAL_DEMO_BOOKINGS_ENABLED=true`. It is disabled when the setting is missing, blank, or anything other than the literal `true`. The setting was **not** added to `.env` or enabled during this work. The backend must be restarted after an owner adds the setting privately.

When enabled, Passenger `Payment.jsx` labels the action **“Save unpaid demo booking”** and posts to the authenticated `POST /api/v1/bookings/local-demo` route. `GET /api/v1/bookings/config` exposes only whether this local feature is enabled. The route requires the existing Passenger `USER` authentication and reuses the same booking creation service as normal passenger bookings: it validates the selected schedule, server fare, passenger fields, layout and availability; writes a normal `PENDING` booking, passenger details, and `HELD` seat rows; and uses the existing unique PNR and schedule/seat constraints. A deterministic user-scoped PNR based on the client `Idempotency-Key` lets repeated/concurrent requests return the same booking without adding a database collection or index. A repeated key with different payload is rejected. Expired requests are marked `EXPIRED` and cannot recreate a hold under the same key.

The saved booking is tagged `bookingMode: LOCAL_DEMO`; its payment status remains `UNPAID`, and the implementation does not invoke payment creation, payment persistence, or ticket creation. Confirmation and My Bookings call out that payment was skipped and that the reservation is not a travel ticket. Holds still expire after 15 minutes. Razorpay config, checkout, payment verification, capture validation, and webhook logic are unchanged; the local-demo flag alone does not enable Razorpay.

### Verification

- `npm.cmd run test:local-demo-bookings` — **9/9 passed** using an isolated in-memory store: explicit feature gate, Razorpay remains disabled without credentials, persisted booking/passenger/seat data and server fare, unpaid/no-payment/no-ticket state, unavailable-seat rejection, concurrent idempotency, competing passengers for the same seat, passenger-scoped request keys, and expired-hold handling.
- `npm.cmd run test:phase8` — **4/4 passed**.
- `npm.cmd run test:phase9` — **17/17 passed** with mock provider/in-memory store.
- `npm.cmd run test:payment-config` — **5/5 passed** with synthetic credentials and mocked fetch.
- `npm.cmd run test:payment-audit` — **16/16 passed** with synthetic data.
- Passenger `npm.cmd run build` — **passed**.
- `node --check` on the new booking service, booking controller, booking routes, and new test script — **passed**.

No local MongoDB records were read, created, or changed; no database-backed integration script was run; no Razorpay request was made. The booking service tests establish behavior against a mock store, not a live MongoDB instance. The existing unique indexes are relied on for concurrency and no new indexes are introduced. A safe manual persistence check still requires explicitly enabling the setting, restarting the backend, and using a fresh Passenger account/session and currently available schedule/seat.

### Enable for a local demo

1. Privately add `LOCAL_DEMO_BOOKINGS_ENABLED=true` to the backend process environment (or backend `.env` if the owner has verified that file is private and untracked).
2. Restart the backend. Keep local MongoDB pointed at `127.0.0.1:27017/gsrtc_tracker` and leave Razorpay settings untouched.
3. Confirm `GET http://127.0.0.1:5000/api/v1/bookings/config` returns `localDemoEnabled: true`.
4. Sign in as a Passenger, choose an available schedule and seats, and select **Save unpaid demo booking**. The result should show a PNR and `PENDING` / `UNPAID`; no ticket is valid or issued, and the hold expires after 15 minutes.

**Implementation limitation:** Automated checks use an in-memory repository. This change was not enabled against the existing local database, so real MongoDB persistence and UI-to-API behavior remain unverified here. Do not describe a live local booking as verified until that owner-enabled check is performed.

## Pre-enable implementation review (2026-10-11)

**Review scope and safety:** Reviewed the local-demo service, booking controller/store, booking route, Mongoose Booking/BookingPassenger/BookingSeat schemas, existing report, and isolated test script. Re-ran only in-memory/mock tests and frontend builds. No `.env` values were displayed or changed; the flag was not enabled; no service was restarted; no MongoDB connection, provider call, or booking request was made; no records were changed. The only file changed in this review is this report.

### Findings

| Finding | Classification | Evidence and effect |
|---|---|---|
| The enable flag defaults off when missing, blank, or not exactly the string `true`. | **Confirmed** | `isLocalDemoBookingEnabled` checks only `env.LOCAL_DEMO_BOOKINGS_ENABLED === 'true'`; the isolated gate tests pass. |
| The feature is not guarded against production or a remote database. | **Confirmed blocker** | The same gate has no `NODE_ENV` or database-target/host check. `connectDB` independently supports Atlas unless local mode is explicitly selected, and the local-demo route does not verify the active connection. Therefore a production deployment with the flag accidentally set to `true` can expose unpaid demo booking, regardless of the database target. Default-off alone does not prevent accidental production enablement. |
| Booking persistence uses multiple independent MongoDB writes with compensation, not a transaction. | **Confirmed limitation** | The controller store calls `Booking.create`, `BookingPassenger.insertMany`, then reserves each `BookingSeat`; it passes no `ClientSession`. On failure it attempts deletion, with an expiry fallback if cleanup fails. Partial writes and cleanup behavior under real database errors are not covered by mocks. |
| Database seat concurrency depends on the declared unique index actually existing. | **Declared, enforcement unverified** | `BookingSeat` declares unique `{ scheduleId: 1, seatNumber: 1 }`; `Booking` declares unique PNR. Backend connection config has `autoIndex: true`, but no database was contacted, so index build/existence and duplicate-key behavior are unverified. The in-memory test imitates duplicate-key constraints rather than exercising MongoDB. |
| Expired-hold idempotent replay can remain stuck as “in progress” after MongoDB TTL removes seat rows. | **Confirmed code/test mismatch** | `BookingSeat.holdExpiresAt` has a TTL index with `expires: 0`. Replay waits for passenger and seat child counts to equal the request before it checks whether the booking expired. Once TTL removes expired seat rows, the replay reaches `BOOKING_REQUEST_IN_PROGRESS` instead of `BOOKING_HOLD_EXPIRED`. The mock store retains expired seat rows, so its expired-hold test cannot reveal this. |
| The mock suite does not prove MongoDB atomicity, index enforcement, TTL behavior, or route-level ownership. | **Confirmed coverage gap** | The local-demo tests use `Map`/arrays and a fake store; their duplicate-seat and duplicate-PNR behavior is handwritten. They test owner-scoped store lookup, but do not mount the actual local-demo controller route and auth middleware. There is no isolated real-Mongo integration test in the selected suite. |

### Safe integration-test feasibility

A real Mongoose integration check **can be run safely without touching existing records**, but it has not been run in this review. It must connect only to loopback MongoDB on `127.0.0.1:27017` using a newly generated scratch database name that is not `gsrtc_tracker`; assert the parsed host and database name before any write; use synthetic fixture documents; verify the actual unique indexes, duplicate/concurrent seat collision, persistence, rollback, and TTL/replay behavior; and drop only that exact scratch database in cleanup. The current `connectDB` forces the database name to `gsrtc_tracker`, so a safe integration harness would need a direct, explicitly guarded Mongoose connection to the scratch DB rather than `connectDB`. The current controller's store is module-local, so exercising that adapter end-to-end may require a test seam; this review did not change code to add one. If the local MongoDB is unavailable or the guard cannot prove loopback plus the scratch DB, the test must stop before writes.

### Isolated verification rerun

- `npm.cmd run test:local-demo-bookings` — **9/9 passed**, in-memory store only.
- `npm.cmd run test:phase8` — **4/4 passed**, unit only.
- `npm.cmd run test:phase9` — **17/17 passed**, mock provider and in-memory store.
- `npm.cmd run test:payment-config` — **5/5 passed**, synthetic settings and mocked fetch.
- `npm.cmd run test:payment-audit` — **16/16 passed**, synthetic fixtures and mocked connection metadata.
- Passenger `npm.cmd run build` — **passed**.
- Admin `npm.cmd run build` — **passed**; Vite emitted existing native-config and large-chunk warnings.

No test in this list connected to MongoDB or contacted Razorpay. Passing these tests does not demonstrate real persistence.

### Blockers before enabling local-demo booking

1. Add and test a hard production refusal, and require a verified loopback/local database target before the feature gate can return enabled. Until then, the flag is not production-safe.
2. Correct expired idempotent replay so MongoDB TTL cleanup cannot leave a request permanently classified as in progress; add a test modeling TTL deletion.
3. Run a guarded integration test against a separate loopback scratch database to verify real index enforcement, concurrent seat conflicts, persisted children, rollback/error behavior, and TTL expiry. Do not use or clean up the existing `gsrtc_tracker` database for this test.
4. Add a route/controller ownership test for the actual authenticated local-demo endpoint, since current ownership coverage is at the mock-store service layer.

**Enablement decision:** Do not enable yet. The production guard and TTL/idempotency mismatch are code blockers, and MongoDB index/rollback behavior remains unverified.

## Phase 5A - Payment system read-only audit (2026-10-12)

### Scope and safety
Reviewed the payment diagnosis history and current payment lifecycle, Mongoose payment store and schemas, booking controller/service and seat state, payment routes and raw webhook middleware, Passenger payment/summary/booking pages, Admin payment records page/API, environment validation/example variable names, and payment test scripts. Did not inspect or output environment values. No source/configuration was changed, no database was accessed, and no Razorpay or other provider request was made. The only changes for this phase are this report and the full-project audit.

### Current configuration
The current ignored backend `.env` has none of the required entries `RAZORPAY_MODE`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` (presence-only check; no values displayed). `src/payments/razorpayScaffold.js` enables the adapter only for exact `RAZORPAY_MODE=test`, a clean `rzp_test_...` key ID, and non-empty server-side key and webhook secrets. Adapter requests are hardcoded to Razorpay's API and are reachable only when that gate passes. The current config therefore fails closed; this is a local sandbox configuration gap, not a defect in the gate. `.env.example` does not list Razorpay variables, so it does not document how optional test mode is configured. No live-mode path is supported by this adapter. No provider config endpoint was called in this phase.

### Current flow traced
1. Passenger `Payment.jsx` first reads public payment and booking configuration. It posts `POST /api/v1/bookings` to create a server-priced pending booking/15-minute held-seat reservation. The server uses `Schedule.baseFare * seat count`; it ignores browser-supplied fare for charging.
2. If the backend payment config says enabled, Passenger posts `POST /api/v1/payments/bookings/:bookingId/order`; backend checks owner, pending booking, current fare, hold and seat rows, then creates/reuses an INR order in minor units. Checkout is opened only with the returned order ID, amount, currency and test key ID.
3. Checkout success posts the order-associated callback fields to `/verify`. Backend verifies HMAC using the persisted order ID, fetches the payment from the provider, then checks payment ID, order ID, captured status, amount and currency.
4. Webhooks preserve the raw JSON bytes and require the configured webhook HMAC and event ID. Event ID plus payload hash detects sequential duplicates and mismatched replays. `payment.captured` is independently fetched and checked. `payment.failed` only moves PENDING/FAILED attempts to FAILED; it does not confirm a booking.
5. A verified capture writes the PAID payment record, claims held seats, conditionally confirms the booking, and upserts the ticket. An expired hold, lost seat claim, missing booking or failed confirmation enters REVIEW and does not issue a ticket. Passenger ticket rendering and Admin/Conductor manifest helpers require confirmed booking state. Admin payment records have no edit/create/delete handlers; the page says payment/refund processing is read-only/not implemented.

### Findings

| Severity / classification | Finding and evidence | Impact and smallest safe proposed fix |
|---|---|---|
| **Medium - confirmed defect** | **Failed payment cannot be retried through the current Passenger flow.** `paymentLifecycleService.createOrder` reuses an existing attempt only while its state is PENDING with an order ID; otherwise it throws `PAYMENT_ATTEMPT_ALREADY_EXISTS`. The `payment.failed` webhook moves the attempt to FAILED but intentionally leaves the booking PENDING and its seat hold active. In `Payment.jsx`, the failure callback only shows an error and re-enables the original action; that action posts a new `/bookings` request instead of retrying the owned booking. My Bookings explains the failure but has no retry action. The active unique seat reservation blocks that new booking. Existing Phase 9 checks cover repeated pending order start, but do not cover failed event -> retry. | Passenger is blocked until the 15-minute hold expires and must start over. Add an owner-scoped retry action for the existing pending booking/active hold, with explicit rules for reusing or creating an order after failure, and tests for repeated/late capture. Preserve amount/signature/capture/expiry and idempotency checks. |
| **Medium - confirmed display/charge mismatch** | Passenger `fareUtils.js` adds illustrative GST and a convenience amount; `BookingSummary.jsx` calls the total "Final payable amount" and its sticky button labels it "payable". `Payment.jsx` displays that client total as an estimate. Backend booking creation and order validation use only server `baseFare * seats`; an order would therefore differ from the amount presented in the summary. The disclosure says the added charges are illustrative, but the prominent payable labels still conflict with actual server charge. | Once checkout is enabled, users can see a displayed total different from the provider order. For now, remove the illustrative additions or label the base fare consistently; alternatively implement one server quote consumed by booking, order, and UI. Do not collect client-calculated additions. |
| **Low - confirmed idempotency gap; harmful effect unverified** | Webhook uniqueness is enforced by a declared unique `{provider,eventId}` index. On duplicate-key, `handleWebhook` reads the existing event and returns only for PROCESSED/IGNORED; RECEIVED or RETRY proceeds directly into processing. There is no atomic claim/PROCESSING state, so simultaneous deliveries of the same valid event can both fetch/process it. Sequential duplicate handling is covered by Phase 9; concurrent duplicate delivery is not. | Duplicate processing/provider calls can occur during concurrent redelivery. Add an atomic claim for an event before side effects and test simultaneous deliveries; retain retryability when a prior handler failed. No wrong booking/ticket result was demonstrated in this read-only audit. |
| **Informational - confirmed configuration gap, not a code defect** | Presence-only local configuration review shows the four Razorpay settings absent, so adapter readiness is false. `.env.example` also omits the optional payment variable names. | No checkout can run locally under current config. If sandbox setup is later desired, document optional Test Mode variables with placeholders and configure privately; do not add real credentials to source control. No setup should occur before the retry blocker is addressed. |

### Safeguards and unresolved concerns
- The inspected flow checks HMACs with timing-safe comparison, fetches provider payment details, and checks captured status, order association, amount and INR currency before confirmation. Client callback alone does not mark a booking paid.
- Pending/failed/expired/review states do not create a ticket. A valid capture after an expired hold can produce a PAID payment record and REVIEW attempt while the booking remains unconfirmed and no ticket is issued. This is an explicit safe no-ticket branch but implies a captured customer payment needing reconciliation/refund; provider-side handling and actual refund workflow were not verified. Refunds are not implemented.
- Captured-payment and webhook operations are multi-document writes without a transaction in the inspected store. Unique/upsert operations and compensation/reconciliation limit duplicates, but behavior under real Mongo write failures/races was not exercised. Actual production index presence is not verified here.
- Webhook replay behavior was inspected in code and sequential mock coverage. Public HTTPS delivery, provider retry timing, reverse-proxy raw-body/header preservation, and simultaneous webhook execution remain untested.
- The report's prior statement that all four local payment settings were absent is consistent with the current presence-only check. No secret value is included here.

### Safe tests run
These existing scripts use synthetic fixtures/mocks; no configured database or provider was used:
- `npm.cmd run test:phase8`: 4/4 passed.
- `npm.cmd run test:phase9`: 17/17 passed.
- `npm.cmd run test:payment-config`: 5/5 passed (synthetic settings and injected mock fetch).
- `npm.cmd run test:payment-audit`: 16/16 passed (synthetic data and mocked connection metadata).
- Total: 42/42 checks across four scripts. These tests validate the listed mock safeguards but do not cover failed-payment retry, concurrent duplicate webhook deliveries, persistent Mongo behavior, or live sandbox checkout.

### Prioritized fixes
1. Implement and test retry on the existing owned pending booking/active seat hold after a failed attempt. This is the highest-priority confirmed payment defect and the single recommended next implementation step.
2. Align Passenger fare labels and totals with the server-priced amount, or implement a single authoritative server quote.
3. Add atomic webhook in-progress claiming and concurrent duplicate tests.
4. If Test Mode is to be enabled later, document optional variable names using placeholders and perform controlled sandbox verification only after the retry path is covered.

No payment code or configuration was changed. No provider or database access occurred. No files were staged, committed, or discarded.

## Phase 5B - Existing-booking payment retry (2026-10-12)

### Implementation
- Added authenticated `POST /api/v1/payments/bookings/:bookingId/retry`, protected by the same `verifyToken` and Passenger `USER` role middleware as order creation. The service looks up the booking by both ID and authenticated owner, requires `PENDING`, and requires an existing owner-associated attempt with a known provider order in `FAILED` or `PENDING` state.
- The retry revalidates current schedule base fare against the persisted booking total, exact INR currency and attempt amount, non-expired booking hold, and every held seat. It reactivates a FAILED attempt with a conditional FAILED -> PENDING update, clears the prior safe failure code, and reuses the same provider order. Concurrent/repeated retry requests return that same order; they do not create another attempt or provider order. An attempt with mismatched amount/currency/provider, unknown order result, expired hold, or unavailable seats is rejected.
- Existing `POST /order` retains idempotent pending-order behavior. If invoked again for a known FAILED order it uses the same safe reactivation path. Paid checkout, signature verification, capture validation, webhook verification, and ticket upsert contracts remain intact.
- Passenger `Payment.jsx` retains the booking created for the current flow. After a provider failure or checkout dismissal, its action retries `/payments/bookings/:id/retry` for that booking instead of posting another `/bookings` request. Checkout load/order errors also retain the booking so a second click cannot silently make a conflicting booking.
- Late capture from the reused order remains subject to provider ID/order/amount/currency/captured checks and the active hold/seat claim rules. A valid late capture confirms once and the stable ticket upsert remains idempotent. A distinct second captured payment ID after one capture has been accepted is rejected as a payment-ID mismatch; it cannot issue a second ticket, but would require payment reconciliation.

### Focused test coverage
Expanded `src/scripts/testPhase9PaymentLifecycle.js` with cases for: same booking/order retry after FAILED; amount and INR consistency; simultaneous repeated retry returning one order; owner denial; expired hold rejection without a second order; an existing attempt amount mismatch; late capture after retry; a distinct second capture not changing confirmation or duplicating a ticket; and Passenger-only middleware on the retry route.

### Verification
- `npm.cmd run test:phase8`: 4/4 passed.
- `npm.cmd run test:phase9`: 25/25 passed.
- `npm.cmd run test:payment-config`: 5/5 passed.
- `npm.cmd run test:payment-audit`: 16/16 passed.
- `npm.cmd run test:local-demo-bookings`: 12/12 passed.
- `npm.cmd run test:auth`: 14/14 passed.
- `npm.cmd run test:registration-password`: 5/5 passed.
- `npm.cmd run test:login-security`: 9/9 passed.
- `npm.cmd run test:db-config`: 6/6 passed.
- Total backend checks: 96/96 across nine scripts. Payment tests use synthetic credentials/injected provider mocks; booking/auth suites use isolated stores, mocks, or loopback-only route checks.
- Passenger `npm.cmd run build`: passed. `node --check` passed for the changed backend service, controller, route, and Phase 9 script. `git diff --check` passed.

No MongoDB or payment provider was contacted. No Razorpay sandbox or real payment was exercised, and no database records were read or changed. The behavior is demonstrated by mocks/in-memory fixtures, not by persisted MongoDB tests. Current sandbox configuration remains absent, so no checkout was initiated. Existing uncommitted work was preserved; nothing was staged or committed.

### Remaining limitations
- Retrying reuses the same provider order because the schema permits one payment attempt per booking and a known order result is needed to handle late events safely. A separate retry order/history would require a schema/index design change that is outside this phase.
- If two different payment IDs are captured against the reused order, the first verified capture may confirm the booking; a subsequent distinct capture is rejected and requires manual reconciliation/refund. There is no refund workflow.
- A successful database-persistence or live provider/browser retry has not been verified.

The Phase 5A recommendation to implement an existing-booking retry is addressed by this section. The fare-label mismatch and concurrent webhook event-claim gap remain open audit findings.

## Phase 5D - Concurrency-safe webhook processing (2026-10-12)

### Confirmed race and implementation
The previous event handler used a unique `{ provider, eventId }` record to detect sequential duplicates, but did not atomically claim a newly received or retryable event. Two workers could both observe a nonterminal event and fetch/process it. Separately, capture handling checked `providerPaymentId` in memory before writing, so distinct captured payment IDs could race past that check. The booking and ticket writes were mostly idempotent, but the capture/accounting result was not safely reconciled.

- `PaymentWebhookEvent` now has a persisted `PROCESSING` state, opaque processing token, start time, and attempt count. `mongoosePaymentStore.claimWebhookEvent` uses one conditional `findOneAndUpdate` to claim RECEIVED/RETRY rows or reclaim a PROCESSING row whose five-minute lease has expired. Terminal transitions and retry transitions require the worker's token and clear its lease fields. A duplicate delivery while an active worker owns the claim receives `503 WEBHOOK_PROCESSING`, preserving provider retry behavior. A completed/ignored duplicate is acknowledged without processing. A stopped worker's stale lease can be reclaimed after five minutes.
- Capture processing atomically claims the first provider payment ID on the payment attempt. Repeated processing of that same ID remains idempotent. A distinct valid captured ID is recorded as an actual PAID provider transaction, while the attempt is set to `REVIEW` with `MULTIPLE_CAPTURED_PAYMENTS_REQUIRES_RECONCILIATION`; that second capture cannot replace the first ID, clear the reconciliation outcome, confirm the booking again, or create a second ticket.
- Existing unique keys remain the durable backstop: webhook `{provider,eventId}`, payment-attempt `providerPaymentId`, payment `transactionId`, and ticket `ticketNumber`. Duplicate-key races on payment and ticket upserts now resolve to the existing matching record and reject a cross-booking collision. Booking confirmation remains conditional on PENDING, and final payment-attempt writes are fenced by the claimed capture ID and eligible state.
- Signature verification still precedes event persistence. Provider fetch errors leave the event in RETRY and return the existing 502 provider-unavailable outcome; a concurrent active claim returns 503. Invalid signatures are rejected before an event is written. No payment provider/refund API was called, and no automatic refund is attempted.

### Verification
`node src/scripts/testPhase9PaymentLifecycle.js`: **31/31** passed. New checks cover sequential duplicate delivery, concurrent identical delivery (only one provider fetch and one ticket/payment effect), processing-lease recovery, transient provider failure and retry, invalid signatures, and distinct captured IDs being recorded for reconciliation without another ticket. Existing retry, late capture, expiry, fare/order/currency, booking, and payment authorization checks also passed.

Additional isolated regression scripts passed: Phase 8 payment scaffold 4/4; booking pricing 7/7; local-demo booking service 12/12; authentication 14/14; registration password 5/5; login security 9/9; Razorpay configuration 5/5; payment reconciliation audit 16/16. Total: **103/103 checks across nine scripts**. Tests used synthetic data, injected providers, in-memory stores, and loopback-only mocked route checks. No MongoDB persistence/concurrency test was run, no external provider was contacted, and no real payment was initiated. The `npm run` wrappers could not be invoked because this Windows PowerShell environment blocks `npm.ps1`; the same package-script Node entrypoints were run directly and passed.

### Persistence scope and remaining risks
The implementation uses atomic Mongoose query shapes and model-declared unique indexes, but these changes were not exercised against MongoDB; the actual deployed index presence and concurrent Mongoose behavior remain unverified. No main or scratch database was accessed. The five-minute lease allows restart recovery; while a lease is live, duplicate delivery receives 503. A genuinely second capture remains a manual reconciliation/refund case: both captured transactions are recorded, the attempt is marked REVIEW, and the system does not claim or perform a refund. Provider retry timing, production multi-instance behavior, and operator reconciliation procedures remain unverified.

This supersedes the earlier Phase 5A/5B/5C notes that concurrent webhook claiming and distinct-capture handling were unresolved. No `.env`, payment credential, database record, staging state, or commit was changed.

## Phase 5E - Disposable MongoDB webhook persistence verification (2026-10-12)

### Target isolation and execution
Before the test connected, the resolved application Mongo configuration was checked without displaying its URI or credentials and verified as LOCAL `127.0.0.1:27017/gsrtc_tracker`; the local MongoDB service was running and loopback port 27017 was reachable. The integration runner then connected directly to loopback with auto-index creation disabled, verified the live connection host/port/database name, and confirmed the randomly generated scratch database did not exist before its first write. It did not connect to `gsrtc_tracker`, Atlas, Razorpay, or any external service.

The disposable database used was **`gsrtc_payment_webhook_37dd9d2b1b5c`**. The test created Mongoose-declared indexes and synthetic schedule, booking, seat-hold, attempt, event, payment, and ticket records. After assertions, it deleted only record IDs resolved from this run's generated booking IDs, event IDs, payment transaction IDs, and PNRs; cleanup verified those IDs were gone. The scratch database and its empty collections/indexes were retained; no database was dropped and no unrelated records were eligible for cleanup.

### Persistence results
`node src/scripts/testPaymentWebhookMongoIntegration.js`: **12/12 passed**. MongoDB `listIndexes` confirmed unique indexes for webhook `{provider,eventId}`, attempt `{bookingId}`, `{idempotencyKey}`, partial `{providerOrderId}` and `{providerPaymentId}`, payment `{transactionId}`, ticket `{ticketNumber}`, and booking-seat `{scheduleId,seatNumber}`.

The real Mongoose store and local MongoDB demonstrated: sequential duplicate acknowledgment from persisted PROCESSED state; one lease owner for two concurrent identical deliveries (the other receives 503); one persisted confirmation/payment/ticket; successful RETRY reclaim after a mocked transient provider error; stale PROCESSING lease recovery after disconnect/reconnect and a fresh database read; second capture persistence with the attempt retained on the original capture and moved to REVIEW, the booking remaining confirmed, and exactly one ticket; and concurrent duplicate-key payment/ticket upserts resolving to one persisted record each. Provider order/payment lookups were mocked and signed with synthetic test-only data; no provider request or charge occurred.

Related safe regression scripts passed **103/103**: Phase 9 payment lifecycle 31/31, Phase 8 payment scaffold 4/4, booking pricing 7/7, local-demo booking service 12/12, authentication 14/14, registration password 5/5, login security 9/9, Razorpay configuration 5/5, and payment reconciliation audit 16/16. Across the real-Mongo integration and these regressions, **115/115 checks passed**. The PowerShell `npm.ps1` wrapper remains blocked by system execution policy; package-script Node entrypoints were invoked directly. No test failed or was skipped among these suites.

### Remaining scope and risks
This verifies local standalone MongoDB persistence, declared unique indexes, and database-level concurrency in the scratch environment. It does not establish index presence on another deployment, replica-set/transaction behavior, production multi-instance timing, provider delivery/retry policy, or Razorpay sandbox behavior. Duplicate active deliveries get 503; a crashed worker can be reclaimed after the five-minute lease. A distinct actual second capture remains an operator reconciliation/refund case; automatic refunds are unsupported. No main database contents, `.env`, credentials, staging, or commit state were changed.

## Phase 5F - Payment readiness review (2026-10-12)

### Current consistency checks
- Schedule quote uses backend `baseFare * seat count`, rounded to paise. Booking creation recalculates that fare and persists the result; Passenger payment display uses the saved booking response. Initial order and retry compare the current schedule fare, booking total, attempt amount, INR currency, PENDING booking, active hold, and HELD seat rows. A fare change after the quote is reflected when booking is created; a fare change after the hold but before order/retry causes a safe `409 BOOKING_FARE_MISMATCH` rather than creating/reusing an order at a different price.
- Capture checks captured status, server-held order ID, attempt amount in INR minor units, attempt currency, and provider payment ID. A valid late capture can complete the same booking if its seats remain held, or if all its seats were already claimed before a prior process interruption. If the booking/hold has expired and its seats were not already claimed, the capture is recorded and the attempt is put in REVIEW; the booking is not confirmed and no ticket is issued. Duplicate webhook deliveries use the 5D event lease and stable upserts; Phase 5E verified these behaviors against local standalone MongoDB.
- **Confirmed defensive gap, conditional reachability:** capture processing compares provider amount to `PaymentAttempt.amountMinor` but does not compare the persisted `Booking.totalAmount` with that attempt before confirming and issuing a ticket. Booking creation sets the booking total server-side, and a source search found no normal route that edits it, so an inconsistent booking requires out-of-band mutation, legacy data, or corruption; it was not observed in the scratch test. Add a fail-closed equality check and a mismatch test before enabling real test-mode checkout. The ticket fare comes from the booking total, making this a payment/ticket accounting integrity check.

### Confirmed gaps versus owner decisions
- **Schedule fare locking — owner/product decision required.** Current behavior treats order creation as a fare revalidation point. If the schedule fare changes while a booking hold is active, initial checkout or retry is rejected, even though the booking retains its original total and held seats until expiry. Decide whether the fare is guaranteed at hold creation or must be refreshed/rebooked after a schedule change. No fare policy or new fee is inferred here.
- **Multiple captured payment IDs — handling guard exists; recovery policy is missing.** A distinct valid second capture is recorded as a second PAID transaction and moves the attempt to REVIEW without replacing the first payment ID or issuing another ticket. No refund flow exists. The owner must choose automatic full refund versus manual reconciliation, identify the authorized operator/approval path, and define customer/accounting handling. No refund is initiated by this implementation.
- **Sandbox configuration — currently absent.** A value-suppressed local configuration check found `RAZORPAY_MODE`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` all missing. `.env.example` intentionally contains no credentials. The code enables only exact `RAZORPAY_MODE=test`, a key ID matching `rzp_test_[A-Za-z0-9]+`, and nonempty trimmed key and webhook secrets. Owner setup must use test-only values in ignored local configuration; no credentials were generated or contacted.
- **Confirmed webhook implementation defect, low operational severity:** after atomically claiming an event, `handleWebhook` attempts `createWebhookEvent` again for the same provider/event ID (the redundant block at lines 242-249). With the verified unique index this causes a duplicate-key exception on every first delivery, which the handler catches and ignores before continuing. The 5E database run showed correct effects despite this, but normal processing unnecessarily depends on the duplicate-error path; if the event index is missing in another deployment, it can insert another event and then fail its token-scoped update. Remove the repeated insert and add an assertion that a first delivery creates exactly one event record.

### Readiness checklist and priority
1. Add the booking-total-versus-attempt-amount/currency invariant before any successful capture can confirm or issue a ticket; mismatch must remain REVIEW with no new ticket. Remove the repeated event insert and add regression coverage for one event-row creation.
2. Obtain owner decisions on fare locking and multiple-capture refund/reconciliation ownership before enabling payment test mode for the demo workflow.
3. Have the owner configure the four test-only settings in local ignored `.env`, then verify readiness through the existing config endpoint without printing keys. Production readiness still requires deployment-owned secrets and tested callback/webhook delivery; no production values belong in the repo.
4. Preserve current expiration behavior: captured payment after an unclaimed expired hold remains paid-but-REVIEW with no ticket; define the eventual customer resolution together with the refund/reconciliation policy.

### Tests and scope
This phase ran isolated scripts directly with Node: Phase 9 payment/webhook lifecycle **31/31**, Phase 8 signature/config scaffold **4/4**, backend booking pricing **7/7**, Razorpay config gate **5/5**, payment reconciliation audit **16/16**, and Passenger price readers **5/5**. Total: **68/68 checks passed**. Tests used in-memory/mocked data and no provider access. The prior Phase 5E scratch MongoDB run remains the persistence evidence (12/12); no database was accessed or mutated in this review. No tests were skipped among the six commands run. No `.env`, code, database, staging, or commit state changed in Phase 5F; only the two requested reports were updated.

**Readiness status:** not ready for Razorpay test checkout until the confirmed amount invariant and redundant event insert are addressed, the owner selects fare-lock and double-capture handling policies, and test-only configuration is intentionally supplied. No real provider, production, or sandbox verification is claimed.

## Task 1 local college-review verification (2026-10-13)

The active backend was verified at `127.0.0.1:5000` against retained scratch database `gsrtc_scratch_470d7f3b20841b060b0d177235e20f3e`. Health returned HTTP 200 with `databaseMode=LOCAL_SCRATCH`, `connected=true`, and that exact database. Passenger on `127.0.0.1:5173` and Admin on `127.0.0.1:5174` each returned HTTP 200. The booking config endpoint returned HTTP 200 and `demoPaymentEnabled=true` only after its handler was corrected to pass the live Mongoose connection into the scratch-target gate.

The scratch HTTP journey used a synthetic Passenger and Admin. Search, schedule availability, and fare quote each returned HTTP 200; `POST /api/v1/bookings` returned 201 and held seat 1A at server fare INR 125; `POST /api/v1/payments/bookings/:id/demo` returned 200. MongoDB showed one payment with `paymentMethod=DEMO_PAYMENT`, `status=DEMO`, INR 125, one confirmed booking, the seat finalized as BOOKED with no hold expiry, and one `T-<PNR>` ticket. A repeated authenticated payment POST returned 200 and kept payment/ticket counts at 1/1. Passenger booking GET and Admin booking/payment GET each returned 200 with the demo status, method, ticket, and explicit label data. The harness removed only records bearing its exact generated test identities/fixture keys and verified removal; database and indexes remain.

Automated regression suites passed **102/102 checks**: Backend 89 (demo service 8, fresh-scratch Mongo integration 1, DB config 8, booking pricing 7, Phase 9 payment lifecycle 32, local-demo booking 12, registration password 5, login security 9, HTTP security 7); Passenger 10 (pricing 5, tracking API 5); Admin 3 (API contract 3). Passenger and Admin production builds passed. JavaScript syntax and `git diff --check` passed. The Mongo integration's first attempt failed because its one-minute hold elapsed during setup; its fixture was lengthened to 15 minutes and the rerun passed with run-owned cleanup. No Razorpay endpoint was called and no money moved.

Browser/UI verification is incomplete: the available computer-use provider inventory had no browser and the in-app browser was unavailable. The Passenger and Admin pages were verified only by HTTP status; their API journey and rendered label implementation were verified through direct local HTTP/data checks and production builds, not visual browser interaction.

### Safety incident and review readiness

The first backend launch command had malformed nested PowerShell quoting. Its process-only flags were lost, so that process fell back to the normal local database path and invoked the server's dotenv loader. Its startup log identified `gsrtc_tracker`; a synthetic Passenger registration call then returned HTTP 201 before the configuration assertion caught demo payments disabled. This confirms that the synthetic account `college-review-470d7f3b20841b060b0d177235e20f3e@example.test` was created in `gsrtc_tracker`. The process was stopped. No `.env` contents were inspected or printed, but dotenv may have loaded values automatically. No further request, database query, or cleanup was made against `gsrtc_tracker`; its state is unverified and this run did not remove the account. An owner must review/remove it directly. The Admin fixture and all subsequent run records were confined to the scratch database.

The currently running backend is scratch-only, dotenv-skipped, and demo enabled; the flow itself passed the local API journey. However, the flow is **not safe to show yet** until the synthetic account in `gsrtc_tracker` is reviewed and removed by an authorized owner; the actual visual Passenger/Admin journey also remains unverified in a browser. Do not claim real payment: all demo records say `DEMO_PAYMENT` / `DEMO` and explicitly identify that no actual payment occurred.

## Task 1 Prompt 3 - Final safety hardening (2026-10-13)

### Startup and endpoint safeguards

- `src/server.js` no longer loads dotenv or discovers `.env` automatically. Before any database connection or listener, non-test startup requires an explicit `USE_LOCAL_DB` or `MONGODB_TARGET` selection.
- The shared Mongo resolver no longer defaults an empty environment to `gsrtc_tracker`. When `DEMO_PAYMENTS_ENABLED=true`, `resolveBackendStartupConfig` refuses startup unless `NODE_ENV` is `development`/`test` and the target resolves to a validated local scratch DB. Scratch requires exact `USE_LOCAL_DB=true`, `MONGODB_TARGET=local`, `ALLOW_LOCAL_SCRATCH_DB=true`, a unique `gsrtc_scratch_<32 lowercase hex>` name, no remote `MONGODB_URI`, and no conflicting local URI. Production, default/main, remote, absent, malformed, and ambiguous demo configurations fail before `connectDB()`.
- The runtime demo gate now uses the same resolver and checks the live direct loopback connection/database name. Both demo-payment POST and the Passenger booking-config endpoint use that gate, so request handling independently refuses unsafe target/environment combinations.

### Verification

The final current-source preflight verified `127.0.0.1:27017/gsrtc_scratch_bc6fe18122504b48a750c0a2d8fe8636` had no collections before startup. The hardened server started on loopback `127.0.0.1:5002`; health and booking config returned HTTP 200 and reported that exact `LOCAL_SCRATCH` database with demo enabled. The Passenger HTTP journey returned: search/availability/quote **200**, booking create **201**, demo-payment POST and retry **200**, Passenger booking GET **200**, Admin booking GET **200**, Admin payment GET **200**. Mongo confirmed one `DEMO_PAYMENT`/`DEMO` payment, a confirmed booking, one finalized seat, and exactly one `T-<PNR>` ticket after retry. Cleanup removed only this run's synthetic scratch records and verified removal; the DB and indexes remain. Persistence regression used separate fresh DB `gsrtc_scratch_888da2c476f0a9295705f59790f06e5f`, cleaned its run-owned records, and retained indexes. No payment provider was contacted.

Focused checks passed **76/76**: Backend **63** (DB/startup configuration 11, actual server fail-closed startup 4, demo-payment service/gate 8, scratch Mongo persistence 1, booking pricing 7, Phase 9 lifecycle 32), Passenger **10** (pricing 5, tracking 5), and Admin **3** (API contract). Passenger and Admin production builds passed when rerun with Vite `envDir` set to an empty temporary directory. Earlier build invocations in this task used Vite's default `envDir` and could have loaded VITE-prefixed `.env` values if present; no values were printed. JavaScript syntax checks and `git diff --check` passed. The Mongo integration retained and cleaned only its fresh database `gsrtc_scratch_92c4002b0e8cd8eab12a42782478ce2c`. Browser tooling remains unavailable; visual UI verification is pending.

### Owner action / readiness

The earlier incident remains unresolved: a previous malformed launch connected to `gsrtc_tracker`, and its synthetic Passenger registration returned 201. The reported account is `college-review-470d7f3b20841b060b0d177235e20f3e@example.test`. This task did not connect to, read, query, or modify `gsrtc_tracker`, and it does not claim that account was removed or absent. The owner must review and remove it. Do not mark the college demo ready until that owner action is complete; browser verification is also pending. No `.env` was opened or printed during this task; the caveat above records possible automatic Vite env discovery by the earlier unsanitized build invocations.

## Phase 11 - Minimal isolated demo-payment flow (2026-10-13)

### Implemented
- Added authenticated `POST /api/v1/payments/bookings/:bookingId/demo`. It checks passenger ownership, a current PENDING hold, every expected HELD seat, current server schedule fare, request amount when supplied, and INR. It refuses a booking with any existing Razorpay attempt/payment.
- Demo payment is disabled unless `DEMO_PAYMENTS_ENABLED=true`, `NODE_ENV` is `development` or `test`, local Mongo is explicitly selected with direct loopback connection, and the connected database is the exact validated `gsrtc_scratch_<32 lowercase hex>` name from `LOCAL_SCRATCH_DATABASE`. `gsrtc_tracker`, remote targets, and production are rejected.
- Reused the existing `payments` collection. A demo row has a booking-specific `DEMO_PAYMENT_<bookingId>` transaction ID, `paymentMethod: DEMO_PAYMENT`, `status: DEMO`, INR currency, server-calculated amount, and selected `paymentOption`. No real transaction ID or provider capture is asserted. Existing PaymentAttempt, Razorpay, checkout signature, and webhook code remain in their provider lifecycle.
- Seat rows are finalized as BOOKED and the booking becomes CONFIRMED. Existing stable `T-<PNR>` ticket upsert and unique ticket-number index provide ticket idempotency. Payment upsert is keyed by its deterministic transaction ID and the existing unique transaction index. Sequential retries and simultaneous in-process retries return the same payment/ticket.
- Passenger now offers UPI/Card/Net banking selection and `Pay Now (Demo)`, with loading/error/success copy and the explicit **DEMO PAYMENT — NOT ACTUAL PAYMENT** label. When enabled, it calls only the demo endpoint for that payment action; Razorpay checkout remains available through the existing real-payment path when demo mode is disabled.
- Passenger booking history and Admin booking/payment records expose the demo status and payment method. Admin labels demo rows as not actual payment. The reports describe this separately from provider-verified payment.

### Verification
The new in-memory service suite passed **8/8**, covering success and seat finalization, wrong owner, expired hold, fare mismatch, invalid currency, retry, concurrent duplicate requests, and environment/database gating. The isolated Mongo integration passed **1/1** against a fresh local scratch database; concurrent requests persisted one demo payment and one ticket, confirmed booking and seats, then deleted only its own records and retained the database/indexes. The final status-endpoint run used `gsrtc_scratch_2ac197b38f8845b1061ef0be3eacf9f5`; the earlier concurrent run used `gsrtc_scratch_8c6260ab68beb11b66b3c76016c2ebb6`, and the first sequential run used `gsrtc_scratch_a1612f7db13be0b95eec7cd3613eba7f`. All three databases were freshly verified and have no test-owned records remaining. No main `gsrtc_tracker` connection was used, and the integration script does not load dotenv.

Regression totals for this task were Backend **68/68** (demo service 8, Mongo persistence 1, Phase 9 lifecycle 32, local-demo booking 12, booking pricing 7, DB configuration 8), Passenger **10/10** (pricing and tracking), and Admin **3/3** (API contract and demo display), for **81/81** assertions. Both Passenger and Admin production builds passed; Admin reported existing Vite `__dirname` compatibility and large-chunk warnings. Node syntax checks passed for the changed backend/Admin JavaScript modules. Node does not accept `.jsx` in `--check`; both JSX applications compiled in their successful Vite production builds. `git diff --check` passed. No live browser checkout was performed, no Razorpay code was invoked, and no real money was transferred.

### Remaining limits
The authenticated HTTP endpoint was not exercised through a live browser session. Mongo persistence/idempotency was exercised directly through the service against scratch Mongo, while owner rejection and unsafe-environment cases use focused service/gate tests. A cross-process Mongo race was not tested. Deployment operators must explicitly configure demo mode against a valid scratch database; it intentionally stays unavailable on the default development database. This flow confirms demo tickets only and is not evidence of real-payment settlement or production readiness.

## Phase 5C - Passenger pricing aligned to backend amount (2026-10-12)

### Source of truth and changes
The authoritative price is the schedule `baseFare` multiplied by the number of selected seats, rounded to the nearest paise. No tax or convenience fee is present in the existing booking business rules, so no new fees were introduced.

- Added `src/bookings/bookingPricing.js` and use it for booking persistence, read-only price quotes, and payment-order amount calculation. Booking records store the rounded rupee total; provider orders use the same helper's integer INR minor-unit value.
- Added authenticated `POST /api/v1/bookings/quote`, which accepts the schedule ID and seat count and returns server `baseFare`, `totalAmount`, and `currency`. It rejects invalid seat counts, missing schedules, and missing/malformed/nonpositive schedule fares.
- Booking responses now include `currency: INR` alongside the persisted `totalAmount`.
- Passenger `BookingSummary.jsx` fetches and displays only the server quote. It no longer calculates GST or a convenience fee, and it disables proceeding when a valid quote is unavailable.
- Passenger `Payment.jsx` displays the booking response's server amount and validates every initial/retry order amount and INR currency against that amount before opening checkout. Retry still uses the existing booking/order amount.
- Replaced `src/utils/fareUtils.js` client-side fee calculations with strict readers for server booking/quote amounts and payment-order minor units. Added backend and Passenger pricing tests.

### Verification
Backend safe suites passed 104/104 checks across 10 scripts:
- `test:booking-pricing` 7/7.
- `test:phase8` 4/4.
- `test:phase9` 26/26.
- `test:payment-config` 5/5.
- `test:payment-audit` 16/16.
- `test:local-demo-bookings` 12/12.
- `test:auth` 14/14.
- `test:registration-password` 5/5.
- `test:login-security` 9/9.
- `test:db-config` 6/6.

Passenger `test:pricing` passed 5/5. Passenger `npm.cmd run build` passed. The first build attempt hit sandbox `spawn EPERM` while Vite started esbuild; rerunning the same build with local process permission completed successfully. Backend syntax checks and `git diff --check` passed.

The tests cover single and multiple seats, fractional fare rounding, quote response values, server summary amount versus checkout minor units, retry amount consistency, missing/malformed pricing, quote validation, and the payment/booking/auth regression suites. All provider behavior used mocks. No external service or database was contacted or modified.

### Remaining risks and limits
The pre-booking quote can become stale if an Admin changes the schedule fare before booking creation; the Payment page replaces it with the new authoritative booking response, and checkout is checked against that saved booking amount. No real provider checkout or persisted Mongo booking/order was tested. A second distinct captured payment ID after one capture remains a manual reconciliation case; duplicate webhook in-progress claiming and refunds also remain open, as recorded in the Phase 5A/5B findings.

This resolves the Phase 5A Passenger fare-display mismatch. No `.env` values or database settings changed; no files were staged or committed.

## Phase 5G - Captured-amount guard and webhook insert cleanup (2026-10-12)

### Changes
`src/payments/paymentLifecycleService.js` now checks the persisted booking total against the associated captured `PaymentAttempt.amountMinor` in INR before claiming seats, confirming the booking, or issuing a ticket. The comparison uses the existing convention of booking totals in rupees and payment amounts in integer paise. A non-finite/unsafe amount, currency mismatch, or amount mismatch moves the attempt to `REVIEW` with `BOOKING_PAYMENT_AMOUNT_MISMATCH` and returns without confirming the booking, changing either amount, or issuing a ticket. The captured transaction remains recorded for reconciliation. Existing duplicate-capture and expired-hold handling remains in place.

Removed the second `createWebhookEvent` call that followed a successful atomic lease claim. The initial event insertion/duplicate handling and the conditional claim remain, preserving unique-index arbitration, active-processing response, RETRY reclaim, and stale-lease recovery.

`src/scripts/testPhase9PaymentLifecycle.js` now verifies that an amount mismatch leaves the booking pending, retains the persisted booking total and capture, marks the attempt for review, leaves the seat held, and creates no ticket. It also asserts one event-create call for normal processing and one additional claim attempt for duplicate delivery, with no repeated payment/ticket effect.

### Verification
Isolated direct Node suites passed **81/81 checks across seven commands**: Phase 9 lifecycle/webhook **32/32**; disposable Mongo webhook persistence/concurrency **12/12**; Phase 8 signature/config scaffold **4/4**; backend pricing **7/7**; payment configuration **5/5**; payment audit **16/16**; Passenger pricing **5/5**. `node --check` passed for both changed JavaScript files, and `git diff --check` passed. The lifecycle unit suite uses mocks/fixtures.

The MongoDB run used fresh disposable database `gsrtc_payment_webhook_e83d6cfc83ef` on `127.0.0.1:27017`, verified absent before writes. Required unique indexes and sequential/concurrent duplicate handling, retry reclaim, stale lease recovery after reconnect/reload, conflicting capture review, and payment/ticket duplicate-key races passed. Cleanup removed only records created by that run and verified those IDs were absent; the scratch database/indexes remain. `gsrtc_tracker` was not used or modified. No provider or external service was contacted. No tests failed or were skipped in these seven commands.

### Remaining readiness limits
No real Razorpay checkout, provider webhook, production MongoDB topology, or production deployment was exercised. The previously identified fare-lock decision, multiple-capture reconciliation/refund policy, and missing local Razorpay test configuration remain owner/readiness items. No refund behavior was introduced. The broader working tree contains unrelated prior uncommitted work; this phase did not stage or commit files.
