# Phase 14 local end-to-end verification report

Date: 2026-10-11

## Result

Phase 14 could not proceed to account provisioning or Passenger/Admin/Conductor UI workflows. The MongoDB Windows service reports `Running`, but no process was verified listening on local port `27017`; a TCP listener check for that port returned none. The backend port `5000` also had no listener. No service was started and no attempt was made to connect to a remote database.

The current backend environment passed non-secret configuration checks: local mode is explicitly enabled, the configured local MongoDB URI passes the bootstrap's loopback and exact `gsrtc_tracker` database-path validation, and the JWT secret passes the configured strength check. These checks do not establish that the database is reachable or that its actual database name, collections, indexes, Admin count, or identity records are correct.

The bootstrap command was **not run**. Since MongoDB did not accept a local connection, the actual host/database, `users` unique indexes, existing Admin count, and any proposed identity conflict could not be verified. No identity was supplied through the interactive prompt. No account was created. No database reads or writes were performed by this verification pass.

## Reviewed setup and bootstrap

- Reviewed `docs/admin-first-account-bootstrap.md` and `docs/phase12-local-e2e-setup.md`.
- The package script is `admin:bootstrap:local` and invokes `src/scripts/bootstrapFirstAdmin.js`; there is no `scripts/bootstrapFirstAdmin.js` at the backend root.
- The CLI is manually invoked and is not called by backend startup. It checks explicit local mode and validates a single literal loopback MongoDB target and the `gsrtc_tracker` URI path before connecting. It rechecks the connected host/database, requires unique email and mobile indexes, rejects any existing Admin and identity collision, uses hidden interactive password input and typed confirmation, and creates one active Admin only after those checks.
- The `User` schema declares unique email and mobile fields. This schema declaration is not proof the indexes exist in the live database; the CLI checks the live indexes before account creation.
- The bootstrap's documented confirmation phrase is `CREATE FIRST LOCAL ADMIN`. It was not entered.

## Preflight commands and observations

- PowerShell `Get-NetTCPConnection -State Listen -LocalPort 27017`: no listener.
- PowerShell `Get-NetTCPConnection -State Listen -LocalPort 5000`: no listener.
- PowerShell `Get-Service -DisplayName '*Mongo*'`: MongoDB Server service reported `Running`; service status and TCP availability disagreed. Do not infer database readiness from service status alone.
- A configuration-only Node check loaded `.env` quietly and printed only booleans. Explicit local mode, local URI loopback/database-path validation, and JWT strength checks passed. No secret or connection string was printed.
- `src/config/db.js` confirms application DB selection uses explicit local mode and names `gsrtc_tracker`; the bootstrap separately forces a direct connection and validates the actual connection before creating a user.

## Automated validation

All commands ran from `gsrtc-backend/` unless otherwise noted:

| Command | Result | Scope |
| --- | --- | --- |
| `npm.cmd run test:auth` | Passed 14/14 | Mocked user lookups and local utility checks; no database/API. Covers missing/weak JWT configuration, deleted/inactive/role-changed users, Conductor role guard, bootstrap URI/database/duplicate checks, validation, and hidden input. |
| `npm.cmd run test:phase8` | Passed 4/4 | Unit-only payment scaffold checks; no database/API/provider. |
| `npm.cmd run test:phase9` | Passed 17/17 | Mock provider and in-memory lifecycle store; mounted authorization uses mocked user lookup. The test harness opened a temporary in-process loopback listener on an ephemeral port. No MongoDB, persistent backend on port 5000, Razorpay sandbox, or real charge. |
| `npm.cmd run build` from `gsrtc-tracker/` | Passed | Passenger production build. |
| `npm.cmd run build` from `safarix admin site/` | Passed with warnings | Admin production build. Vite reported the existing native config loader `__dirname` warning and large-chunk warnings; build completed. |

Phase 3.6â€“7 and Phase 4â€“6 database-backed validation scripts were not run: they require a reachable local database and may create test fixtures. The unsafe Phase 3.5 script was not run. No browser workflow was performed.

## Phase 14 workflow status

- Admin bootstrap and Admin login: blocked; no reachable local MongoDB and no Admin credentials were entered or created.
- Live database name, connection host, indexes, Admin count, and identity collision: not verified.
- Bus, route, seat-layout, schedule setup: not attempted; requires authorized Admin login.
- Passenger registration/login, schedule search, seat availability, hold creation/expiry, booking status, and concurrent holds: not attempted; services and itinerary are unavailable.
- Conductor account/assignment and manifest: not attempted; no authorized Conductor provisioning workflow is documented.
- Payment: not attempted. Any future booking remains pending/unpaid unless a supported payment provider verifies payment.
- Database changes: none by this pass.

## Remaining manual checks

After local MongoDB is accepting connections on the approved loopback address and port, repeat the preflight. Confirm the live database and required unique indexes, then run the documented CLI in an interactive terminal. Enter the authorized owner's chosen email/mobile and password directly into its prompts; do not put the password in command arguments, notes, or logs. Review and type the CLI's confirmation phrase only if the displayed local target and identity are correct.

After the CLI confirms creation, check port `5000` before starting the backend. Verify `/api/v1/health` reports `LOCAL`, connected, and `gsrtc_tracker`; sign in via the Admin UI; create a uniquely labelled bus, seat layout, route, and future schedule through the supported Admin UI; then register/login a Passenger and verify a pending unpaid hold, availability, duplicate-seat rejection, and expiry through the Passenger UI and backend. Leave the hold/history intact unless the documented dependency-safe cleanup procedure applies. Conductor manifest verification still requires a Conductor account created through an approved owner process and assigned through supported Admin workflow.

## Recommended next step

At the time of the initial Phase 14 pass, local MongoDB readiness was unverified. This recommendation is superseded by the Phase 14A diagnosis below, which verified the current listener and read-only database connection.

## Phase 14A update (2026-10-11)

This section supersedes the earlier port observation above for the current check. No MongoDB service settings were changed, no service was restarted, and the backend was not started.

### Diagnosis and service configuration

- Reviewed this report, `docs/admin-first-account-bootstrap.md`, `docs/phase12-local-e2e-setup.md`, `src/config/db.js`, and `src/utils/adminBootstrap.js`.
- `Get-Service -DisplayName '*Mongo*'` and `Get-Service -Name MongoDB` report the `MongoDB` service as `Running` with automatic startup.
- Read `HKLM:\SYSTEM\CurrentControlSet\Services\MongoDB` `ImagePath` without displaying its raw value. The configured executable is `C:\Program Files\MongoDB\Server\8.3\bin\mongod.exe`, with `--config C:\Program Files\MongoDB\Server\8.3\bin\mongod.cfg` and `--service`.
- `mongod.cfg` specifies `net.bindIp: 127.0.0.1`, `net.port: 27017`, `storage.dbPath: C:\Program Files\MongoDB\Server\8.3\data`, and `systemLog.path: C:\Program Files\MongoDB\Server\8.3\log\mongod.log`. The data directory and configured log file exist. No credentials or `.env` values were printed.
- `sc.exe queryex MongoDB` reported service PID `5300`, `RUNNING`, and zero service exit code. `Get-Process -Name mongod` showed PID `5300`. The service command line could not be queried through `Get-WmiObject Win32_Process` in this session (`ManagementException`); the registered service image path and config were readable.
- MongoDB log inspection found a successful restart at `2026-10-11T12:24:46+05:30`, followed by `Listening on 127.0.0.1:27017`, `Waiting for connections`, and `mongod startup complete`. The log contained later accepted local connections. No fatal/error severity entries appeared in the inspected tail of 5,000 log records. Warnings included a socket-connectivity warning, connection-limit adjustment, and MongoDB's warning that access control is disabled. The configured bind is loopback-only; local machine processes still have unrestricted DB access while authorization is disabled.
- `Get-WinEvent` found no matching MongoDB/Service Control Manager application events in the previous 14 days.

### Listener discrepancy and direct read-only verification

- `Get-NetTCPConnection -State Listen -LocalPort 27017` returned zero rows in this environment even while the service was listening.
- `netstat -ano -p tcp | Select-String ':27017'` showed `127.0.0.1:27017` in `LISTENING` state under PID `5300`, plus established loopback client connections. PID `23948` was identified by process metadata as MongoDB Compass; no command line was requested or exposed, and no process was stopped.
- `Test-NetConnection -ComputerName 127.0.0.1 -Port 27017 -InformationLevel Quiet` returned `True`.
- A Node/Mongoose read-only connection used the explicitly configured local URI after `validateLocalMongoUri`, with `directConnection: true`, `autoIndex: false`, and `dbName: 'gsrtc_tracker'`. It confirmed actual database `gsrtc_tracker`, actual host `127.0.0.1`, and server address `127.0.0.1:27017`.
- A direct read-only `users` collection inspection confirmed both `email` and `mobile` indexes exist with `unique: true`; Admin count is `0`. No proposed email/mobile was supplied, so an identity collision query was not performed. The bootstrap checks the entered email/mobile before its insert.
- After the read-only probe, `netstat` and a TCP probe still confirmed the MongoDB listener. Port `5000` remained free.

The earlier â€œno listenerâ€ result was a false negative from `Get-NetTCPConnection` in this environment, not an observed MongoDB startup failure. This is supported by reproducing the same discrepancy while `netstat`, a TCP probe, MongoDB startup logs, and the direct database connection all confirmed availability. No service action was necessary. No evidence of data corruption or an unsafe data path was found in the inspected configuration/log tail.

### Phase 14A outcome and data safety

- Local MongoDB recovery/readiness is verified for the current check: loopback listener, actual `gsrtc_tracker` database, and required unique indexes confirmed.
- No backend was started, no bootstrap was run, no Admin was created, and no other application records were inserted, updated, or deleted. The only database operations were reads for connection metadata, indexes, and Admin count.
- Admin identity conflict remains unverified until an authorized owner chooses an email/mobile and enters it through the interactive bootstrap prompt. The existing Admin count is zero.
- Passenger/Admin browser workflows, itinerary setup, seat holds/expiry/concurrency, and Conductor manifest checks remain unperformed. They require the next phase's authorized Admin workflow and, for the manifest, an approved Conductor account/assignment.

### Phase 14A commands executed

- `Get-Service -DisplayName '*Mongo*'`; `Get-Service -Name MongoDB`
- Read `HKLM:\SYSTEM\CurrentControlSet\Services\MongoDB` `ImagePath` and `mongod.cfg` settings through a PowerShell parser that emitted only executable/config/database/log paths and selected network settings.
- `sc.exe queryex MongoDB`; `Get-Process -Name mongod`
- `Get-NetTCPConnection -State Listen -LocalPort 27017` (false negative here); `netstat -ano -p tcp | Select-String ':27017'`; `Test-NetConnection -ComputerName 127.0.0.1 -Port 27017 -InformationLevel Quiet`
- Read-only Node/Mongoose local connection: validated the URI, opened the exact local database with automatic indexes disabled, read database/host metadata, `users` indexes and Admin count, then closed the connection.
- Parsed the configured MongoDB log tail for lifecycle and severity; queried matching Windows application events for the prior 14 days. No repair, reset, cleanup, configuration change, or service restart command was run.

### Recommended next step

Have the authorized owner run the documented `admin:bootstrap:local` command interactively with their chosen identity and password, after reviewing the displayed local target and typing the required confirmation phrase; this phase did not create that account.

## Phase 14B update (2026-10-11)

### Immediate bootstrap preflight

Immediately before attempting the bootstrap, a non-secret environment check and read-only local database probe confirmed explicit local mode, configured and actual host `127.0.0.1`, port `27017`, database `gsrtc_tracker`, unique `email` and `mobile` indexes, and Admin count `0`. The bootstrap lock did not exist. A `netstat` check found port `5000` free. The proposed identity was not known before the CLI prompt; the CLI's own duplicate email/mobile check was reviewed and would have run before any insert if interactive input had been available.

Reviewed `src/scripts/bootstrapFirstAdmin.js`, `admin:bootstrap:local` in `package.json`, and the URI/environment guards. The CLI checks local mode/URI, connected host/database, indexes, existing Admins, and identity uniqueness; it requires hidden password entry twice and exact typed confirmation `CREATE FIRST LOCAL ADMIN`. The only success output is explicit, and the code does not log the entered password or token.

### Interactive attempt and result

- Attempted to open the existing command in a separate PowerShell window using `Start-Process -FilePath powershell.exe ... -WindowStyle Normal`. The child Node process and bootstrap lock appeared, but the PowerShell process exposed no main-window handle (`MainWindowHandle=0`), so this environment did not provide a verifiable interactive terminal for the authorized operator to enter identity/password/confirmation.
- No password was supplied to or captured by the agent. The operator later reported entering email/mobile in the window, but that the password prompt did not accept the password. No successful CLI confirmation was observed, and the exact CLI error could not be read from this detached process. The CLI child exited and removed its lock. A fresh direct read-only check still found Admin count `0`.
- Closed only the exact PowerShell process launched for this attempt after its CLI child had exited. Port `5000` remained free. No backend was started.
- The CLI was not rerun, no Admin was created, and no application records were inserted, updated, or deleted.

### Tests and builds run in Phase 14B

| Command | Result | Scope |
| --- | --- | --- |
| `npm.cmd run test:auth` from `gsrtc-backend/` | Passed 14/14 | Mocked user lookup and utility tests; no API or database writes. |
| `npm.cmd run build` from `gsrtc-tracker/` | Passed | Passenger production build. |
| `npm.cmd run build` from `safarix admin site/` | Passed with warnings | Admin production build. Existing Vite native config-loader `__dirname` and large-chunk warnings; no build failure. |

No backend health/API, Admin login, Passenger flow, browser workflow, payment, or Conductor workflow was run in Phase 14B. Phase 8/9 mock tests were not rerun in this update.

### Remaining checks and next step

MongoDB remains verified as local and reachable. The sole bootstrap blocker is secure operator input: this tool-launched PowerShell process did not expose a genuine interactive window/input channel. The authorized owner must run the documented command from a real interactive PowerShell terminal where Node reports TTY input. Password characters are intentionally not echoed; type a password meeting the documented 14-72 printable ASCII policy, press Enter, repeat it at the confirmation prompt, then type the exact phrase only if the target and identity are correct. Then report the CLI's explicit outcome. Only after it confirms account creation should the backend be considered for startup; recheck port `5000` first, verify `/api/v1/health`, and perform Admin login through the supported UI. Browser workflows and subsequent Phase 14 itinerary/Passenger checks remain unverified. Conductor setup still requires an approved provisioning and assignment workflow.

**Recommended next step:** The authorized owner should execute `npm.cmd run admin:bootstrap:local` in a real interactive PowerShell terminal and enter all prompts privately; do not retry from this non-interactive tool process.

## Phase 14C update (2026-10-11)

This update follows the operator's report that the documented CLI displayed â€œFirst local Admin account created.â€ Checks below independently verify the current account and local service state. No credentials, hashes, JWTs, or `.env` values were displayed.

### Admin and local service verification

- A read-only Mongoose inspection, after validating the configured URI as explicit local mode and literal loopback, confirmed the actual server is `127.0.0.1:27017` and the actual database is `gsrtc_tracker`.
- The `users` collection has unique `email` and `mobile` indexes. Exactly one Admin exists and exactly one is active. The active Admin identity was checked without printing its email or mobile. No user record was modified in this pass.
- Port `5000` was free before startup. Started the backend once with `npm.cmd start` from `gsrtc-backend/`; its startup output reported LOCAL mode, connected to `gsrtc_tracker`, and listening on port `5000`. No existing process was stopped.
- `GET http://127.0.0.1:5000/api/v1/health` returned HTTP 200 with `databaseMode: LOCAL`, `connected: true`, and database `gsrtc_tracker`.
- Anonymous `GET /api/v1/admin/dashboard` returned HTTP 401. An authenticated non-admin role was rejected with HTTP 403; a token whose role claim disagreed with the current database role was rejected with HTTP 401. These role checks used ephemeral in-memory test JWTs and were API checks, not a browser login. No token values were logged.
- The Admin frontend dev server was started on `127.0.0.1:5173` after confirming the port was free. Its root page returned HTTP 200. No Admin UI login was completed: browser automation surfaces were unavailable in this environment, and operator credentials must be entered privately by the owner.

### Itinerary and passenger checks

- Read-only collection counts were: users `2`, buses `0`, routes `0`, bus types `0`, seats `0`, schedules `0`, bookings `0`, booking seats `0`, payment attempts `0`, payments `0`, and tickets `0`.
- A real API search, `GET /api/v1/search/buses?from=Ahmedabad&to=Surat&date=2026-10-20`, returned HTTP 200 with zero results. Razorpay configuration reports disabled. No itinerary, booking, payment, ticket, or other application record was created in this pass.
- Admin UI bus/layout/route/schedule creation, Passenger registration/login and booking, hold expiry and concurrency, and Conductor manifest eligibility were not tested. They require an authenticated UI workflow and a configured itinerary; there are currently no schedules or seats.
- Conductor provisioning remains blocked by the absence of an approved account creation workflow. No Conductor or role was created or altered.

### Tests and builds executed

| Command/check | Result | Verification type |
| --- | --- | --- |
| Read-only Mongoose connection and collection/index inspection | Passed; local DB and one active Admin verified | Real local MongoDB, read-only |
| `GET /api/v1/health` | HTTP 200; LOCAL, connected, `gsrtc_tracker` | Real local API/database |
| Admin dashboard without credentials | HTTP 401 | Real local API |
| Admin route with non-admin role / mismatched DB role | HTTP 403 / HTTP 401 | Real local API; ephemeral signed test tokens |
| Passenger search for Ahmedabadâ€“Surat on 2026-10-20 | HTTP 200, zero results | Real local API/database |
| `npm.cmd run test:auth` from `gsrtc-backend/` | Passed 14/14 | Mock/unit tests; no database writes |
| `npm.cmd run build` from `gsrtc-tracker/` | Passed | Passenger production build |
| `npm.cmd run build` from `safarix admin site/` | Passed with existing Vite `__dirname` and large-chunk warnings | Admin production build |

No Phase 8/9 lifecycle tests were rerun in this pass. No browser workflow or payment-provider test was performed. The backend and Admin dev server remain running at the end of this update.

### Data safety and remaining manual checks

- No application records were created, updated, or deleted in this pass. No collections were reset/dropped, no cleanup was run, and no remote database was used.
- Open `http://127.0.0.1:5173/` in a browser and sign in through the Admin UI using the owner's private credentials. Then create a clearly labelled local test bus and seat layout, route, and future schedule through the authorized UI. Register/login a Passenger through the app and verify search, seat availability, pending/unpaid hold, My Bookings/details, duplicate-seat rejection, and expiry. Keep the booking pending/unpaid while payment is disabled.
- Conductor manifest testing requires an operator-approved Conductor provisioning process and a supported schedule-assignment workflow. Payment, confirmed ticket issuance, and GPS remain unverified.

**Recommended next step:** The authorized owner should sign in at `http://127.0.0.1:5173/` and create the labelled test itinerary through the Admin UI; the Passenger hold workflow depends on that schedule and configured seat layout.

## Phase 14E update (2026-10-11) â€” local route readiness

### Route implementation reviewed

- Reviewed `src/models/Route.js`, `src/models/RouteStop.js`, `src/controllers/routeController.js`, `src/routes/routeRoutes.js`, the Admin route schema in `safarix admin site/src/data/safarixConfig.js`, `EntityForm.jsx`, and `src/utils/adminApi.js`.
- The supported create endpoint is `POST /api/v1/admin/routes`, mounted behind `verifyToken` and `requireRole('ADMIN')`. The Admin Routes form sends through `saveAdminRecord` and the existing API client; no direct database insert was used.
- Route model requires `routeCode`, `routeName`, `source`, `destination`, `distanceKm`, and `durationMinutes`. The only explicit controller checks on create are non-empty source and destination; `routeCode` is unique, trimmed, and stored uppercase. Route category supports `INTERCITY` or `LOCAL` (default `INTERCITY`); status supports `ACTIVE` or `INACTIVE` (default `ACTIVE`). The Admin form maps `code`/`name` to `routeCode`/`routeName`, `distance` to `distanceKm`, and `duration` to `durationMinutes`; its first two fields (code and name) are required in the UI, while source and destination are required by the backend. Stops are optional and can be passed as comma-separated names; no stops are needed for this test route.
- Proposed test values, compatible with those mappings: code `PH14E-1001`; name `Phase 14E Test Route - Ahmedabad to Surat`; source `Ahmedabad`; destination `Surat`; distance `265` km; duration `300` minutes (Admin form duration text `5h`); category `INTERCITY`; status `ACTIVE`; no stops. This is only a proposed test payload and was not submitted.

### Read-only conflict and authorization checks

- A read-only Mongoose inspection validated explicit local mode and the literal loopback URI before connecting. The actual connection was `127.0.0.1`, database `gsrtc_tracker`.
- `routes` collection count was `0`; proposed code `PH14E-1001` count was `0`; there were no existing Ahmedabad-to-Surat route matches. The unique `routeCode` index exists. No route or route-stop record was inserted or changed.
- An unauthenticated `POST /api/v1/admin/routes` with the proposed test payload returned HTTP `401`. This confirms the protected endpoint rejects unauthenticated requests; the POST did not create a route.
- Browser tooling returned no available apps or browsers, and opening the local Admin UI in the automation surface was unavailable. No authenticated Admin browser session/token was available to this task. No credentials were requested, read, or printed, and no authentication bypass or direct MongoDB insert was attempted.

### Phase 14E outcome

- **Route created:** no. **Route ID:** none. **Route verified as persisted:** no, because no authenticated create request was made. The current database still has zero routes.
- **Schedule:** not created, as requested.
- The next safe operation is for the authorized owner to sign in at `http://127.0.0.1:5173/admin/routes` and submit the proposed values through the Admin form. After the UI reports success, verify the route via the Admin Routes list or read-only database query before creating any schedule.
- No automated tests or frontend builds were run in this route-only audit. Existing backend and Admin dev servers were already running; they were not restarted or stopped. No collections or records were reset, deleted, or otherwise modified; no remote database was used.

**Recommended next step:** The authorized owner should create the proposed route in the Admin Routes UI while signed in, then verify the returned route record before proceeding to schedule setup.

## Phase 14F update (2026-10-11) â€” local schedule preflight

### Schedule rules reviewed

- Reviewed `src/models/Schedule.js`, `src/controllers/scheduleController.js`, `src/routes/scheduleRoutes.js`, the Admin schedule form schema in `safarix admin site/src/data/safarixConfig.js`, `EntityForm.jsx`, and the `schedules` mapping in `src/utils/adminApi.js`.
- The supported write is `POST /api/v1/admin/schedules`; the router requires `verifyToken` and `requireRole('ADMIN')`. Admin form values map to bus/route names, `date`, `departure`, `arrival`, numeric `baseFare`, and uppercase status. Driver/conductor are optional; the controller resolves them only when a nonempty assignment is supplied.
- Creation requires existing bus and route references (the controller accepts IDs or resolves bus number and route name/code), a valid `YYYY-MM-DD` date, valid distinct `HH:mm` departure/arrival times, departure strictly in the future using `+05:30` India time, and a positive fare. Bus and route must both be `ACTIVE`; the BusType must have exactly its configured number of seats. The server sets `totalSeats` and initial `availableSeats` from the layout count and defaults status to `SCHEDULED`.
- The model has non-unique indexes on bus/date and route/date/status; there is no unique duplicate-schedule constraint or explicit create-time bus-overlap check in the controller. This pass checked for conflicts before any write.

### Local read-only preflight

- Explicit local mode and the URI were validated before a read-only Mongoose connection. Actual host/database were `127.0.0.1` / `gsrtc_tracker`.
- Bus `1001` exists as `Phase 14 Test Bus`, type `AC Sleeper`, status `ACTIVE`; configured capacity is 56 and the seat collection count for that BusType is 56.
- Route `PH14E-1001` exists as `Phase 14E Test Route - Ahmedabad to Surat`, status `ACTIVE`, category `INTERCITY`, distance 265 km, duration 300 minutes.
- The route is present now even though the Phase 14E point-in-time check recorded zero routes; its intervening creation was not performed or independently observed in this Phase 14F pass.
- Total schedule count was 0, with no schedules for this bus or route. Thus there is no current duplicate or bus/route assignment conflict. No application records were written.
- The environment clock read `2026-10-11 13:48:57 +05:30` and Windows timezone was India Standard Time. A valid proposed future test departure is `2026-10-12` at `09:00`, arrival `14:00`, base fare `500`, status `Scheduled`; expected initial capacity and availability are both 56. This payload was not submitted.

### Creation blocker and result

- The browser automation surface currently reports no available apps or browsers. The manually completed Admin login is not accessible to this session, so I cannot submit the schedule through the supported Admin UI or use an authenticated Admin API request. No credentials or token were requested, read, or printed; no direct MongoDB write was attempted.
- **Schedule created:** no. **Schedule ID:** none. **Persisted schedule verified:** no. The database remains at zero schedules. No payment, booking, GPS, or conductor data was created.
- **Manual Admin fields:** Bus `1001` / `Phase 14 Test Bus`; Route `PH14E-1001` / `Phase 14E Test Route - Ahmedabad to Surat`; date `2026-10-12`; departure `09:00`; arrival `14:00`; fare `500`; status `Scheduled`; leave Driver and Conductor unassigned. The controller will derive 56 total/available seats from the saved layout. After saving, verify the returned schedule in the Admin Schedules list/API and confirm availability 56 before any Passenger test.
- No automated tests or builds were run in this preflight. Existing backend/Admin services were already running and were not restarted or stopped. No collection reset, delete, or remote DB use occurred.

**Recommended next step:** Sign in to Admin â†’ Schedules and submit the listed values through the UI, then verify the saved record and 56-seat availability before testing Passenger search.

## Phase 14G update (2026-10-11) - real local Passenger API flow

### Preflight and itinerary

- Checked listeners before testing. MongoDB was already listening locally on port `27017`, the backend was already running on port `5000`, and Admin Vite was running on `5173`. Passenger Vite was not running on `5174`; no server was started and no existing process was stopped.
- A guarded, read-only Mongoose connection confirmed the actual server `127.0.0.1` and database `gsrtc_tracker`. `GET /api/v1/health` returned HTTP 200 with LOCAL mode and a connected database.
- Read-only checks confirmed active bus `1001` (`Phase 14 Test Bus`, AC Sleeper) with 56 unique saved seats, active route `PH14E-1001` (Ahmedabad to Surat), and the existing schedule `6acb478d21c234ae6a3c94e7` for `2026-10-12`, 09:00-14:00, fare 500, status `SCHEDULED`, capacity/availability 56. The schedule was already present; it was not created or modified in this pass.
- `GET /api/v1/search/buses?from=Ahmedabad&to=Surat&date=2026-10-12&passengers=1` returned HTTP 200 with the schedule, correct route/bus, fare 500, and 56 available seats. This was a real local API/database test, not a browser search.

### Passenger registration, hold, ownership, and duplicate-seat result

- Registered and logged in two temporary Passenger users through the supported API registration/login endpoints. Both were active `USER` accounts; `/auth/me` succeeded. Their names are labeled `Phase 14G 20261011-86830c Passenger P1` and `Passenger P2`. Exact user IDs: P1 `6acb484921c234ae6a3c950a`, P2 `6acb484921c234ae6a3c953d`. Identity values and generated passwords are intentionally omitted. No credentials or tokens were displayed or retained in this report.
- P1 created a hold on seat `L01` through authenticated `POST /api/v1/bookings` (HTTP 201). Booking ID `6acb484921c234ae6a3c951a`; PNR `GS19DF5B066B`; server-calculated amount 500; booking `PENDING`; payment `UNPAID`; ticket reference absent. The server supplied hold expiry `2026-10-11T08:41:49.312Z` (14:11:49 India time).
- P1's `/bookings/mine` and booking detail requests returned the created pending booking. P2's attempt to read P1's booking returned HTTP 404; P2's own booking list did not include it.
- Schedule availability changed from 56/56 to 55/56 during the hold, and `L01` was reported unavailable. P2's authenticated attempt to reserve the same seat returned HTTP 409; availability remained 55. This verifies duplicate-seat rejection sequentially; a simultaneous concurrent request race was not exercised in this pass.
- Read-only queries by the exact created IDs confirmed the booking, one `HELD` BookingSeat for `L01`, and one BookingPassenger. There were zero PaymentAttempt, Payment, and Ticket records for this booking. No payment or confirmation was simulated.
- At the initial report update the 15-minute expiry time had not yet arrived; the natural expiry and restored availability were subsequently verified below.

### Build, test classification, and browser coverage

- `npm.cmd run build` from `gsrtc-tracker/` passed (Vite production build).
- `npm.cmd run test:auth` from `gsrtc-backend/`: 14/14 passed; mocked/unit authentication checks, no local DB writes.
- `npm.cmd run test:phase8` from `gsrtc-backend/`: 4/4 passed; mocked payment lifecycle tests, no provider or database integration.
- `npm.cmd run test:phase9` from `gsrtc-backend/`: 17/17 passed; mock provider and in-memory store, not Razorpay or MongoDB.
- The search, registration/login, hold, ownership, duplicate-seat, and persisted-record checks above used the real local API and MongoDB. No Admin build was needed for this Passenger API pass. No Phase 3.6, 4, 5, 6, or 7 scripts were run; the Phase 6/7 scripts can write fixtures and were not needed for these checks.
- Browser automation reports no available browser/app surface, and Passenger Vite was not running. Therefore no Passenger UI workflow was tested. In particular, UI loading/error states, My Bookings rendering, and Booking Details rendering remain unverified in a browser.
- Payment configuration was disabled. No Razorpay checkout, provider sandbox, payment verification, confirmed ticket, or Conductor workflow was exercised. No Conductor account/assignment was used.

### Data safety and current outcome

- Created only the two uniquely labeled Passenger test users and the one pending unpaid booking described above. No existing records were modified or deleted; no collection was reset/dropped; no remote database was used. These records are retained for verification and are not broadly cleaned up.
- **Verified:** real local search, registration/login, server-backed 15-minute pending hold, seat availability decrement, sequential duplicate-seat rejection, passenger ownership isolation, and absence of payment/ticket rows before payment.
- **Not verified:** true concurrent race behavior, browser UI flow, payment, ticket confirmation, and Conductor manifest. Natural expiry/release is verified below.

**Recommended next step:** Perform the Passenger browser workflow with a Passenger account registered through the UI.

### Phase 14G natural hold-expiry verification (2026-10-11 14:12 IST)

- Waited past the server-created 15-minute hold expiry (`2026-10-11T08:41:49.312Z`) without changing any timestamps or database status directly.
- Called the ordinary public availability endpoint `GET /api/v1/bookings/schedules/6acb478d21c234ae6a3c94e7/availability` after expiry. It returned HTTP 200 and 56 available seats; `L01` was available again.
- A follow-up read-only Mongoose check revalidated the connected loopback host `127.0.0.1` and database `gsrtc_tracker`. The exact booking `6acb484921c234ae6a3c951a` was now `EXPIRED`, amount 500, retained its original expiry timestamp, and had no ticket reference. No payment attempt was created. The exact BookingSeat row had expired and was absent (consistent with its configured TTL expiry index); availability was restored through the normal API calculation.
- This confirms real local API/database hold expiry and seat release behavior for this booking. The expired booking and test users were retained; no cleanup/deletion was performed.

**Phase 14G status:** Real local API/database checks verified Passenger registration/login, schedule search, a pending unpaid hold, sequential duplicate-seat rejection, ownership isolation, natural expiration, and restored seat availability. Passenger UI/browser verification remains incomplete because no browser automation surface was available and the Passenger dev server was not running. No actual Razorpay sandbox payment, confirmed ticket, or Conductor manifest was tested.

**Recommended next step:** Register a clearly labeled Passenger through the running Passenger UI and verify search, hold, expiry, My Bookings, and Booking Details in a real browser.

## Phase 14H — Passenger browser verification (2026-10-11)

### Environment and safety

- MongoDB service `MongoDB` was running. Its inspected configuration uses `127.0.0.1:27017`, the local data directory, and local log directory. The service's recent log entries showed normal WiredTiger checkpoint activity. No database files or settings were changed.
- Backend health at `GET http://127.0.0.1:5000/api/v1/health` returned `status: OK`, `databaseMode: LOCAL`, `connected: true`, and `database: gsrtc_tracker`.
- The backend was already listening on port 5000 (identified as `node.exe`, PID 20188). An attempted backend start was refused by `EADDRINUSE`; no process was stopped and no second backend was started.
- Port 5174 was free. Started the Passenger Vite app from `gsrtc-tracker/` on `http://127.0.0.1:5174/`. Used a separate Chrome Guest window, leaving the existing Admin session untouched.

### Real browser workflow

- Opened the Passenger home page. It displayed `GPS feed unavailable` and unavailable operational metrics; no illustrative departures or figures were shown in the visible production UI.
- Searched Ahmedabad to Surat for 2026-10-12. The backend-backed result was bus 1001, `Phase 14 Test Bus`, AC Sleeper, departure 09:00, fare ₹500, and 56/56 seats available.
- Registered a new Passenger through the app's registration form, then logged in through the app. The test identity was labelled `Phase Fourteen H Local Test Passenger`; its generated email, mobile, and password are intentionally omitted. Credentials were entered through the UI and were not written to the report or logs.
- Repeated the search while authenticated, opened the bus, and observed all 56 configured seats available. Selected seat `L01`, entered passenger details, and continued through the existing checkout screens.
- The checkout showed the app's preview estimate (₹540 including illustrative GST/convenience estimates) and explicitly states these are not real charges; the server's booking amount remained ₹500. The payment page stated online payment is unavailable and offered `Hold seats (payment unavailable)`. No provider checkout or payment was attempted.
- Submitted the hold once through the UI. The confirmation page displayed booking reference `GS5F2AAA56BD`, seat `L01`, amount due ₹500, and `PENDING` / `UNPAID`, with a 15-minute hold expiry. It explicitly stated that no payment or ticket confirmation was issued.
- Opened My Bookings. The booking appeared in the Upcoming list as `PENDING · UNPAID`, with bus 1001, Ahmedabad → Surat, 2026-10-12, and seat `L01`. The list explicitly said it was not confirmed and a ticket is issued only after server-side payment verification.
- Opened Booking Details. It showed reference `GS5F2AAA56BD`, booking status `PENDING`, payment status `UNPAID`, schedule details, seat `L01`, ₹500 amount due, and `Held for 15 minutes`. It stated no payment was processed and the pending reservation is not a travel ticket.

### API cross-check and build

- After the UI hold, the read-only local availability endpoint `GET /api/v1/bookings/schedules/6acb478d21c234ae6a3c94e7/availability` returned HTTP 200 with 55 available seats; seat `L01` had `available: false`. Before the hold, the same endpoint showed 56 seats available and `L01` available. This confirms the UI hold changed server-backed seat availability.
- `npm.cmd run build` from `gsrtc-tracker/` passed (`vite build`, 132 modules transformed, built in 19.53s).
- No source code was changed. This phase added only this report entry.

### Verification classification and remaining coverage

- **Real browser:** Passenger registration, login, schedule search, bus details, configured seat layout, seat selection, passenger details, checkout's disabled-provider state, hold creation, confirmation, My Bookings, and Booking Details were exercised in Chrome Guest against the local app/backend.
- **Real local API/database:** Health reported local `gsrtc_tracker`; the post-hold API check showed 55 available and `L01` unavailable. Phase 14G's prior real-database evidence covers ownership, sequential duplicate-seat rejection, and natural expiry; those actions were not repeated here.
- **Mocked tests:** No mocked payment test was run during Phase 14H. Earlier Phase 14G test results remain as recorded above and were not rerun in this pass.
- **Not tested here:** Simultaneous browser seat claims, natural expiry of this new hold (the configured 15 minutes were not bypassed or shortened), Admin browser views, Conductor login/manifest, and any payment-provider checkout. Razorpay remains disabled; no payment, confirmed booking, or ticket was created. Conductor account/provisioning remains unavailable as recorded above.
- The newly registered Passenger and pending booking were left in place for continued inspection. No existing records were modified or deleted; no broad cleanup, reset, or remote database access occurred.

**Phase 14H status:** Passenger booking was verified through the real browser up to a backend-created pending unpaid hold. Payment and confirmed-ticket verification remain incomplete.

**Recommended next step:** Complete a genuine Razorpay test-mode checkout only after an authorized test merchant account and HTTPS webhook are configured; until then, keep this booking pending and unpaid.

