# Phase 15A — Razorpay Sandbox Readiness Audit

Audit date: 2026-10-11

## Outcome

**Razorpay sandbox is not ready.** The local backend's payment configuration endpoint reports provider `RAZORPAY`, `enabled: false`, and `mode: disabled`. A private environment check found no configured test mode, key ID, key secret, or webhook secret. It emitted only presence/boolean results; no `.env` values were printed. No checkout, order, payment attempt, provider API call, booking update, or ticket issuance was performed.

The backend health endpoint separately returned `OK`, `LOCAL`, connected, database `gsrtc_tracker`. The configured local target check confirmed loopback and that database name. No database records were read or changed for this payment audit.

## Existing payment implementation

### Routes and checkout

- `GET /api/v1/payments/config` is public and returns only provider readiness plus the public checkout key ID when configured. It currently reports disabled.
- `POST /api/v1/payments/bookings/:bookingId/order`, `GET /api/v1/payments/bookings/:bookingId`, and `POST /api/v1/payments/bookings/:bookingId/verify` require an authenticated `USER` role. Booking lookup is scoped to the authenticated user.
- `POST /api/v1/payments/razorpay/webhook` is unauthenticated at the HTTP auth layer, as required for provider callbacks, but the lifecycle requires a valid HMAC signature and event ID before processing.
- Passenger checkout first creates the normal server-side 15-minute booking hold. With payment enabled, it requests a server-created order and opens Razorpay Checkout. The client success callback is submitted to backend verification; the UI does not treat the redirect/callback alone as confirmation. With payment disabled, it offers only the unpaid-hold action and does not simulate payment success.

### Order, verification, webhook, and ticket lifecycle

- `RAZORPAY_MODE` must equal `test`; `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` must all be nonempty for the adapter to enable. The adapter uses the server-held key secret for Razorpay API calls and the webhook secret for webhook HMAC.
- Order amount is recomputed from the schedule fare and held seat count in INR minor units. The backend checks the pending booking, active hold, and held seat rows before order creation. An attempt is persisted before the external order request; uncertain provider outcomes are marked for review.
- Checkout verification checks the HMAC over the stored order ID and submitted payment ID, then fetches the payment from Razorpay and checks payment ID, order association, captured status, amount, and currency.
- Webhook middleware captures the exact JSON request bytes. The handler verifies those raw bytes, deduplicates `(provider, eventId)`, compares the payload hash on replay, and fetches captured payment status from Razorpay before applying capture. `payment.failed` updates the attempt to failed; it does not confirm the booking.
- A validated captured payment is persisted as a `PAID` Payment record before booking eligibility/seat-claim checks finish. The lifecycle then claims held seats, conditionally confirms the booking, and upserts the ticket reference. Ticket visibility is gated on confirmed booking status. A capture after hold expiry or a failed seat claim is put into review rather than auto-confirmed; in a late-capture case the captured funds can therefore be recorded while the booking remains expired and has no ticket. No refund endpoint/workflow exists, so an operator would need manual review and provider-side refund handling.
- The implementation uses unique indexes declared on `PaymentAttempt` for booking, idempotency key, provider order, and provider payment; `PaymentWebhookEvent` has a unique provider/event ID index. Ticket number and legacy payment transaction ID are unique. The Phase 9 tests verify these lifecycle rules with an in-memory store; deployed MongoDB index presence was not inspected in this audit.
- No MongoDB transaction is used. Attempt capture, Payment upsert, seat claim, booking confirmation, Ticket upsert, attempt confirmation, and webhook-event completion are separate writes. The implementation records review states for several interrupted/mismatch cases, but it does not provide a general reconciliation worker for every crash window. Those standalone-database recovery limits remain a production-readiness gap.

### Configuration findings

The payment gate checks that values are present and mode equals `test`, but it does **not** validate that `RAZORPAY_KEY_ID` has the Razorpay test-key prefix. Therefore a live-looking key ID paired with `RAZORPAY_MODE=test` could pass the current local gate if an operator misconfigures it. This audit did not find credentials, and the gate is currently disabled. The gate also cannot establish that a key ID/secret pair is accepted by Razorpay; that requires a safe provider authentication check after an authorized test account is configured.

Environment variable names used by the implementation: `RAZORPAY_MODE`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`. The audit did not print their values. Payment configuration is validated by the adapter's `isRazorpayTestConfigured`; there is no separate central environment schema for these settings.

## HTTPS webhook testing

The route is supported by the Express app and preserves raw request bytes for signature checking. A local `localhost` endpoint is not publicly reachable by Razorpay. For a sandbox test, use the Razorpay **Test Mode** dashboard and a temporary HTTPS tunnel that forwards its public URL to the local backend on port 5000. Configure the test webhook endpoint as:

`https://<temporary-public-tunnel>/api/v1/payments/razorpay/webhook`

Subscribe only to the lifecycle events the code handles (`payment.captured` and `payment.failed`). Enter the same webhook secret only in the backend's private local environment and Razorpay's Test Mode webhook configuration. Do not expose it in frontend configuration, source control, logs, or the report. Stop the tunnel and remove its dashboard webhook after the test. Razorpay's webhook guidance says localhost cannot receive provider callbacks directly and recommends a tunnel for local testing; it also recommends using test mode for test events. [Razorpay webhook testing guide](https://axisbank-docs.razorpay.com/webhooks/test/), [Razorpay test integration guide](https://razorpay.com/docs/server-integration/python/test-app/).

## Tests and verification actually performed

- `npm.cmd run test:phase8` from `gsrtc-backend/`: **4/4 passed**. Unit checks use synthetic secrets and payloads; no provider, database, API, or real credentials.
- `npm.cmd run test:phase9` from `gsrtc-backend/`: **17/17 passed**. Lifecycle tests use an injected mock provider and in-memory store. The mounted Express auth test uses a mocked user lookup and ephemeral local port. No MongoDB or Razorpay sandbox was contacted.
- `GET http://127.0.0.1:5000/api/v1/health`: real local backend reported `LOCAL`, connected, `gsrtc_tracker`.
- `GET http://127.0.0.1:5000/api/v1/payments/config`: real local API reported `enabled: false`, `mode: disabled`.
- Private configuration inspection: local mode was explicit, the effective local database target was loopback `gsrtc_tracker`, and all Razorpay test configuration presence checks were false. Only booleans were emitted.
- **No real-provider test** was run. No credential authentication request, order creation, checkout, webhook delivery, payment, or data mutation was attempted. No frontend build was needed because no source changed.

## Missing prerequisites and next safe step

Before any sandbox checkout can be tested, the authorized owner must provide an activated Razorpay account with **Test Mode** API key ID/secret and a distinct Test Mode webhook secret, then configure a temporary HTTPS webhook tunnel. Credentials must be entered privately into backend environment configuration; never send them in chat or commit them.

**Next safe implementation step:** Harden `isRazorpayTestConfigured` to require a test-prefixed key ID and add focused tests that explicitly reject live-looking IDs, then keep checkout disabled until the owner supplies test credentials and a read-only Razorpay authentication check succeeds. After that, exercise one controlled test-mode success and failure through Checkout and the HTTPS webhook, including duplicate delivery and invalid signature; do not use real-mode credentials or real charges.

## Safety

No account, booking, payment, ticket, or database record was created, updated, or deleted. No collection was reset or dropped. No remote database was used. No `.env` value, credential, secret, token, or hash was included in this report.

## Phase 15B — Test-mode gate hardening (2026-10-11)

### Changes

- `src/payments/razorpayScaffold.js`: test mode now requires exact `RAZORPAY_MODE=test`, a clean key ID matching `rzp_test_` plus a nonempty alphanumeric suffix, and nonempty clean key and webhook secrets. Whitespace around values, a live key ID, an empty suffix, or unsupported mode fails closed. No fixed key ID suffix length is assumed. Razorpay's official CLI examples show the `rzp_test_` Test Mode key ID prefix; the project's existing Phase 9 mock used the same prefix. [Razorpay CLI credential example](https://razorpay.com/cli/), [Razorpay test integration guidance](https://razorpay.com/docs/server-integration/python/test-app/).
- The adapter already gates every provider fetch on this same configuration function, and the payment lifecycle checks provider readiness before store access. Regression tests now assert that invalid configurations cause zero provider fetches and zero store calls.
- `src/scripts/testPhase8PaymentScaffold.js`: updated valid synthetic config to use the documented test key ID format and added live-key and malformed-key rejection assertions.
- `src/scripts/testRazorpayTestConfiguration.js` and `package.json`: added `npm.cmd run test:payment-config`, covering valid test config; live/test mode conflict; missing, malformed, or whitespace-ambiguous key IDs; missing/blank key or webhook secret; invalid configuration blocking both provider and lifecycle calls; and valid synthetic configuration continuing to permit a mocked provider call.
- No payment controller, webhook, booking, or ticket state behavior was changed. The Passenger and Admin frontends were not changed.

### Capture and duplicate-callback safety review

- After provider fetch confirms a captured payment, `PaymentAttempt` is marked captured and the legacy `Payment` row is upserted as `PAID` before the code checks whether the hold is still valid and the seats can be claimed. Thus a late capture may correctly represent received provider funds while the booking remains `EXPIRED`, the attempt moves to `REVIEW`, and no ticket is issued. No refund endpoint or automatic refund reconciliation exists.
- A repeated webhook with the same `(provider, eventId)` and matching payload hash is idempotently acknowledged once processed. A replay using the same event ID but different body is rejected. If the provider delivers the same payment under a distinct event ID, the captured payment is fetched again; payment transaction, attempt payment ID, and ticket upserts are unique/idempotent by their keys. The Phase 9 test covers repeated same-event delivery and repeated processing with an in-memory store, but not simultaneous distinct-event delivery against MongoDB.
- These writes are not in a MongoDB transaction. A process crash can leave the attempt/payment marked captured/paid while seat claim, booking confirmation, ticket creation, or webhook-event completion is unfinished. Review states cover some failures, but there is no general worker that reconciles every partial state. Do not manually mark bookings confirmed or refund records to hide this condition.
- Minimal follow-up: add a dry-run-first reconciliation command/job that finds captured attempts and `PAID` rows whose booking/ticket state is inconsistent, verifies current provider capture and seat ownership, and emits exact records needing operator review. Only after a documented transition policy and focused crash/replay tests should it perform narrowly scoped idempotent repairs. Keep expired-seat late captures in manual review until refund/alternate-seat policy is approved.

### Validation results

- `npm.cmd run test:phase8` — **4/4 passed**; unit checks with synthetic secrets/payloads, no provider, database, or API.
- `npm.cmd run test:phase9` — **17/17 passed**; mock provider/in-memory store and mocked user lookup, no MongoDB or Razorpay.
- `npm.cmd run test:payment-config` — **5/5 passed**; synthetic credentials and mocked `fetch`; no external request or database.
- Syntax checks passed: `node --check src/payments/razorpayScaffold.js`, `node --check src/scripts/testPhase8PaymentScaffold.js`, `node --check src/scripts/testRazorpayTestConfiguration.js`, `node --check src/controllers/paymentController.js`, and JSON parse of `package.json`.
- No frontend build was run because frontend files were not changed. No real sandbox credential check, checkout, webhook delivery, payment, or database test was performed. Razorpay remains disabled until valid authorized test credentials and HTTPS webhook setup are provided.

### Files changed in Phase 15B

- `src/payments/razorpayScaffold.js`
- `src/scripts/testPhase8PaymentScaffold.js`
- `src/scripts/testRazorpayTestConfiguration.js` (new)
- `package.json`
- `docs/phase15-payment-readiness.md`

**Phase 15B status:** Test-mode configuration now fails closed on live-looking/malformed IDs and incomplete or ambiguous credentials. All executed payment suites pass. No real Razorpay sandbox readiness or transaction is claimed.

**Recommended next step:** Implement the dry-run reconciliation audit for captured-payment/booking inconsistencies before enabling a real sandbox checkout.

## Phase 15C — Read-only payment reconciliation audit (2026-10-11)

### State rules used by the audit

The audit derives its conditions from `Payment`, `PaymentAttempt`, `Booking`, `Ticket`, and `PaymentWebhookEvent` schemas and the existing capture/ticket persistence flow. It is a report only; it does not infer a successful payment from a client callback or change any business state.

- Candidate paid records are `Payment.status === PAID`. Captured attempts are attempts with status `CAPTURED` or `CONFIRMED`, outcome `CAPTURED`, or capture evidence (`providerPaymentId` / `capturedAt`). This includes captured attempts moved to `REVIEW` after a late capture or failed continuation.
- For each candidate, report a missing booking or a booking whose status is not `CONFIRMED` (`PENDING`, `EXPIRED`, or `CANCELLED`). Paid Razorpay rows without a matching captured attempt and captured attempts without their matching Razorpay `PAID` row are also reported. Captured attempts missing the payment reference or capture timestamp are flagged.
- A confirmed booking with candidate paid/captured evidence needs a ticket with the implementation's expected `T-${booking.pnr}` reference, category `INTERCITY`, and status `ISSUED` or `USED`. Missing/ineligible tickets are reported. Any ticket attached to a nonconfirmed candidate booking is reported. Multiple paid payment rows, captured attempts, or ticket documents for one booking are reported.
- Webhook rows in `RECEIVED` or `RETRY` are reported as unfinished. Duplicate `(provider, eventId)` documents are reported if present despite the schema's unique index.
- Findings contain only Mongo record IDs, a category, and a state-based reason. They omit names, emails, mobile numbers, PNRs, amounts, provider order/payment IDs, event IDs, signatures, raw payloads, and secrets.

### Safety and command

Added `npm.cmd run audit:payments:dry-run` (`src/scripts/auditPaymentReconciliationDryRun.js`). It loads backend environment configuration quietly, requires explicit local mode, refuses conflicting local-mode flags, validates one loopback `mongodb://` host on port 27017 and database `gsrtc_tracker`, rejects URI options, connects with `directConnection: true` and `autoIndex: false`, then checks the actual connection database and single-server loopback topology. In explicit local mode it follows `src/config/db.js`: it uses only `LOCAL_MONGODB_URI` or the fixed local loopback default and never reads/connects to `MONGODB_URI`.

The script reads projected fields from `payments`, `payment_attempts`, `bookings`, `tickets`, and `payment_webhook_events` using raw collection `find` calls. It contains no provider adapter, insert/update/delete call, index build, repair switch, or refund path. Connection/query errors are reported generically without echoing configuration or driver details.

Exact command:

```powershell
cd "C:\alsi project\gsrtc-tracker-ui-polish-3\gsrtc-backend"
npm.cmd run audit:payments:dry-run
```

### Tests and actual local inspection

- `npm.cmd run test:phase8` — **4/4 passed**, synthetic unit tests; no API/database/provider.
- `npm.cmd run test:phase9` — **17/17 passed**, mock provider/in-memory store and mocked user lookup; no MongoDB/provider.
- `npm.cmd run test:payment-config` — **5/5 passed**, synthetic credentials and mocked fetch; no external call/database.
- `npm.cmd run test:payment-audit` — **16/16 passed**, synthetic records and mocked connection metadata; tests consistent records, missing/nonconfirmed booking, missing/ineligible ticket, missing payment/attempt pairings, incomplete capture metadata, duplicates, unfinished webhooks, and unsafe DB configurations. No real DB/provider.
- `node --check src/payments/paymentReconciliationAudit.js`, `node --check src/scripts/auditPaymentReconciliationDryRun.js`, `node --check src/scripts/testPaymentReconciliationAudit.js`, and `package.json` JSON parse — passed.
- Real local read-only command `npm.cmd run audit:payments:dry-run` completed against host `127.0.0.1`, database `gsrtc_tracker`: scanned **2 bookings, 0 PAID payment records, 0 captured attempts, 0 tickets, 0 unfinished webhook events; 0 findings**. It made no data changes and contacted no provider.
- The first implementation run refused before connecting because it treated a populated default `MONGODB_URI` as ambiguous. After reviewing `src/config/db.js`, the guard was narrowed to follow the app's explicit local-mode selection while never reading or connecting to that variable. The successful run independently verified the actual local host/database before querying.

### Limitations and remaining risks

- `PaymentWebhookEvent` stores provider/event ID, payload hash, processing state, and safe error code, but no booking/order/payment reference or raw payload. The audit can identify unfinished rows and duplicate stored event IDs, but cannot associate a retry event with a booking or correlate separate event IDs for the same provider payment. Duplicate delivery under the same event ID is represented by one idempotency row, not a second row to count.
- The real scan found no captured/paid payment records, so no real inconsistent payment case was available to inspect. The category behavior is verified only with synthetic fixtures.
- The audit is not a reconciliation worker. It cannot prove current Razorpay capture status, repair a partial write, issue a ticket, or decide/refund a late capture. Genuine sandbox success/failure, webhook delivery/replay, and payment-provider verification remain untested; test credentials and HTTPS webhook setup are still prerequisites.

### Files added/changed in Phase 15C

- `src/payments/paymentReconciliationAudit.js` (new)
- `src/scripts/auditPaymentReconciliationDryRun.js` (new)
- `src/scripts/testPaymentReconciliationAudit.js` (new)
- `package.json`
- `docs/phase15-payment-readiness.md`

**Phase 15C status:** The read-only audit command ran against the intended local database and found no captured/paid payment inconsistencies. Mock tests cover the defined categories. No payment, booking, ticket, or webhook record was modified; no provider was contacted.

**Recommended next step:** Obtain authorized Razorpay Test Mode credentials and webhook setup, then run a controlled sandbox success/failure/replay test before enabling any captured-payment workflow.

## Phase 15D — Razorpay Test Mode end-to-end verification (2026-10-11)

### Safety gate and outcome

The requested real-provider scenarios were **not attempted**. Immediately before testing, the existing backend was already listening on port 5000 (PID 20188, process `node`); it was left running and untouched. `GET http://127.0.0.1:5000/api/v1/health` returned `status: OK`, `databaseMode: LOCAL`, `connected: true`, database `gsrtc_tracker`. `GET http://127.0.0.1:5000/api/v1/payments/config` returned `enabled: false`, provider `RAZORPAY`, mode `disabled`.

A private boolean-only environment check, using the backend's existing dotenv loading and payment configuration validator, found explicit local DB mode but no Razorpay test key ID, key secret, or webhook secret; the configured provider gate returned false. Only presence/format booleans were emitted. The payment API therefore refuses checkout/order creation. The application has the local webhook route `/api/v1/payments/razorpay/webhook`, but no dedicated public webhook URL or tunnel URL is configured and no `ngrok` or `cloudflared` process was found. The local HTTP route is not a reachable HTTPS callback endpoint. These gates were sufficient to stop before any provider request, order, or checkout.

### Scenario results

- Successful Test Mode checkout, server signature/capture verification, booking confirmation, ticket issuance, and seat update: **NOT ATTEMPTED** (provider configuration absent).
- Failed Test Mode checkout and resulting booking/attempt/ticket/seat state: **NOT ATTEMPTED** (provider configuration absent).
- Real webhook delivery and replay/idempotency, invalid signatures, and out-of-order events: **NOT ATTEMPTED** (no public HTTPS endpoint or provider configuration).
- No payment, booking, attempt, ticket, or webhook state transition occurred in this phase; no record IDs apply.
- The mock Phase 9 suite did exercise signed captured webhook handling, invalid signature rejection, duplicate event delivery, and stable ticket issuance, but that was an in-memory/mock-provider test and is not Razorpay sandbox evidence.

### Commands and results

Run from `gsrtc-backend/`:

- `npm.cmd run test:phase8` — **4/4 passed**; synthetic unit/scaffold tests, no API, DB, or provider.
- `npm.cmd run test:phase9` — **17/17 passed**; injected mock provider, in-memory store, and mocked user lookup; no MongoDB or provider.
- `npm.cmd run test:payment-config` — **5/5 passed**; synthetic credentials and mocked fetch; no external request or DB.
- `npm.cmd run test:payment-audit` — **16/16 passed**; synthetic fixtures and mocked connection metadata; no real DB or provider.
- `npm.cmd run audit:payments:dry-run` — completed read-only against actual local host `127.0.0.1`, database `gsrtc_tracker`; scanned 2 bookings, 0 paid payments, 0 captured attempts, 0 tickets, 0 unfinished webhook events; **0 findings**. No writes or provider calls.
- `node --check src/controllers/paymentController.js`, `src/payments/paymentLifecycleService.js`, `src/payments/razorpayScaffold.js`, `src/payments/paymentReconciliationAudit.js`, and `src/scripts/auditPaymentReconciliationDryRun.js` — passed.
- Production builds were not run because no source files changed.

### Required setup and limitations

An authorized owner must privately configure an active Razorpay **Test Mode** API key ID using the documented `rzp_test_` format, its matching key secret, and a webhook secret in the backend's private environment. Configure a temporary public HTTPS tunnel forwarding to the local backend, then register the resulting HTTPS URL plus `/api/v1/payments/razorpay/webhook` in Razorpay Test Mode for the handled `payment.captured` and `payment.failed` events. Keep checkout disabled until the API reports enabled after a safe backend restart. Then use fresh, uniquely identifiable test holds and verify success, failure, and replay through the real UI/provider; do not reuse or mutate existing bookings. No credentials were requested or exposed here.

No browser workflow or Razorpay sandbox interaction was performed. This phase establishes only that local services are healthy, payment remains safely disabled, mock regressions pass, and the real local dry-run audit reports no findings. Sandbox results would not by themselves establish production readiness.

**Phase 15D status:** Real sandbox verification is blocked by missing test credentials and a reachable HTTPS webhook endpoint. No payment or application records were changed.

**Recommended next step:** Have the authorized owner privately configure Razorpay Test Mode credentials and a temporary HTTPS tunnel, then verify `/payments/config` reports enabled before attempting one controlled sandbox checkout.

## Phase 15E — Sandbox setup readiness and safe handoff (2026-10-11)

### Current status

This was a documentation and configuration inspection pass. No server or tunnel was launched or stopped, and there were no provider calls, orders, checkouts, webhook deliveries, database writes, or application-state changes.

Read-only checks during this pass returned:

- `GET http://127.0.0.1:5000/api/v1/health`: `status: OK`, `databaseMode: LOCAL`, `connected: true`, database `gsrtc_tracker`.
- `GET http://127.0.0.1:5000/api/v1/payments/config`: provider `RAZORPAY`, `enabled: false`, mode `disabled`.
- A private, boolean-only check of the backend environment and validator: local mode is explicitly selected; `RAZORPAY_MODE` is not exact `test`; the key ID, key secret, and webhook secret are absent; test configuration is invalid. No environment values were printed.
- The prior Phase 15D read-only reconciliation command verified the actual MongoDB target as loopback `127.0.0.1`, database `gsrtc_tracker`; it reported zero findings. No new database scan was needed for this handoff.

**Sandbox verification remains blocked. No real payment scenario has been attempted.**

### Required backend configuration

The existing implementation reads these exact server-side variables:

- `RAZORPAY_MODE` must equal the literal `test`.
- `RAZORPAY_KEY_ID` must be a clean, nonempty value matching `^rzp_test_[A-Za-z0-9]+$`.
- `RAZORPAY_KEY_SECRET` must be a clean, nonempty string.
- `RAZORPAY_WEBHOOK_SECRET` must be a clean, nonempty string and match the secret configured for the Test Mode webhook in the Razorpay Dashboard.

All four conditions are required by `isRazorpayTestConfigured`; whitespace-padded values, missing values, a live-looking/malformed key ID, or any other mode fail closed. There is no separate payment-enable variable in this gate. The public `/api/v1/payments/config` response should report enabled only when the server-side test configuration passes; do not copy its returned key ID into reports or screenshots.

The backend selects local MongoDB only when `USE_LOCAL_DB=true` or `MONGODB_TARGET=local`. Its explicit local connection uses `LOCAL_MONGODB_URI` or the code's loopback default. Do not change these database settings for payment setup.

### Owner-only credential setup

An authorized merchant/account owner should sign in to the Razorpay Dashboard, explicitly switch to **Test Mode**, and generate Test Mode API keys from the Dashboard's API Keys settings. Razorpay distinguishes Test Mode keys from Live Mode keys and warns against sharing the secret; use only Test Mode keys for this exercise. [Razorpay API key and test integration guidance](https://razorpay.com/docs/server-integration/python/test-app/)

Enter the values only into the backend's private local runtime configuration, never into chat, a Codex prompt, frontend variables, source files, screenshots, logs, or a committed file. The backend `.env` file exists, but this workspace has no root or backend `.gitignore` visible that excludes it; its Git tracking state could not be verified here. **Do not put credentials in that file until the owner verifies it is untracked and ignored.** If that cannot be established, use an owner-approved private local secret/environment mechanism. Do not change any live credentials or use Live Mode.

Configure the API key ID, API key secret, and webhook secret separately; the webhook secret is created/configured for the webhook in the Razorpay Dashboard and must be the same value supplied privately to the backend. Never record those values in the report.

### HTTPS webhook handoff

The actual route is `POST /api/v1/payments/razorpay/webhook`. The backend defaults to port `5000`. Configure an owner-approved temporary HTTPS tunnel to forward to `http://127.0.0.1:5000`; do not expose the backend directly or launch a tunnel as part of this phase. Razorpay requires a public URL for webhook delivery and documents a tunnel as the localhost testing option. [Razorpay Test Webhooks guidance](https://axisbank-docs.razorpay.com/webhooks/test/)

In the Razorpay **Test Mode** Dashboard webhook settings, register `https://<owner-controlled-public-host>/api/v1/payments/razorpay/webhook`, subscribe only to the events this backend handles (`payment.captured` and `payment.failed`), and set the webhook secret. The server captures the exact incoming JSON bytes in Express's JSON parser `verify` hook and verifies the `x-razorpay-signature` HMAC over those raw bytes; it also requires the `x-razorpay-event-id` header. The tunnel/proxy must preserve the request body bytes and headers. Do not parse and reserialize the body in an intermediary.

For a non-mutating reachability check after the owner later starts the tunnel, first inspect its dashboard for an active HTTPS forwarding URL, then make a GET to the forwarded `/api/v1/health` and confirm the expected local health response. An HTTPS `OPTIONS` request to the exact webhook path may be used to check TLS/tunnel reachability without sending a payment payload. Do not send unsigned or fabricated payment events as a connectivity probe. Register the exact HTTPS webhook URL only in Test Mode.

### Owner preflight checklist and stop conditions

Proceed to a sandbox checkout only after every item passes:

1. The active merchant account is authorized, the Dashboard is in Test Mode, and the key ID is visibly the Test Mode key. Never use a Live Mode key.
2. Configure the four backend variables privately, then restart the backend only after checking port `5000` and following the project's normal startup procedure.
3. `GET /api/v1/health` reports `LOCAL`, `connected: true`, and database `gsrtc_tracker`. Run `npm.cmd run audit:payments:dry-run` to independently verify the actual loopback host and database; stop if it refuses, reports a non-loopback target, or reports a different database.
4. `GET /api/v1/payments/config` reports `enabled: true` and mode `test`. Stop if it reports disabled or if any value is ambiguous. Do not attempt an order to diagnose configuration.
5. The owner-controlled HTTPS tunnel is active and forwards to the local backend; HTTPS health and a non-mutating OPTIONS request to the exact webhook URL reach the local service. Stop if TLS, forwarding, route configuration, or dashboard event configuration is uncertain.
6. The dashboard webhook uses the same privately configured webhook secret and only the handled Test Mode events. Keep all credentials out of frontend bundles and reports.
7. Confirm that no Live Mode credentials are loaded into the backend process. If environment provenance is uncertain, stop and resolve it before enabling checkout.

Stop immediately if local DB health/target validation fails, any key is missing/malformed/live-looking, the payment config remains disabled, an HTTPS tunnel cannot be verified, or a secret may be committed or exposed. Do not work around these checks or call the provider to probe credentials.

### Validation performed for this handoff

- `npm.cmd run test:payment-config` — **5/5 passed**. Synthetic credentials and mocked fetch only; no external request, real credentials, or database.
- `npm.cmd run test:payment-audit` — **16/16 passed**. Synthetic fixtures and mocked connection metadata only; no database or provider.
- `node --check src/payments/razorpayScaffold.js`, `src/controllers/paymentController.js`, `src/payments/paymentLifecycleService.js`, `src/server.js`, `src/scripts/testRazorpayTestConfiguration.js`, and `src/scripts/testPaymentReconciliationAudit.js` — passed.
- No real Razorpay credential authentication, provider request, HTTPS tunnel delivery, checkout, webhook replay, or browser payment test was performed.
- No source or configuration code changed; only this readiness report was updated. No production build was needed.

**Phase 15E status:** Handoff is documented; payment remains disabled, and real sandbox verification is blocked until the authorized owner safely configures Test Mode credentials and verifies a public HTTPS webhook tunnel.

**Recommended next step:** The authorized owner should privately complete the preflight checklist through the HTTPS/configuration checks, then report only whether each gate passed—never the credential values.
