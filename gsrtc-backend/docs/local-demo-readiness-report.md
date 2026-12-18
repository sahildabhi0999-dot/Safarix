# GSRTC Tracker — Local Demo Readiness

**Date:** 2026-10-11  
**Workspace:** `C:\alsi project\gsrtc-tracker-ui-polish-3`

## Recommendation

**NOT READY for a complete multi-role local demo.** The backend, local itinerary search, availability endpoint, and both frontend build/HTTP shells are healthy. Admin authenticated screens and current Passenger booking details could not be verified in a browser. No active Conductor account/profile exists. Razorpay remains disabled and real provider payments are not verified.

## Backend and database — PASS

- Listener check found MongoDB on `127.0.0.1:27017` and the existing backend on port `5000`; both were reused. No server was started, stopped, or restarted.
- `GET http://127.0.0.1:5000/api/v1/health` returned `status: OK`, `databaseMode: LOCAL`, `connected: true`, `database: gsrtc_tracker`.
- Local direct read-only inspection verified actual MongoDB host `127.0.0.1` and database `gsrtc_tracker`.
- No `*.log` files were found under `gsrtc-backend/`. Backend process stdout was not inspected. Health, search, and availability requests returned successfully without observed API errors.

## Existing itinerary and booking data — PASS / LIMITED

- Read-only request `GET /api/v1/search/buses?from=Ahmedabad&to=Surat&date=2026-10-12` returned one existing schedule: bus 1001, departure 09:00, fare ₹500, 56/56 seats available; schedule ID `6acb478d21c234ae6a3c94e7`.
- Read-only availability request `GET /api/v1/bookings/schedules/6acb478d21c234ae6a3c94e7/availability` returned 56/56 seats and `L01` available. No seat was reserved.
- A local read-only query scoped to that schedule found two bookings, both `EXPIRED`, no associated payment rows, no seat rows, and no active holds. No booking detail was requested through an authenticated endpoint. The current test bookings therefore do not provide an active pending-booking detail view.
- `npm.cmd run audit:payments:dry-run` used the real local database in read-only mode: 2 bookings scanned; 0 paid payments, captured attempts, tickets, or unfinished webhook events; 0 findings.
- No records were created, seeded, modified, expired manually, deleted, or reset.

## Passenger frontend — BUILD PASS / BROWSER NOT VERIFIED

- `npm.cmd run build` from `gsrtc-tracker/` passed; Vite transformed 132 modules.
- Existing Passenger Vite listener on `127.0.0.1:5174` was reused. `GET http://127.0.0.1:5174/` returned HTTP 200 with the Passenger page title/root markup.
- `src/utils/apiClient.js` defaults to `http://localhost:5000/api/v1` and supports a `VITE_API_BASE_URL` override. Inspection of built assets found the local backend base literal and no nonlocal `/api/v1` base literal. No `.env` file contents were read.
- The real local API search and availability checks passed as above. The Passenger app was not navigated in a browser; registration, authentication, seat-selection UI, booking details, and visible error/loading states were not checked in this phase. The earlier Phase 14H report documents a prior Passenger browser flow ending in a pending unpaid hold, but that hold is now expired.

## Admin frontend — BUILD PASS / AUTHENTICATED UI NOT VERIFIED

- `npm.cmd run build` from `safarix admin site/` passed; Vite transformed 2,897 modules.
- Existing Admin Vite listener on `127.0.0.1:5173` was reused. `GET http://127.0.0.1:5173/` returned HTTP 200 with the Safarix Admin page title/root markup.
- The Admin client defaults to `http://localhost:5000/api/v1`; built assets contained the local backend base literal and no nonlocal `/api/v1` base literal.
- A read-only database count found one active Admin account. No sign-in was attempted and authenticated dashboard/entity screens were not tested because browser tooling was unavailable and no authorized browser session could be used.
- Build warnings (not failures): Vite native config loader warning for `__dirname`; generated chunks larger than 500 kB.

## Conductor flow — NOT VERIFIED

- Read-only local count found zero active `CONDUCTOR` users, zero active Conductor profiles, and zero total Conductor profiles.
- Conductor login/UI code exists, but there is no existing authorized Conductor account/profile to use. No account was provisioned and no assignment or manifest was changed. Login and manifest remain unverified.

## Payment and Git security — BLOCKED / UNVERIFIED

- `GET http://127.0.0.1:5000/api/v1/payments/config` returned provider `RAZORPAY`, `enabled: false`, mode `disabled`. No credentials were configured or inspected in this phase. No provider API, checkout, order, or webhook was called. Real payment and webhook replay are **NOT VERIFIED**.
- The root `.gitignore` has the narrow rule `/gsrtc-backend/.env`. Git executable and repository metadata remain unavailable; `.env` tracked/staged/history status is **UNVERIFIED**. No `.env` contents were manually inspected, displayed, or included. The read-only audit script quietly loaded the backend environment as required to validate its configured local target; it emitted no environment values.

## Automated tests and builds

Commands run:

- `npm.cmd run test:auth` — **14/14 passed**, unit tests with mocked account lookup; no DB/API.
- `npm.cmd run test:phase8` — **4/4 passed**, synthetic unit/scaffold tests; no DB/provider.
- `npm.cmd run test:phase9` — **17/17 passed**, mock provider and in-memory store; no MongoDB or real Razorpay.
- `npm.cmd run test:payment-config` — **5/5 passed**, synthetic credentials/mocked fetch; no external request or DB.
- `npm.cmd run test:payment-audit` — **16/16 passed**, synthetic records/mocked connection metadata; no real DB/provider.
- `npm.cmd run audit:payments:dry-run` — **passed**, read-only against real local MongoDB; 0 findings.
- Backend `src/**/*.js` syntax check — **72 checked, 0 failures**.
- Passenger `npm.cmd run build` — **passed**.
- Admin `npm.cmd run build` — **passed with warnings listed above**.

Package scripts `test:phase36`, `test:phase4`, `test:phase5`, `test:phase6`, `test:phase7`, and `test:concurrency` were inspected but skipped because they create/update test fixtures or change hold state. `test:db` was skipped because it inserts/deletes a probe and drops `_audit_connectivity_tests`. The unsafe Phase 3.5 `test:integration` was not run.

## Browser availability and changes

The computer-use runtime reported no available app/browser surfaces; attempts to open the local URLs in its IAB/Chrome browser returned “Browser is not available.” The local HTTP GET checks above confirm the frontends are served but are not browser E2E tests. No source files or application/database records were changed. Only this report was created; builds generated their usual output directories (`gsrtc-tracker/dist` and `safarix admin site/build`).

**Next step:** Use an existing authorized browser session to verify Admin login and the Passenger UI against the already-running local apps; keep Conductor and Razorpay flows marked unverified until approved access and prerequisites exist.

## Final browser verification attempt — 2026-10-11

### Results

- **Browser automation: BLOCKED.** `cua.getState()` returned no app or browser surfaces. The Passenger and Admin UI could not be interacted with in a real browser.
- **Backend health: PASS, with listener discrepancy.** `GET http://127.0.0.1:5000/api/v1/health` returned `status: OK`, `databaseMode: LOCAL`, `connected: true`, and `database: gsrtc_tracker`. A contemporaneous Windows listener query reported no listener on ports `27017` or `5000`; therefore this pass did not independently confirm the actual MongoDB socket or backend process identity. No service was started or restarted.
- **Frontend instances: NOT AVAILABLE in this pass.** The listener query reported no listeners on `5173` or `5174`. No frontend HTTP shell or UI was verified, and no server was started.
- **Itinerary search and availability: NOT VERIFIED in this pass.** The read-only search request to `/api/v1/search/buses?from=Ahmedabad&to=Surat&date=2026-10-12` failed in the client with a runtime request error. The earlier report's search/availability results are historical evidence and were not re-counted here.
- **Payment configuration: PASS (read-only).** `GET /api/v1/payments/config` reported provider `RAZORPAY`, `enabled: false`, and mode `disabled`. No provider call, order, checkout, or webhook was attempted.
- **Passenger UI:** app loading, authenticated search, displayed fare/seats, and existing booking details are **NOT VERIFIED**. No authorized browser session was available. No Passenger account or booking was created or changed.
- **Admin UI:** login, dashboard, and bus/route/schedule screens are **NOT VERIFIED** in a browser. No authorized browser session was available. No Admin account or entity was created or changed.
- **Conductor:** remains **NOT VERIFIED**, as recorded above; no account was created and no assignment or manifest was changed.
- **Data safety:** no database writes or application record changes were performed during this verification attempt. No credentials, tokens, personal data, or `.env` values were read or reported.

### Exact checks performed

- `cua.getState()` — returned `{ apps: [], browsers: [] }`.
- Read-only `GET http://127.0.0.1:5000/api/v1/health` — local database mode and connected database reported as above.
- Read-only `GET http://127.0.0.1:5000/api/v1/payments/config` — payment disabled.
- Read-only route search request for Ahmedabad–Surat on `2026-10-12` — client runtime request error; no search result claimed.
- Windows `Get-NetTCPConnection -State Listen` checks for ports `27017`, `5000`, `5173`, and `5174` — zero listeners reported at the check time.
- No source code, server process, or application/database record was changed.

### Manual browser checks still required

After the local MongoDB, backend, and frontend listeners are available, open the existing Passenger app at `http://127.0.0.1:5174/` and Admin app at `http://127.0.0.1:5173/` in a browser with already-authorized sessions:

1. Passenger: search Ahmedabad to Surat for `2026-10-12`; verify the existing test schedule, ₹500 fare, and live seat availability. Open My Bookings and inspect details only for bookings owned by the signed-in account. Do not reserve a seat or start checkout.
2. Admin: sign in with the existing authorized account; verify the dashboard and existing bus, route, and schedule lists render. Make no edits.
3. Keep Conductor and real Razorpay payment flows marked **NOT VERIFIED** until an authorized Conductor account and valid test-mode prerequisites are available.

### Revised recommendation

**NOT READY for a verified local multi-role browser demo.** The API health response reports the expected local database, but the listener check, unavailable browser runtime, and failed route-search request prevented current frontend verification. Previous build/API results remain historical and were not repeated here.

**Next step:** Restore or start the required local service listeners after confirming each port is free, then repeat these non-destructive checks in an authorized browser session.

## Final local demo recovery pass — 2026-10-11

### Service diagnosis and reuse

- Read this report before checking services. No `.env` contents were read.
- `Get-Service -Name MongoDB` and `sc.exe query MongoDB` showed the existing `MongoDB` service **Running** with automatic startup. `sc.exe qc MongoDB` identified `mongod.exe` using its installed `mongod.cfg`; the service was not restarted.
- `Test-NetConnection 127.0.0.1 -Port ...` succeeded for ports `27017`, `5000`, `5173`, and `5174`. `netstat -ano -p tcp` confirmed listeners: MongoDB `127.0.0.1:27017` (PID 5300, `mongod`), backend `0.0.0.0:5000` (PID 20188, `node`, bound to all IPv4 interfaces), Admin `127.0.0.1:5173` (PID 22268, `node`), Passenger `127.0.0.1:5174` (PID 23588, `node`). All were reused; no service or process was started, stopped, or restarted.
- An initial `Get-NetTCPConnection` query returned no rows despite successful TCP probes. The subsequent `netstat` listener listing resolved the discrepancy and confirmed all four listeners.
- Package scripts confirm backend startup is `npm.cmd start` (`node src/server.js`), Passenger startup is `npm.cmd run dev`, and Admin startup is `npm.cmd start`. Vite config assigns Passenger port `5173` by default; both already-running frontend listeners and their returned page titles confirm this workspace currently serves Passenger on `5174` and Safarix Admin on `5173`. No startup command was run.

### Read-only backend and app checks

- `GET http://127.0.0.1:5000/api/v1/health` returned HTTP 200 with `status: OK`, `databaseMode: LOCAL`, `connected: true`, and `database: gsrtc_tracker`.
- `GET http://127.0.0.1:5000/api/v1/payments/config` returned HTTP 200 with provider `RAZORPAY`, `enabled: false`, and mode `disabled`. No payment operation was attempted.
- `GET /api/v1/search/buses?from=Ahmedabad&to=Surat&date=2026-10-12` returned HTTP 200 and one schedule: bus `1001`, schedule `6acb478d21c234ae6a3c94e7`, departure `09:00`, fare ₹500, and 56 of 56 seats available.
- `GET /api/v1/bookings/schedules/6acb478d21c234ae6a3c94e7/availability` returned HTTP 200: 56 total and 56 available; seat `L01` was available.
- HTTP GET of `http://127.0.0.1:5174/` returned 200 and Passenger title `GSRTC Live — Real-Time Bus Tracking, Gujarat`. HTTP GET of `http://127.0.0.1:5173/` returned 200 and Admin title `Safarix Admin Portal | Smart Bus Management`. These verify served page shells only, not rendered/authenticated browser flows.

### Browser results and remaining checks

- `cua.getState()` again returned no apps or browsers. No real browser interaction or authenticated session was available.
- **Passenger authenticated UI: NOT VERIFIED.** Backend search and availability passed, but UI search, displayed fare/seats, and account-owned booking details were not checked. The earlier read-only database inspection found only expired bookings for the test schedule; no booking or payment state was changed.
- **Admin authenticated UI: NOT VERIFIED.** The existing Admin account was not used because no authorized browser session was available. Dashboard and bus/route/schedule screens were not opened.
- **Conductor: NOT VERIFIED.** The prior read-only account/profile count found no active Conductor profile.
- No account, bus, route, schedule, booking, ticket, or payment record was created or changed. No Razorpay call, checkout, or webhook was attempted.

Manual checks, using an already authorized browser session:

1. Passenger: open `http://127.0.0.1:5174/`, sign in, search Ahmedabad → Surat for `2026-10-12`, and check bus 1001, ₹500 fare, and current seats. Open My Bookings and inspect details only for the signed-in passenger's own existing bookings. Do not reserve a seat or start checkout.
2. Admin: open `http://127.0.0.1:5173/`, sign in, and verify the dashboard plus existing bus, route, and schedule screens. Make no edits.

### Final recommendation

**BLOCKED.** The local MongoDB service, backend health, itinerary search, seat availability, payment-disabled setting, and both frontend HTTP shells were verified. Passenger and Admin authenticated browser flows remain unverified because this environment has no browser surface or authorized browser session.

**Next step:** Open the two URLs above in an authorized local browser session and complete the listed read-only Passenger and Admin checks.

## Phase 1 local environment readiness check — 2026-10-11

### Current results

- **MongoDB port 27017 — PASS (TCP availability).** A direct TCP connection to `127.0.0.1:27017` succeeded. Windows service `MongoDB` reported `Running` with automatic startup. This check confirms the local port is reachable; it did not query database contents or independently verify the selected database.
- **Backend port 5000 — BLOCKED.** A direct TCP connection was refused. `GET http://127.0.0.1:5000/api/v1/health` could not connect (curl HTTP status `000`), so backend health, `LOCAL` mode, and database name `gsrtc_tracker` are **NOT VERIFIED in this check**. The endpoint had no responding listener; the reason the backend is not listening could not be determined without starting or inspecting an unknown process.
- **Passenger frontend, requested port 5173 — BLOCKED.** TCP connection was refused and `GET http://127.0.0.1:5173/` could not connect (HTTP status `000`). Passenger HTTP availability is **NOT PASSING** at the requested URL. Since no page responded, app identity could not be confirmed from a title.
- **Admin frontend, requested port 5174 — BLOCKED.** TCP connection was refused and `GET http://127.0.0.1:5174/` could not connect (HTTP status `000`). Admin HTTP availability is **NOT PASSING** at the requested URL. Since no page responded, app identity could not be confirmed from a title.
- **Browser login — NOT VERIFIED.** These checks were TCP/HTTP checks only. No browser login or authenticated page was attempted; HTTP availability would not by itself establish successful login.

### Diagnosis and safety

- The MongoDB service is running and its requested local port accepts TCP connections. No database command was run.
- Ports `5000`, `5173`, and `5174` accepted no TCP connection, and the HTTP clients reported connection failures. The available evidence identifies missing listeners at check time but does not explain why those services are unavailable.
- No service or process was started, stopped, or restarted. No database was accessed or changed. No application source was modified. `.env` contents, credentials, tokens, password hashes, Atlas, and Razorpay were not accessed.

### Recommendation

**BLOCKED for local demo readiness.** MongoDB's port is reachable, but the backend and both requested frontend ports are unavailable, preventing backend health and application HTTP checks.

**Next step:** Have the workspace owner verify the local backend and frontend launch setup, then repeat these same port and HTTP checks before attempting browser login.

## Phase 2 diagnose and restore local services — 2026-10-11

### Setup findings

- Inspected the workspace root and the `gsrtc-backend`, `gsrtc-tracker`, and `safarix admin site` project folders, their package scripts, local setup docs, Vite configurations, and backend startup/database code. No seed, bootstrap, test, or build scripts were run.
- Documented backend command: `npm.cmd start` (`node src/server.js`) from `gsrtc-backend`.
- Documented Passenger command: `npm.cmd run dev` (Vite) from `gsrtc-tracker`; its Vite config uses port `5173`.
- Documented Admin command: `npm.cmd start` (Vite) from `safarix admin site`; its development guide/config default to port `3000`, which can be overridden using Vite's `--port` option.
- Before startup, port checks found `27017` reachable and `5000`, `5173`, and `5174` free. The MongoDB service remained running; it was not restarted.

### Backend configuration and safety blocker

- A sanitized runtime configuration check loaded the backend `.env` internally and emitted only safe target fields. It confirmed explicit `LOCAL` selection, a loopback local MongoDB URI, database `gsrtc_tracker`, and `atlasSelected: false`. No environment values were printed.
- Backend startup does not meet the request's no-database-record-modification condition: `connectDB` enables Mongoose `autoIndex`, and `server.js` invokes `expireElapsedPaymentHolds()` immediately after connecting and every 30 seconds thereafter. That operation can update existing `Booking` and `PaymentAttempt` records. Therefore `npm.cmd start` was identified but **not run**. Port 5000 remains unavailable and `/api/v1/health` cannot verify runtime health, LOCAL mode, or the database name. No attempt was made to start against Atlas.
- Razorpay's adapter makes HTTP calls only when payment request methods invoke it; backend startup itself does not call the provider. No Razorpay endpoint or payment flow was called.

### Frontends restored

The following documented Vite scripts were started after confirming their target ports were free. They are bound to loopback and use strict-port behavior:

```powershell
# Passenger, from gsrtc-tracker
$env:BROWSER='none'; npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort

# Admin, from safarix admin site
npm.cmd start -- --host 127.0.0.1 --port 5174 --strictPort
```

- Both commands first failed inside the sandbox when Vite's configuration helper received `spawn EPERM`. They succeeded when rerun with elevated execution. Passenger Vite reported ready at `http://127.0.0.1:5173/`; Admin Vite reported ready at `http://127.0.0.1:5174/`.
- `GET http://127.0.0.1:5173/` returned HTTP 200 with title `GSRTC Live — Real-Time Bus Tracking, Gujarat`.
- `GET http://127.0.0.1:5174/` returned HTTP 200 with title `Safarix Admin Portal | Smart Bus Management`.
- Admin Vite emitted a non-fatal native config loader warning about `__dirname`; the server still started and returned HTTP 200.
- Browser login and authenticated screens are **NOT VERIFIED**. HTTP 200 confirms only that the frontend page shells are served.

### Current status and safety

- MongoDB port `27017`: TCP reachable; the existing MongoDB service was left running.
- Backend port `5000`: unavailable because backend startup was withheld due to its record-mutating expiry job and index creation behavior.
- Passenger `5173` and Admin `5174`: HTTP 200 and serving the expected app shells.
- No services were stopped or restarted. No test/seed/bootstrap command was run. No records were intentionally changed by this phase. No source, payment settings, credentials, or `.env` contents were displayed or edited; no Atlas or Razorpay connection was made.

### Recommendation

**PARTIALLY RESTORED; backend BLOCKED by startup side effects.** Both frontends are available over HTTP. Backend health cannot be verified or restored while requiring proof that startup will not update existing booking/payment records.

**Next step:** Review or authorize the backend's elapsed-hold/index startup behavior, then rerun the documented backend command only after its database side effects are acceptable under the demo's data-safety rules.

## Phase 3 safe backend startup review — 2026-10-11

### Scope and checks

- Read this report and statically traced `src/server.js`, `src/config/db.js`, `src/models/index.js`, all model schemas, and the payment store/provider code. No `.env` contents or live application data were read.
- Ran syntax-only `node --check` over all 72 JavaScript files under `gsrtc-backend/src`: **72 passed, 0 failures**. No test script was run; this was a static startup-effects review and no runtime code was changed.
- Checked local TCP port 5000; it remains unavailable. `npm.cmd start` was not run. No MongoDB, Atlas, or Razorpay connection was made.

### Startup database effects

1. **Connection and automatic indexes.** `connectDB()` passes `autoIndex: true` to Mongoose. The server imports the `models/index.js` barrel through its payment-store dependency; that barrel registers all application models. Mongoose then attempts to create every declared schema index on connection. The installed Mongoose 8.24.5 code documents `autoCreate` as false by default and the app does not set it to true, so there is no explicit per-model `createCollection()` startup loop. `createIndexes` can still create missing indexes and may create an absent collection as part of that operation. No `syncIndexes()` or `dropIndexes()` startup call was found. Existing documents are not rewritten by ordinary index builds, but index catalog/storage changes are possible; unique index builds can fail if existing duplicate values violate a constraint.

   Declared indexes that startup may build, grouped by model collection (single-field schema indexes and unique constraints are included):

   - `users`: unique `email`, unique `mobile`, `role`, `status`.
   - `passenger_profiles`: unique `userId`; `emergency_contacts`: `userId`; `notifications`: `userId` and compound `(userId, createdAt desc)`.
   - `bus_types`: unique `typeName`; `buses`: unique `busNumber`, unique `registrationNumber`, `busCategory`, `status`, and compound `(busCategory, status)`; `seats`: `busTypeId` and unique compound `(busTypeId, seatNumber)`.
   - `drivers`: unique `employeeId`, unique `licenseNumber`; `conductors`: unique `userId`, unique `employeeId`, `conductorType`.
   - `routes`: unique `routeCode`, `source`, `destination`, `routeCategory`, and compound `(source, destination, routeCategory)`; `route_stops`: `routeId` and unique compound `(routeId, stopOrder)`.
   - `schedules`: `busId`, `routeId`, `travelDate`, `status`, compound `(routeId, travelDate, status)`, and compound `(busId, travelDate)`.
   - `bus_locations`: `busId`, `trackingSessionId`, `timestamp`, and compound `(busId, timestamp desc)`; `tracking_sessions`: `busId`, `status`, and compound `(busId, status)`.
   - `maintenance_records`: `busId`, `status`; `crowd_updates`: `busId`, `timestamp`.
   - `bookings`: unique `pnr`, `userId`, `scheduleId`, `status`, and compound `(userId, bookedAt)`; `booking_passengers`: `bookingId`.
   - `booking_seats`: `bookingId`, `scheduleId`, unique compound `(scheduleId, seatNumber)`, and **TTL index on `holdExpiresAt` with `expireAfterSeconds: 0`**.
   - `payments`: `bookingId`, `userId`, unique `transactionId`; `payment_attempts` (explicitly named by the `PaymentAttempt` schema): `status`, unique `bookingId`, unique `idempotencyKey`, and unique partial indexes on string `providerOrderId` and string `providerPaymentId`.
   - `payment_webhook_events`: `state` and unique compound `(provider, eventId)`; `cancellations`: unique `bookingId`; `tickets`: unique `ticketNumber`, `ticketCategory`, `userId`, `issuedAt`.

2. **TTL deletion from `booking_seats`.** If the declared TTL index is missing, auto-indexing can build it. MongoDB then automatically deletes documents whose `holdExpiresAt` date is at least zero seconds old; documents with a missing or null field do not expire. This deletion is performed asynchronously by `mongod` after the TTL index becomes active, and is not limited by the document's `status`. The behavior follows MongoDB's [TTL index documentation](https://www.mongodb.com/docs/manual/core/index-ttl/). MongoDB also creates a collection when `createIndex` targets a collection that does not yet exist ([MongoDB collection docs](https://www.mongodb.com/docs/manual/core/databases-and-collections/)). If the TTL index already exists, its background cleanup may already be active independently of this Node process. The current installed-index state was not inspected.

3. **Booking/payment-attempt expiry job.** Once connected, `server.js` calls `expireElapsedPaymentHolds()` immediately and schedules it every 30 seconds. It reads `_id`s from `bookings` matching either `status: EXPIRED` or `status: PENDING` with `holdExpiresAt <= now`. If the result is empty, the routine makes no updates. Otherwise:
   - It changes matching `PENDING` bookings among those IDs to `EXPIRED`.
   - It changes `PENDING` `PaymentAttempt` documents for those booking IDs to `EXPIRED` and sets `outcome: EXPIRED`.
   - It changes `CREATING` `PaymentAttempt` documents for those booking IDs to `REVIEW` and sets `safeErrorCode: ORDER_RESULT_UNKNOWN`.
   - Payment-attempt changes can therefore apply to an already-`EXPIRED` booking if its attempt is still `PENDING` or `CREATING`. The job does not update `booking_seats`, `payments`, or `tickets`; the separate TTL monitor can delete eligible `booking_seats` as described above.

4. **Other startup code.** Imports register route handlers, model schemas, and a Razorpay adapter object; static inspection found no other import-time database writes, seed, bootstrap, migration, or scheduled database task. The Razorpay adapter's network calls are invoked by payment order/verification request paths, not by constructing the adapter or starting the HTTP listener. No provider request is made during ordinary server startup.

### Safe-start decision

- **No safe start is established for the existing database under the current constraints.** Static inspection proves that startup enables index creation, a TTL policy can delete expired `booking_seats`, and the expiry job can update existing bookings/payment attempts. This phase did not access MongoDB, so the current index catalog and exact candidate records are unknown. The known code paths cannot establish that startup would be a no-op on current data.
- The smallest non-invasive path that preserves application behavior is a separately authorized, read-only local preflight of (a) current indexes versus declared indexes, including the `booking_seats.holdExpiresAt` TTL index and any missing unique indexes, (b) counts of bookings/payment attempts that the expiry job would transition, and (c) `booking_seats` with expired date-valued `holdExpiresAt` fields that MongoDB's TTL monitor may delete. Review and explicitly accept any expected index build, lifecycle transition, or TTL removal before using the unchanged documented command `npm.cmd start` from `gsrtc-backend`. If the requirement is that no existing record may change at all, do not start this backend against the existing database; the normal expiry and TTL behaviors are part of startup/database behavior and must not be disabled for this review.
- The backend remains stopped; no startup setting or safeguard was changed. No records, indexes, or application source were modified.

### Recommendation

**BLOCKED pending a read-only local index/expiry preflight and review.** Static checks passed, but the exact effects on existing MongoDB state cannot be established without the prohibited live-database inspection.

**Next step:** Obtain authorization for the read-only local preflight described above, then decide whether its index and expiry effects are acceptable before starting the unchanged backend.

## Phase 4 read-only database startup preflight — 2026-10-11

### Read-only method and target confirmation

- Read this report and rechecked the current Mongoose schemas for `BookingSeat`, `Booking`, and `PaymentAttempt`, the `connectDB()` options, and `expireElapsedPaymentHolds()` filters.
- Loaded backend environment configuration internally without displaying values. Before connecting, the read-only driver check required explicit LOCAL mode, `mongodb://` (not SRV), exactly one loopback host, successful loopback DNS resolution, no proxy, no replica-set discovery, and `directConnection: true`. It then confirmed effective database name `gsrtc_tracker` after connection. No URI, hostname, username, password, token, or other secret was emitted.
- Used the MongoDB Node driver directly; did not import or start the backend or Mongoose model initialization. Commands were limited to `listCollections`, `listIndexes`, `countDocuments`, `find` with `_id`/`status` projection, read-only `$match`/`$group` aggregation, and `getParameter` for `ttlMonitorEnabled`. No write, index build, sync, or repair operation was issued.
- Backend port `5000` remained unreachable at the end of the check. No service was started. No Atlas or Razorpay connection was made.

### Live index catalog

All 25 collections represented by the backend model barrel were checked. Every currently declared schema index was present with matching key, uniqueness, partial-filter, and TTL settings; no missing declared indexes or extra non-`_id` indexes were found in those model collections. The full catalog was read-only.

Relevant exact catalogs:

- `booking_seats`: `_id_`; `bookingId_1`; `scheduleId_1`; `holdExpiresAt_1` (`key: { holdExpiresAt: 1 }`, `expireAfterSeconds: 0`); and unique `scheduleId_1_seatNumber_1`.
- `bookings`: `_id_`; unique `pnr_1`; `userId_1`; `scheduleId_1`; `status_1`; and `userId_1_bookedAt_-1`.
- `payment_attempts`: `_id_`; `status_1`; unique `bookingId_1`; unique `idempotencyKey_1`; and unique partial `providerOrderId_1` / `providerPaymentId_1`, each with the schema filter `{ field: { $type: 'string' } }`.
- `payments`: `_id_`; `bookingId_1`; `userId_1`; unique `transactionId_1`.
- The other model collections' catalog entries also matched the schema-declared indexes listed in Phase 3. Since all declared indexes already exist with matching options, startup auto-indexing is not expected to add or alter indexes on this snapshot. MongoDB documents that `createIndex` does not recreate an index with the same specification ([index creation behavior](https://www.mongodb.com/docs/manual/core/indexes/create-index/)).

### TTL and expiry impact at snapshot time

Snapshot time: **2026-10-11 10:44:38 UTC (16:14:38 IST)**.

- The live `booking_seats` catalog contains the schema's single-field `holdExpiresAt_1` TTL index. `expireAfterSeconds` is numeric `0`, so the index is enabled. It has no `partialFilterExpression`. The read-only `getParameter` result confirmed `ttlMonitorEnabled: true`.
- Using the actual index filter (date-valued `holdExpiresAt <= snapshot time`, no partial predicate) and the schema's `Date` field, **0** current `booking_seats` documents are TTL-eligible. Counts by seat status were empty. The schema's zero-second filter also matched **0** documents. The TTL monitor is active, but no current document was eligible for its deletion at the snapshot. Future-dated holds can become eligible later; MongoDB's TTL deletion remains asynchronous and may occur independently of this Node backend.
- The expiry job's exact booking selector is `{ $or: [ { status: 'EXPIRED' }, { status: 'PENDING', holdExpiresAt: { $lte: now } } ] }`. It selected **2** bookings, both already `EXPIRED`; there were **0** overdue `PENDING` bookings. Its booking update filter is limited to those selected IDs with `status: 'PENDING'`, so it would change **0** booking documents at the snapshot.
- Among payment attempts whose `bookingId` belongs to those two selected bookings, **0** had status `PENDING` and **0** had status `CREATING`. The startup job would therefore change **0** payment attempts at the snapshot. It does not write to `booking_seats`, `payments`, or `tickets`.
- No record IDs were needed for review; no passenger or payment personal data was projected or displayed.

### Assessment and remaining uncertainty

- **Likely immediate impact:** no new index builds are expected, no booking/payment-attempt transitions matched, and no current seat-hold document matched the active TTL index at the snapshot.
- **Ongoing intended behavior:** the active MongoDB TTL monitor can delete seat-hold documents when their `holdExpiresAt` dates pass; the backend expiry job can transition newly eligible pending bookings and related payment attempts while the server runs. The preflight is a point-in-time read and cannot guarantee future counts remain zero.
- The server remains stopped. No database records, indexes, application code, settings, or expiry safeguards were changed.

### Recommendation

**REQUIRES EXPLICIT ACCEPTANCE OF LISTED SIDE EFFECTS.** The live preflight found no immediate record changes expected at the snapshot and no pending schema indexes to build. Starting unchanged will nevertheless retain automatic TTL deletion and scheduled booking/payment-attempt transitions as holds expire. No startup was performed, as required.

**Next step:** Explicitly accept the ongoing TTL and expiry-job behavior before authorizing the unchanged backend startup.

## Phase 5 authorized local backend startup — 2026-10-11

### Authorization and pre-start checks

- The user explicitly accepted the existing MongoDB TTL deletion behavior and scheduled booking/payment-attempt expiry transitions for local demo testing.
- Read this report before startup. No source, configuration, database records, indexes, or expiry behavior were changed.
- Read the backend's `src/config/db.js` and `package.json`; the documented `start` command is `npm.cmd start` (`node src/server.js`).
- Port `5000` was free immediately before startup. The configured target was validated internally without displaying `.env` values: explicit LOCAL mode, `mongodb://` URI with a loopback host, and expected `gsrtc_tracker` database. Local MongoDB port `27017` accepted a TCP connection.
- No Atlas or Razorpay connection was made. No seed, reset, migration, payment, or manual database operation was run.

### Startup and HTTP verification

- Started only the backend with `npm.cmd start` from `gsrtc-backend`. Sanitized startup logs reported `Mode: LOCAL`, `Database: gsrtc_tracker`, successful database connection, and backend running on port `5000`. The process remained active during verification; a TCP check to `127.0.0.1:5000` succeeded.
- Requested the user-specified `http://127.0.0.1:5000/health`: **HTTP 404**. Source inspection confirms the implemented health route is `/api/v1/health`.
- Requested `http://127.0.0.1:5000/api/v1/health`: **HTTP 200**, sanitized response: `{ "status": "OK", "databaseMode": "LOCAL", "database": "gsrtc_tracker", "connected": true }`.
- Passenger frontend `http://127.0.0.1:5173`: **HTTP 200**. Admin frontend `http://127.0.0.1:5174`: **HTTP 200**. They were only probed and were not restarted or modified.
- HTTP availability and API/database health were verified. Browser login was not attempted and is **NOT VERIFIED**.

### Result

**PASS for authorized local backend startup and health verification.** The backend is running against the confirmed local `gsrtc_tracker` database. The documented side effects accepted by the user remain enabled. The `/health` 404 is a path mismatch; the implemented `/api/v1/health` route returned HTTP 200 with the expected local database fields. Both frontend URLs respond over HTTP. No login claim is made.

**Next step:** Open the Passenger and Admin frontends in a browser and verify their intended login flows manually.
