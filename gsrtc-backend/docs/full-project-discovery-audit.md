# GSRTC Bus Booking and Local Bus Tracking — Full Project Discovery Audit

**Audit date:** 2026-10-12 (Asia/Kolkata)  
**Workspace:** `C:\alsi project\gsrtc-tracker-ui-polish-3`  
**Phase:** 1 — read-only discovery. No application code or configuration was changed. This report is the requested audit artifact.

## Executive summary

The workspace contains three separate applications rather than one root package: an Express/Mongoose API, a Passenger React app, and a Safarix Admin React app. The backend has real authentication, route/schedule/seat and booking APIs, a mockable Razorpay lifecycle, and Conductor trip/ticket endpoints. The Passenger app uses the API for intercity search and booking; several local-bus and tracking experiences are browser-side simulations. The Admin app mixes API-backed entities with browser-persisted sample modules.

**Release/demo status: NOT READY for full multi-role or production use.** Confirmed issues include a broken Admin staff API loader, an expired-booking idempotency edge case caused by TTL deletion, and an Admin development-server port that defaults to 3000. Payment configuration is currently disabled. The initial audit found no GPS ingestion/read API; Phase 6 below adds an authenticated conductor location-update path and Passenger read API for active local schedules. These changes have unit/API-handler coverage, but no live device or Mongo persistence check was performed. The Admin map and general intercity tracking page remain disclosed simulations.

This audit did not run integration scripts or builds because Phase 1 is read-only and several available scripts write or delete MongoDB records. Latest available test/build results are from the prior 2026-10-11 QA pass and are summarized below; they are not fresh executions on this audit date.

## 1. Workspace and application structure

| Project | Purpose and entry points | Stack and integration |
|---|---|---|
| `gsrtc-backend/` | Unified API; `src/server.js` registers the API, connects MongoDB, starts hold expiry, then listens on `PORT` (default 5000). | Node ESM, Express, Mongoose, bcryptjs, jsonwebtoken, dotenv, CORS. Models/controllers/routes are separated; payment lifecycle and booking creation services are separate modules. |
| `gsrtc-tracker/` | Passenger site; `src/main.jsx`, `src/App.jsx`; Vite dev script. | React 18, React Router 6, Vite 5, Tailwind. `src/utils/apiClient.js` defaults to `http://localhost:5000/api/v1`, overridable with `VITE_API_BASE_URL`. Vite defaults to port 5173. |
| `safarix admin site/` | Admin portal; `src/index.jsx`, `src/App.jsx`; CoreUI dashboard and Safarix modules. | React 19, React Router 7, Redux, CoreUI, Vite 8. API client also defaults to `http://localhost:5000/api/v1`. Vite config defaults to port **3000** and has no `strictPort`; the expected port 5174 therefore requires an explicit CLI override or config change. |

There is no root `package.json`; installs, scripts, and builds are per-project. Backend and Passenger `node_modules`, Passenger `dist`, and Admin `build` directories exist in the workspace. The root `.gitignore` contains only `/gsrtc-backend/.env`. The Admin has its own scoped `.gitignore`; the Passenger has none.

## 2. Backend architecture and API inventory

`server.js` loads dotenv, configures unrestricted `cors()`, JSON/urlencoded parsing, preserves raw JSON bytes for the Razorpay webhook, exposes `/api/v1/health`, mounts routers, and has a global error handler. Startup calls `connectDB()` before listening and runs payment-hold expiry once and every 30 seconds. The global error handler returns `err.message` to the caller on unhandled errors.

The following routes are registered in `src/server.js` and the route modules. Protected routes use bearer JWT authentication and role checks unless marked public.

| Prefix | Methods and purpose | Access |
|---|---|---|
| `/api/v1/health` | `GET` health/database connection metadata | Public; currently responds HTTP 200 even if `connected` is false when called against an unconnected app instance. Normal server startup connects before listening. |
| `/api/v1/auth` | `POST /register`, `POST /login`, `GET /me`, `PUT /profile`, `POST /conductor/login`, `POST /admin/login` | Register/login public; profile/current-user require valid token. Role-specific login endpoint checks account role/status. |
| `/api/v1/users` | `PUT /profile`; emergency contacts `GET/POST`, `PUT/DELETE /:id`; `GET /local-tickets` | Authenticated Passenger `USER`; records are scoped by user. |
| `/api/v1/search` | `GET /buses` | Public schedule search. |
| `/api/v1/buses` | `GET /`, `GET /:id`; `GET /:id/seats`; `POST /`, `PUT /:id`, `DELETE /:id`, `PUT /:id/seats` | Reads public except seat layout; mutations/layout require `ADMIN`. |
| `/api/v1/routes` | `GET /`, `GET /:id`; `POST /`, `PUT /:id`, `DELETE /:id` | Reads public; mutations require `ADMIN`. |
| `/api/v1/schedules` | `GET /`, `GET /:id`; `POST /`, `PUT /:id`, `DELETE /:id` | Reads public; mutations require `ADMIN`. |
| `/api/v1/bookings` | Public `GET /schedules/:scheduleId/availability`, `GET /config`; Passenger `POST /`, `POST /local-demo`, `GET /mine`, `GET /:id` | Booking reads/writes require authenticated `USER`; owner checks are in controllers/services. `/local-demo` is feature-gated by an environment flag. |
| `/api/v1/payments` | Public `GET /config`, `POST /razorpay/webhook`; Passenger `POST /bookings/:bookingId/order`, `GET /bookings/:bookingId`, `POST /bookings/:bookingId/verify` | Passenger endpoints require authenticated `USER` and owner-scoped booking. Webhook is public but signature-verified. |
| `/api/v1/admin` | Dashboard; users/status, drivers/staff, conductors, maintenance, bookings, payments, group reservations, reports | Whole prefix requires authenticated `ADMIN`; payment records are read-only. Alias mounts provide Admin bus/route/schedule CRUD. |
| `/api/v1/conductor` | `GET /trips`, `GET /trips/:id/passengers`, `PATCH /trips/:id/status`, local ticket `GET/POST` | `CONDUCTOR`; server checks active linked conductor identity, trip assignment, category and trip state. `authRoutes` is also mounted under this prefix, creating duplicate/unneeded auth paths in addition to `/api/v1/auth`. |

## 3. Frontend integration and workflows

### Passenger

Passenger search calls `/search/buses`; seat selection requests `/bookings/schedules/:id/availability`; registration/login/profile use `/auth` and `/users`; booking uses `/bookings`; payment config/order/verification use `/payments`; booking list/details use `/bookings/mine` and `/bookings/:id`. Bearer tokens are held in browser localStorage. The payment flow creates a pending seat hold first, then opens Razorpay only when server config reports enabled. In local-demo mode the button calls `/bookings/local-demo` and shows an unpaid result.

Intercity bus and itinerary discovery also contains static data modules used for presentation pages. The `/bus/:id/track` Passenger view uses local bus/schedule data and derives progress from timetable vs current clock; its source explicitly says this is simulated, not GPS.

### Admin

Admin login calls `/auth/admin/login`, restores sessions through `/auth/me`, and loads many entities through `/admin/*`. Admin JWT is in localStorage. Buses, routes, schedules, users, staff, maintenance, bookings, payments, group requests, and reports have varying backend support. Several screens fall back to browser data and disclose when no API exists. Group bus allocation, payment refunds, SOS endpoint, and GPS feed are not implemented. The Admin tracking context advances mock fleet points in browser state; the tracking page and dashboard label this as demo/GPS unavailable.

### Conductor

Backend Conductor endpoints support assigned trip listing/status, intercity passenger manifests, and local ticket creation/listing. Passenger UI has separate intercity and local conductor flows. The local bus fleet/trip-progress utility stores simulation state in localStorage and advances it on a timer; this is not a location telemetry stream. Conductor account provisioning is a separate admin/bootstrap process, not public registration.

## 4. Authentication and security model

- `User` roles are `USER`, `CONDUCTOR`, `ADMIN`; status is `ACTIVE`/`INACTIVE`. Passwords are bcrypt hashes.
- JWT signing rejects missing/weak secrets. `verifyToken` checks bearer format, verifies JWT, then reloads the User to confirm the database role and active status, so deactivated/role-changed users lose access. `requireRole` enforces route roles.
- Conductor tokens carry a `conductorId`; trip controllers verify the active Conductor record belongs to the authenticated User and is assigned to the requested schedule/bus.
- Passenger record reads are owner-scoped in booking/payment controllers. Payment capture is not trusted from frontend callback alone: code checks HMAC, fetches payment from provider, validates captured state/order/amount/currency, and validates webhook signature over raw bytes before confirmation/ticket issuance.
- Security risks: `cors()` allows every origin; frontend JWTs live in localStorage and could be read following same-origin XSS; there is no evident request rate limiter/Helmet configuration; unhandled server exception messages are returned to clients. These need deployment-context review. Do not weaken payment or ownership controls.

## 5. Database entities, relationships, indexes, and lifecycle

Mongoose models are in `gsrtc-backend/src/models/`; default collection names are explicit for most core records.

| Entity group | Relationships and purpose | Constraints/status notes |
|---|---|---|
| Identity | `User` owns `PassengerProfile`, `EmergencyContact`, `Notification`; `Conductor` and `Driver` link to User; `PassengerProfile` is unique per User. | User email/mobile are declared unique. Roles/status are enums. Conductor user and employee ID, Driver fields, and Bus fields declare uniqueness. |
| Fleet and itinerary | `Bus` references `BusType`, optional Driver/Conductor; `Route` owns ordered `RouteStop`; `Schedule` references Bus, Route, optional Driver/Conductor; `Seat` belongs to BusType. | Seat unique per `{busTypeId, seatNumber}`; RouteStop unique per `{routeId, stopOrder}`. Schedule status: SCHEDULED/RUNNING/COMPLETED/CANCELLED/DELAYED; indexes support bus/route/date/status lookup. |
| Booking | `Booking` references User, Schedule, Bus, Route; `BookingPassenger` and `BookingSeat` reference Booking; seat row references Schedule and passenger. | Booking PNR unique; booking statuses PENDING/CONFIRMED/CANCELLED/EXPIRED and bookingMode ONLINE_PAYMENT/LOCAL_DEMO. BookingSeat is unique `{scheduleId, seatNumber}` and has TTL index on `holdExpiresAt` (`expires: 0`). |
| Payments and ticket | Legacy `Payment` references Booking/User; `PaymentAttempt` references Booking/User; `PaymentWebhookEvent` stores event identity/hash/state; `Ticket` references Booking/User/Bus/Route/Conductor. | Attempt unique per booking and idempotency key; partial unique provider order/payment IDs; webhook unique provider+event ID. Ticket number unique. Confirmed booking and booked seats gate ticket/manifest access. |
| Local tracking and operations | `TrackingSession` references Bus/Schedule/Conductor; `BusLocation` references Bus/Schedule/TrackingSession; `CrowdUpdate`, `MaintenanceRecord`, `Cancellation`, `GroupBookingRequest` model supporting flows. | Tracking session statuses ACTIVE/COMPLETED/TERMINATED_EARLY. BusLocation stores lat/lon/speed/heading/timestamp. Phase 6 adds conductor-authorized location writes and a public local-bus snapshot read; live persistence remains unverified. |

Schemas declare indexes and `connectDB` sets `autoIndex: true`, but live index presence is not established by this read-only source audit. Most workflows write multiple documents without a MongoDB transaction; some implement compensating cleanup. Actual rollback/race behavior needs tests against an isolated scratch database.

## 6. Environment and external dependencies

Backend reads `PORT`, `MONGODB_URI`, `LOCAL_MONGODB_URI`, `MONGODB_TARGET`, `USE_LOCAL_DB`, `NODE_ENV`, JWT settings, and Razorpay settings. The current `.env` has `USE_LOCAL_DB=true` and its `MONGODB_URI` now targets loopback database `gsrtc_tracker`; `LOCAL_MONGODB_URI` is absent, so local selection uses the fixed loopback default. `NODE_ENV` is development. The database name is fixed by backend configuration as `gsrtc_tracker`; there is no separate database-name override. Razorpay mode/key/webhook variables are absent. Values were inspected without display.

`connectDB` now resolves local mode for non-production development by default, and explicit local mode validates that `LOCAL_MONGODB_URI` is exactly `127.0.0.1:27017/gsrtc_tracker`. In local mode it does not use `MONGODB_URI` and sets MongoDB `directConnection` so it cannot follow replica-set discovery to another member; a connection failure aborts startup with a clear error and no fallback. Remote mode requires `MONGODB_URI` and rejects a loopback URI. Explicit remote configuration remains available for deployments that select it.

External service status: Razorpay is disabled due missing sandbox config; maps/GPS have no provider/hardware integration; there is no configured map SDK or location API. The frontends use local defaults and optional `VITE_API_BASE_URL` overrides.

## 7. Findings and remediation evidence

Severity: **Critical** = stop before release or feature enablement; **High** = core workflow/security failure; **Medium** = material feature/operability gap; **Low** = limited usability/maintenance issue.

| ID / classification | Severity | Evidence and affected files | Impact | Recommended targeted fix |
|---|---|---|---|---|
| F1 — **CONFIRMED** | High | `safarix admin site/src/utils/adminApi.js`: `listAdminRecords` destructures `{page, limit, search}` but reads `options.type` in the staff branch. `Staff.jsx` and `SafarixContext.jsx` call this loader. | Every Admin staff load throws `ReferenceError: options is not defined`; drivers/conductors do not load from backend and the page falls to an error/sample state. | Keep the function options object intact or destructure `type`; add a unit test for both staff types and API path/normalization. |
| F2 — **CONFIRMED** | Critical before local-demo enablement | `gsrtc-backend/src/bookings/bookingCreationService.js` checks only `LOCAL_DEMO_BOOKINGS_ENABLED === 'true'`; `bookingRoutes.js` exposes the enabled path to USER; `config/db.js` can choose Atlas. | An accidental flag in production or with a remote database activates unpaid demo booking. Missing flag is safely disabled, but literal true is not environment/database constrained. | Add explicit production refusal and require verified loopback/local DB target in the gate; test default, local enabled, production refused, and remote target refused. |
| F3 — **CONFIRMED** | High before local-demo enablement | `models/BookingSeat.js` TTL on `holdExpiresAt`; `bookingCreationService.js` checks replay child counts before expired booking state; `testLocalDemoBookings.js` mock retains expired rows. | After Mongo TTL deletes expired seat rows, a replay of the same idempotency key can stay `BOOKING_REQUEST_IN_PROGRESS` instead of returning expired status. | Check owner/request/booking expiry before requiring seat children; model TTL deletion in regression test and validate real Mongo TTL behavior in scratch DB. |
| F4 — **CONFIRMED** | High | `adminApi.js` list path has `options.type` bug. `vite.config.mjs` defaults `server.port` to 3000 while prior requested local-run target was 5174; no strict port setting. | Admin development URL differs from expected; Vite may silently choose another port if 3000 is occupied. | Align documented startup command/port with config and add `strictPort` if exact-port startup is required; no application rewrite needed. |
| F5 — **CONFIRMED** | High for payment readiness | `docs/payment-diagnosis-report.md`; `src/payments/paymentLifecycleService.js`; `gsrtc-tracker/src/pages/Payment.jsx`. Existing diagnosis records failed attempts block a retry for the active pending booking; UI resubmits booking and collides with held seats. | Passenger can be unable to retry after a provider failure. | Add a safe retry path for the existing owned booking/hold, preserving order idempotency and all capture/signature safeguards; regression test failure→retry→capture. |
| F6 — **CONFIRMED** | Medium | `gsrtc-tracker/src/utils/fareUtils.js`, booking summary/payment pages, backend booking/payment service; diagnosis report. Summary adds illustrative GST/convenience fee but server charges base fare × seats. | “Final payable” can imply a different amount than the actual server order; labels disclose illustrative fees but still confuse. | Make displayed payable amount equal the server-authoritative quote or clearly show the charged base fare and separate non-charge estimates. |
| F7 — **Phase 1 finding; partially addressed in Phase 6** | High for live tracking | `models/BusLocation.js`, `TrackingSession.js`; Passenger `LiveTracking.jsx` and Admin `LiveTracking.jsx` / `SafarixContext.jsx` still use timetable/static/localStorage simulations. Phase 6 adds `POST /api/v1/conductor/trips/:id/location` and `GET /api/v1/tracking/local-buses`. | Actual device flow and persisted live data are not yet verified; general intercity and Admin maps remain simulated. | Validate with an active backend conductor, assigned local schedule, permitted browser location, and fresh persisted readings before claiming end-to-end device tracking. |
| F8 — **CONFIRMED** | Medium | `safarix admin site/src/pages/EntityManagementPage.jsx`, `src/context/SafarixContext.jsx`, `src/data/safarix.js`. Some entities are browser-local samples; dashboard explicitly says SOS API unavailable; group allocation/refunds unsupported. | Admin screens can be mistaken for persisted operations if disclosure is missed; several workflows are unavailable. | Keep disclosures visible; implement only after defining APIs, authorization and persistence requirements. |
| F9 — **CONFIRMED** | Medium | Root `.gitignore` only ignores `/gsrtc-backend/.env`; Passenger has no `.gitignore`; workspace has no `.git` metadata. | Dependencies/build output and future frontend environment files are not covered by the workspace-level ignore file. Secrets could be accidentally staged if a repository is initialized without first strengthening ignore rules. | Before any Git initialization, review ignore rules for all `.env*`, `node_modules`, `dist`, `build`, logs and local data; inspect all nested repository boundaries. Do not initialize or stage yet. |
| F10 — **CONFIRMED** | Medium | `src/server.js`: `cors()` without origin policy; global handler returns raw `err.message`. Both apps store bearer tokens in localStorage. | Broader browser-origin access and detailed internal error responses increase exposure; localStorage raises impact of same-origin XSS. | Define allowed origins for deployment, return stable safe error codes to clients, retain server-side diagnostic logs, and review CSP/XSS protections and token storage. |
| F11 — **CONFIRMED** | Medium | `src/scripts/validatePhase35Integration.js` begins by `deleteMany` using broad test patterns and a fixed schedule date; `testDatabaseConnectivity.js` creates/deletes a probe and drops a test collection; other phase scripts create and clean records in the configured DB. | Running named “integration” scripts against `gsrtc_tracker` can remove matching pre-existing data or leave partial test fixtures. | Do not run them against the live demo DB. Add explicit loopback + unique scratch-database guards and ensure cleanup is limited to the test database. |
| F12 — **SUSPECTED / needs operational verification** | Medium | `src/config/db.js` logs selected mode as LOCAL/ATLAS from flags and fixed DB name, not parsed actual target. `health` reports `databaseMode` from flags and `database` from active connection name. | Metadata can mislead if a remote URI is supplied under local flags; health alone is not proof of loopback host. | Validate parsed Mongo host/database before connecting and report target class from actual connection metadata without exposing URI credentials. |
| F13 — **UNTESTED** | High | Existing QA reports say Admin/Conductor authenticated browser workflows were not tested; no browser checks run in this audit. | UI/API integration, navigation, form outcomes, and actual user experience remain unproven. | After fixes and isolated integration tests, perform authorized browser checks using existing accounts, without changing existing records. |

### Findings not promoted to bugs

- Bus/routes/schedules and baseline booking/seat workflows were marked manually reviewed by the owner. This audit did not propose rebuild phases. Specific defects above are targeted; wider re-verification is not a reason to rewrite these systems.
- Razorpay code is designed to fail closed and retain HMAC, provider fetch, captured-status, amount/currency, webhook signature, owner, seat-claim and ticket safeguards. Missing Test Mode configuration is a setup gap, not proof of a payment verification code defect. Real sandbox/provider/webhook behavior remains untested.
- Local-demo booking is correctly labeled unpaid in UI and stored as `PENDING`/`LOCAL_DEMO`; it must remain disabled until F2/F3 and real persistence checks are addressed.

## 8. Git status and ignore coverage

`git status --short` at the workspace root returned “not a git repository”; no `.git` directory was found in the workspace root or the three project directories. Therefore there is no workspace working-tree status, branch, remote, commit history, or `.env` tracked/history status to report. This does not prove no parent repository exists and does not prove that the existing `.env` has never been committed elsewhere. No Git initialization, staging, or history operation was performed.

Root ignore coverage is only `/gsrtc-backend/.env`. Admin’s nested ignore excludes its own `node_modules`, `build`, and common local environment files when operating as its own repository; it does not protect the whole workspace if a parent repo is created. Passenger has no ignore file. The safe next Git phase must determine intended repository root and nested boundaries before changing ignore rules or initializing anything.

## 9. Test and build inventory/results

### Scripts inspected; none executed in this audit

Backend package exposes unit/mock scripts (`test:phase8`, `test:phase9`, `test:local-demo-bookings`, `test:payment-config`, `test:payment-audit`, `test:auth`) and database/integration scripts (`test:concurrency`, `test:integration`/Phase 3.5, `test:phase36`, `test:phase4`–`test:phase7`, `test:db`, payment dry-run audit, Admin bootstrap). Source inspection confirms several integration scripts create/delete records; Phase 3.5 deletes by broad patterns before running, and `test:db` drops a test collection. Do not execute these against the existing local demo database. The payment dry-run and bootstrap have explicit read-only/guarded behavior in their docs, but were not run in this audit.

### Latest existing results (2026-10-11 reports/prior review; not rerun 2026-10-12)

- `test:auth` 14/14; `test:phase8` 4/4; `test:phase9` 17/17; `test:payment-config` 5/5; `test:payment-audit` 16/16; `test:local-demo-bookings` 9/9 reported passing. These are utility/mock/in-memory checks, not proof of real Mongo persistence or Razorpay.
- Passenger `npm.cmd run build` passed; Admin `npm.cmd run build` passed with Vite `__dirname` native-loader and large-chunk warnings.
- Prior Phase 16 QA reported backend syntax checks passed for 72 source files and a read-only payment audit found 0 inconsistencies for the small dataset it examined. Its service/database observations are dated 2026-10-11, not a live check for this audit.
- Database-writing integration scripts and browser workflows were not run as part of Phase 1.

## 10. Prioritized rectification roadmap

The next authorized phase should be **Phase 2: Git and safe version-control setup**, because there is no repository baseline and environment/build ignores are incomplete. Phase 2 must first establish the intended repository root, parent/nested `.git` boundaries, status/history availability, and whether `.env` has ever been tracked; it must not initialize, stage, commit, or rewrite history until that investigation makes the safe action clear.

| Order | Phase | Scope and dependencies | Acceptance criteria |
|---|---|---|---|
| 1 | Phase 2 — Git baseline/ignore safety | Read-only repo ancestry/history and nested-repo inspection first; then propose an ignore/baseline plan. Depends on owner review if existing history or credentials are implicated. | Intended repository root and all `.git` boundaries documented; `.env` tracking/history status known or clearly blocked; no secret in staged/history scope; safe ignore plan accepted. No init/stage/commit unless explicitly authorized. |
| 2 | Phase 3 — Environment/database guard | Confirm local MongoDB target from actual connection metadata in a read-only check; design isolated scratch DB tests. Fix normal connect validation only after phase review. | Backend refuses non-loopback when local mode is requested; health/connection target verified; no writes to `gsrtc_tracker`; scratch integration has strict pre-write database guard. |
| 3 | Phase 4 — Backend/auth + targeted Admin integration | Fix Admin staff loader; audit validation/error contracts/ownership, login/profile multi-document writes and rate controls. Preserve owner-reviewed bus/booking architecture. | Staff driver/conductor fetch tests pass; auth/role/owner regression tests pass; client errors safe; existing APIs and records preserved. |
| 4 | Phase 5 — Payment/local demo | Preserve Razorpay checks; repair payment retry and display mismatch; hard-disable local demo in production/remote DB; fix TTL replay. | Mock regressions pass; guarded Mongo tests pass only in unique scratch DB; captured-payment/webhook security tests unchanged; local-demo cannot turn paid/ticketed without real verified capture. |
| 5 | Phase 6 — Tracking | Define GPS hardware/provider data source; add authenticated ingestion/read contracts only when source is available; improve stale/permission states. | Actual source, validation, authorization, freshness and map values verified end-to-end; otherwise UI remains explicitly simulated. |
| 6 | Phase 7 — Passenger/Admin/Conductor integration | Repair API-backed staff and review sample-only pages, group allocation/refund/SOS gaps, routing/loading/error states. | Each claimed persisted action is verified against API; unsupported actions remain explicitly disabled/disclosed; roles and ownership checked. |
| 7 | Phase 8 — isolated regression/integration | Use loopback-only disposable database with synthetic fixtures, never current `gsrtc_tracker`; avoid existing broad-delete scripts until guarded. | API contract, auth, booking conflict/idempotency, payment retry, index/TTL, tracking and persistence tests pass; no existing records touched. |
| 8 | Phase 9 — local run/final QA | Only after prior phases reviewed; inspect listeners and reuse services; verify actual startup URLs and browser flows without duplicate servers. | Backend health reports actual local DB connected; frontend expected ports confirmed; major Passenger/Admin/Conductor workflows and limitations documented. |

**Phase 1 completion:** Audit report created. No application code/configuration edits, tests, builds, service operations, provider calls, or database connections were performed in Phase 1. The Phase 2 continuation below records the later read-only Git inspection.

## Phase 2 — Git and safe version-control setup (2026-10-12)

**Inspection result:** Git is installed (`git version 2.56.0.windows.2`). `git rev-parse --show-toplevel` from the workspace and each project reports that the directory is not a Git repository. Explicit metadata checks found no `.git` directory or `.git` file in the workspace, the three project directories, `C:\alsi project`, or `C:\`. There is therefore no current branch, remote, index/staging state, commit history, or working-tree status available. This does not establish whether files were previously committed in another checkout or archive.

**Environment-file safety:** A metadata-only file inventory found `gsrtc-backend/.env` exists (227 bytes; last modified 2026-10-10). Its values were not displayed. Root `.gitignore` currently contains only `/gsrtc-backend/.env`, which would protect this path if a new root repository were initialized, but it does not exclude dependencies/build output, other `.env*` variants, logs, or local data. Admin has a nested ignore file for its own app; Passenger has none. With no repository, whether `.env` is tracked/history-exposed is **NOT APPLICABLE to a current checkout / UNTESTABLE for prior history**.

**Actions:** No repository was initialized; no nested repository was created; no ignore file was changed; nothing was staged, committed, pushed, reset, or rewritten. No source/configuration files, database, or running services were touched. A root-level monorepo and ignore policy are plausible, but the workspace currently has three independent packages and no VCS metadata to prove the intended repository boundary. Initialization should wait until that root scope and baseline are explicitly settled. If proceeding, first add/review workspace-wide ignores for `.env*` (with narrowly documented safe examples if needed), `node_modules`, `dist`, `build`, coverage, logs, local databases and generated reports/data; then inspect the exact candidate file list before the first commit. Do not stage the existing `.env` or private runtime data.

**Phase 2 outcome:** Repository inspection is complete, but a Git baseline has not been established because no repository exists and initialization scope remains to be settled. No further Git mutation is authorized by this phase result.

## Phase 2B — Repository root and workspace ignore plan (2026-10-12)

### Repository root recommendation

**Recommended root:** `C:\alsi project\gsrtc-tracker-ui-polish-3`, as one repository containing all three applications and their shared audit/docs, if they are maintained and reviewed as one GSRTC product. This keeps API and both clients' changes, API-contract changes, and project documentation in one reviewable history. The workspace has no root package manifest, but a Git repository does not require one; each app can keep its own package files and lockfile.

The main risk is coupling the release histories and access control of three separately deployable applications. A single repository also means contributors who need access to only one app can see the other apps' code. If the projects have separate owners, permissions, release cadence, or external upstreams, separate repositories would be preferable. There is no current `.git` metadata, remote, or history indicating that they should be separate. **No nested repositories are recommended.**

### Existing rule gaps and package files

- Root `.gitignore` currently contains only `/gsrtc-backend/.env`; it does not protect other `.env` variants or any generated files at the workspace level.
- `safarix admin site/.gitignore` covers that subdirectory's `node_modules`, `build`, coverage and some local env names, but its `yarn.lock` rule would hide a future Admin yarn lockfile. There is no Admin `yarn.lock` now. If all apps share a root repo, remove that rule so dependency lockfiles remain trackable.
- `gsrtc-tracker/` has no `.gitignore`.
- The three `package.json` and three `package-lock.json` files are required project manifests/resolution locks and should remain eligible for tracking. Do not ignore JSON generally or lockfiles.
- No `.env.example`/`example.env`, private key/certificate, database dump, backup, or log filename was found in the workspace filename inventory. This is filename-only evidence; it does not prove that secrets or real user data are absent from source, docs, fixtures, generated bundles, or any file contents.

### Potential sensitive/generated items requiring review

Filename/path inventory (values and file contents not printed):

| Item | Observed state | Safe handling before first stage |
|---|---|---|
| `gsrtc-backend/.env` | Exists; root rule currently matches its exact path. | Keep excluded. Do not inspect or stage. A future `git check-ignore -v --no-index` check must confirm the effective rule after it is added; then inspect `git status --short --ignored` and ensure it is ignored. Ignore status still cannot prove the file was never committed in a different history. |
| `.env` variants / local config | No example file found; future frontend/backend `.env*` files are possible. | Ignore `.env`, `.env.*`, `*.env`, `*.env.*`; allow only reviewed placeholder `.env.example` files. Inspect any exception file's contents locally for placeholders before staging. |
| `node_modules/` | Present under backend, Passenger and Admin. | Ignore recursively; keep package manifests and lockfiles. |
| `gsrtc-tracker/dist/`, `safarix admin site/build/` | Present build outputs. | Ignore recursively. Recreate through documented build scripts; do not version bundles by default. |
| Logs, caches, temp output | None found by filename outside dependencies/build trees; future Vite/cache/log output is expected. | Ignore log, cache, coverage and temp patterns; verify patterns do not cover source/docs. |
| Database files/dumps/backups and exports | None found by filename in the scan. | Ignore common local database, dump, backup and local data directory names. Review any future export for personal data before even considering tracking. |
| Credentials/keys/certificates | No candidate key/certificate/credential filename found. `src/utils/jwtSecret.js` is application source code, not a private key file. | Ignore common private-key/certificate formats and known local credential directories/files. Review contents of unusual config files; pattern matching cannot detect renamed secrets. |
| Reports, fixtures and sample data | Audit and phase reports are present; source has demo/sample data modules. | Review docs, fixtures and exports for actual identifiers, tokens, personally identifiable information or copied production data before staging. Mock/demo labels do not prove a file is synthetic. |

### Proposed workspace-root `.gitignore` (not applied or validated)

The following is a proposed starting point only. **The current `.gitignore` has not been changed, and the rules below do not protect files until applied and validated against Git's effective ignore result.** Do not stage anything on the basis of this proposal alone.

```gitignore
# Environment files and local overrides
.env
.env.*
*.env
*.env.*
!.env.example
!**/.env.example

# Local credential stores and private material
.aws/
.ssh/
.kube/
.npmrc
.pypirc
credentials.json
secrets.json
service-account*.json
*-service-account*.json
firebase-adminsdk*.json
serviceAccountKey.json
id_rsa*
id_ed25519*
*.pem
*.key
*.p12
*.pfx
*.p7b
*.p7c
*.p8
*.jks
*.keystore
*.crt
*.cer
*.mobileprovision
*.tfstate
*.tfstate.*

# Dependencies, build output and tool caches
**/node_modules/
**/dist/
**/build/
**/coverage/
**/.vite/
**/.cache/
**/.parcel-cache/
**/.turbo/
**/.next/
**/.eslintcache

# Logs and temporary files
*.log
npm-debug.log*
yarn-debug.log*
yarn-error.log*
*.tmp
*.temp
*.swp
*.swo
*~

# Local database files, dumps, backups and database data directories
*.sqlite
*.sqlite3
*.db
*.bson
*.dump
*.archive
*.mongodump
*.sql
*.bak
*.backup
**/data/db/
**/mongodb-data/
**/mongo-data/
**/db-data/
private-exports/
local-exports/

# Operating system and editor files
.DS_Store
Thumbs.db
Desktop.ini
.idea/
.vscode/
```

Keep `package.json`, `package-lock.json`, other approved package-manager lockfiles, application JSON data, docs and source files eligible. Before adopting the proposal, decide whether `.vscode/extensions.json` or shared editor settings should be committed; if yes, use targeted exceptions rather than ignoring all `.vscode/`. Likewise, certificate files can be public, but the proposed default is to require explicit review before any certificate is tracked. `.env.example` exceptions are safe only when files contain placeholder values; the current workspace has none. Do not add broad patterns such as `*.json`, `*.lock`, `data/`, `*secret*`, or `*token*`, which could hide required manifests, user-authored source or the `jwtSecret.js` utility.

### Safe initialization checklist

1. Confirm the workspace root is the intended shared repository boundary and that each app may share history/access. Do not create nested repositories.
2. Apply and review one root `.gitignore` (including appropriate handling of the Admin nested `yarn.lock` rule). Then validate representative paths with `git check-ignore -v --no-index` and confirm expected env, dependency, build, cache and local-data paths match while all three manifests and lockfiles remain eligible.
3. Inventory *all* candidate files before any staging. Review source, docs, test fixtures, reports, static exports, and unusual configuration filenames for credentials and real user data without printing secrets. Do not treat ignore rules as a secret scan.
4. Confirm `gsrtc-backend/.env` is ignored using the effective rule and absent from the candidate list. This protects a new stage only; it cannot establish that secrets were never committed elsewhere.
5. Only after root scope, ignore behavior and candidate-file review are accepted, initialize at the workspace root if explicitly authorized. Then inspect status and the complete candidate file list; do not stage, commit, push or rewrite history without separate authorization.

**Phase 2B outcome:** Recommended root is the workspace, conditional on the three apps being maintained together. Proposed ignore policy is documented but not applied or validated. Current `.env` exclusion therefore remains limited to the existing exact root ignore rule. No Git mutating command or file-content secret scan was run.

## Phase 2C — Apply and validate workspace Git ignore policy (2026-10-12)

This section supersedes the Phase 2B statement that the proposal was unapplied. The recommended workspace-root ignore policy is now applied, with intentionally narrower patterns where the earlier proposal could hide source or public certificates.

### Files changed

- Workspace root `.gitignore`: expanded from the single backend `.env` rule to cover `.env`/`.envrc` files and variants with `.env.example` exceptions, common credential/token stores and private key formats, all app `node_modules`, exact known backend/Passenger/Admin build output paths, caches/test output, logs/temp files, common local database/dump/backup/export paths, and OS/editor artifacts.
- `safarix admin site/.gitignore`: removed the `yarn.lock` ignore line. No `yarn.lock` currently exists; this ensures a future lockfile remains eligible within a shared root repository. All other existing Admin rules were retained.

No source, manifest, lockfile, environment value, database setting, or generated directory was changed or deleted. `.env` values were not read or displayed.

### Pattern-scope decisions

- Known build output is scoped to `gsrtc-backend/build/`, `gsrtc-backend/dist/`, `gsrtc-tracker/dist/`, and `safarix admin site/build/`. No broad `**/build/` or `**/dist/` rule is present, so source folders named `build` or `dist` remain eligible.
- General `*.sql` is not ignored because SQL can be source/migration code. Dump-shaped `*.dump.sql`, `*.backup.sql`, and compressed `*.sql.gz` are ignored instead.
- Private key/container extensions are ignored (`.pem`, `.key`, `.p12`, `.pfx`, `.p8`, `.p7m`, `.p7s`, Java keystores, etc.). Public `.crt`/`.cer` extensions are left eligible because those often contain public certificates and should be reviewed rather than hidden by default.
- No broad JSON, lockfile, source filename (`*secret*`/`*token*`), or generic `build` ignore pattern is used. Credential JSON names and exact token filenames are ignored. `.vscode/` and `.idea/` are treated as local editor state; add narrow exceptions later if the team chooses to share editor configuration.
- `.env.example` is allowed by pattern, but no example file exists in the workspace. Any future template still requires a local content review for placeholders before staging.

### Validation and results

`git check-ignore --no-index -v` was attempted for representative paths but Git returned `fatal: not a git repository` because initialization is explicitly prohibited in this phase and no repository metadata exists. I did not create a temporary repository to bypass that limitation. As the safe equivalent, the installed Node `ignore` package (Gitignore-compatible pattern matcher) evaluated the root `.gitignore` together with the Admin nested rules. The final matcher run passed **24/24 representative checks**. It did not read `.env` contents or modify files.

| Path | Result |
|---|---|
| Existing `gsrtc-backend/.env` | **Ignored** |
| Hypothetical `gsrtc-backend/.env.production` | **Ignored** |
| Hypothetical `gsrtc-backend/.envrc` | **Ignored** |
| Hypothetical `gsrtc-tracker/.env.local` | **Ignored** |
| Hypothetical `gsrtc-tracker/.env.example` | **Eligible** |
| `node_modules/` and descendant file paths in backend, Passenger and Admin | **Ignored** |
| Existing `gsrtc-tracker/dist/index.html` | **Ignored** |
| Existing `safarix admin site/build/index.html` | **Ignored** |
| All three existing `package.json` files | **Eligible** |
| All three existing `package-lock.json` files | **Eligible** |
| Hypothetical `safarix admin site/yarn.lock` | **Eligible** (nested rule removed) |
| Backend source `src/utils/jwtSecret.js` and hypothetical `src/models/build.js` | **Eligible** |
| `gsrtc-backend/docs/full-project-discovery-audit.md` | **Eligible** |
| Hypothetical `.p12` private key container | **Ignored** |
| Hypothetical public `.crt` and general `.sql` source | **Eligible for review** |
| Hypothetical `.dump.sql` dump | **Ignored** |
| Hypothetical backend source file `src/utils/jwtSecret.js` and source directory named `build` | **Eligible** |

The lockfile check was cross-checked against actual files: each project has exactly the existing npm `package-lock.json`; no `yarn.lock` or `pnpm-lock.yaml` exists. All three manifest and lockfile paths evaluated eligible under the applied root and nested patterns.

### Unverified cases and remaining risks

- The native `git check-ignore` command cannot report effective rules until a repository exists. The compatible matcher gives a safe pre-init check, but native Git reporting remains to be repeated after a separately authorized initialization.
- No `.env.example` exists, so only a hypothetical path was checked. Template contents must be inspected before staging.
- Filename and ignore-pattern checks are not a content-level secret or personal-data scan. They do **not** prove the workspace contains no secrets or real user data. Audit/docs, static/demo fixtures and unusual configuration files still need review before any staging.
- Ignore rules do not protect against force-adding, files already tracked, external copies, or secrets in Git history. There is no current Git history here to inspect.
- The root `.gitignore` now matches the backend `.env` using the compatibility matcher, but with no repository there is no Git index/status to prove tracked/ignored state. Do not stage the environment file.

**Phase 2C outcome:** Workspace root remains the recommended repository root. Ignore patterns have been applied and pre-init validated; all package manifests and actual lockfiles remain eligible. The workspace is ready for a separate, safe Git initialization step at the workspace root if that action is separately authorized. This does not mean it is ready to stage or commit: perform a candidate-file and content-level sensitive-data review first. No Git initialization or staging occurred.

## Phase 2D - Sensitive-data review and root Git initialization (2026-10-12)

### Review scope and method

- Re-read this audit and every workspace/project `.gitignore`: the workspace root `.gitignore` and `safarix admin site/.gitignore`. No other nested `.gitignore` files were present. The Admin ignore rules continue to preserve `yarn.lock` eligibility.
- Inventoried filenames and file types throughout `gsrtc-backend`, `gsrtc-tracker`, and `safarix admin site`; reviewed text/configuration, scripts, docs, source, and data/fixture paths with value-suppressing pattern scans. The scan covered 334 text files. It excluded `node_modules`, known build output, caches, source maps, binary/media/font/archive files, and files over 2 MB. It did not run a dedicated secret scanner; `gitleaks`, `trufflehog`, and `detect-secrets` were unavailable.
- Inspected the local backend `.env` through a value-suppressing parser only. It has six non-empty settings, including a credential-bearing MongoDB URI targeting an Atlas-style hostname. No network connection was made. The root ignore rules match this file. The `.env` values were not printed or copied into this report.
- No `.env.example` files exist, so there were no templates to validate. No private-key/certificate container, database dump, backup, or user-data export was found outside generated/dependency directories. The tracked-candidate scan found synthetic test contacts, reserved `.test`/`.invalid` email addresses, and placeholder UI examples; no actual-looking contact data was identified by the detectors.
- The Passenger source contains intentionally hard-coded demo conductor credentials in `gsrtc-tracker/src/data/localConductors.js` and `gsrtc-tracker/src/utils/conductorAuth.js`. The code labels these as demo/localStorage authentication. Treat these values as public demo access data; they are not suitable for production or reuse as service credentials. This review did not expose their values.

### Sensitive-data findings and limitations

- The only credential-bearing local configuration file identified is `gsrtc-backend/.env`; it is excluded by the root `.gitignore`. Its Atlas-style database target is a local configuration concern and was not changed. Keep it out of Git and replace it with local-only configuration before any local database use; do not rely on ignore rules if a file is ever force-added.
- Static demo credentials in Passenger source remain eligible for tracking as part of the demo implementation. They are intentionally mock/local accounts, not verified production credentials. They should not be reused for real accounts and the mock-auth flow should be removed or disabled before any production deployment.
- Pattern scans can miss obfuscated, encoded, novel, or context-dependent secrets and personal data. Generated/binary/dependency content was not exhaustively inspected; no claim is made that the entire workspace is secret-free. No existing Git history was available to inspect. This review assessed initialization risk only; it did not authorize staging or publication.

### Initialization and validation

- Immediately before initialization, verified the resolved target was exactly `C:\alsi project\gsrtc-tracker-ui-polish-3` and that its `.git` directory did not exist. No project-level or checked parent-level `.git` directory existed.
- Ran only `git init` at the workspace root. Git initialized an empty repository at `C:/alsi project/gsrtc-tracker-ui-polish-3/.git/` on branch `master`.
- `git rev-parse --show-toplevel` returned the intended workspace root. `git status --short --branch` reported `No commits yet on master`; the project directories and root ignore file are untracked. `git diff --cached --name-only` was empty, the index was empty, and `git rev-list --all --count` returned zero. Nothing was staged or committed.
- Native `git check-ignore` confirmed `gsrtc-backend/.env`, an environment variant, backend `node_modules`, Passenger `dist`, and Admin `build` output are ignored. It confirmed all three `package.json` files, all three existing `package-lock.json` files, the audit report, and `gsrtc-backend/src/utils/jwtSecret.js` are eligible for tracking. The manifests and lockfiles are all npm files; no yarn or pnpm lockfile exists.

**Phase 2D outcome:** The workspace-root repository was initialized after the read-only review. The root is correct, the initial branch is `master`, and there are zero commits and no staged files. Representative ignore behavior and package-file eligibility were validated with native Git. This result does not authorize staging, committing, pushing, or production deployment; the credential-bearing ignored `.env` and public demo accounts remain the documented security limitations.

## Phase 2E - Credential exposure audit and remediation plan (2026-10-12)

### Current Git state

- Repository root remains `C:\alsi project\gsrtc-tracker-ui-polish-3`, branch `master`.
- At review time `git status --short --branch` reported no commits and the root/app files as untracked. The index was empty. No files were staged or committed during this phase.
- Native `git check-ignore` reports `gsrtc-backend/.env` as ignored. It reports both Passenger demo-auth source files as eligible, as expected for application source.

### Findings and usage trace

| Finding | Usage and exposure | Assessment |
|---|---|---|
| `gsrtc-backend/.env` - `MONGODB_URI` | Non-empty database connection setting with embedded credentials; the URI is Atlas-style. Backend `src/config/db.js`, the first-admin bootstrap, and payment reconciliation select the loopback `127.0.0.1:27017/gsrtc_tracker` path when the current local-mode flag is enabled, so this URI is not selected by those local paths. The Atlas credential's validity and reuse are unverified. No connection was made. | **Potentially real service credential; uncertain validity.** It could grant access if valid. Ignore protection is verified, but do not stage it. If valid or ever shared/reused, rotate the database user's credential and update only approved secret storage. Remove it from local-only configuration after its provenance is checked. |
| `gsrtc-backend/.env` - `JWT_SECRET` | Non-empty signing secret read by `src/utils/jwtSecret.js` and used by backend authentication middleware for JWT signing and verification. Its relationship to any deployed environment is unknown. | **Potentially real authentication secret; uncertain reuse.** It is not a provider credential, but reuse in a deployed backend could allow token forgery if exposed. Keep it ignored and replace it with a unique local-only secret. If shared with or used by a deployment, rotate the deployed secret and invalidate existing sessions/tokens. |
| `gsrtc-backend/.env` - `JWT_EXPIRES_IN`, `NODE_ENV`, `PORT`, `USE_LOCAL_DB` | Runtime settings rather than credentials. Current local-mode setting selects the loopback MongoDB URI in the reviewed backend connection path. | **Configuration values; no secret exposure identified.** Values were not copied into this report. |
| `gsrtc-tracker/src/data/localConductors.js` and `gsrtc-tracker/src/utils/localConductorAuth.js` | The data module contains literal passwords for local demo accounts. The login code seeds hashes into browser `localStorage`, submits the entered credentials to the conductor API first, and falls back to these records after qualifying network failures. The values are in frontend source and therefore must be treated as disclosed. It is unknown whether the account identifiers/passwords overlap with real accounts. | **Frontend-exposed, non-placeholder-looking demo credentials; account reuse is uncertain.** The demo label does not establish safety. No proof was found that these values grant a real account, but reuse cannot be ruled out. |
| `gsrtc-tracker/src/utils/conductorAuth.js` | Contains literal passwords for intercity demo records. Its `seedDemoConductor` function has no call site in the current source search; the active `loginConductor` path posts user-entered credentials to the API and does not use these literals. The source is still eligible for tracking and may be visible to browser users/source readers. | **Frontend-source demo credentials; currently unused by the active login path, but not verified harmless.** Reuse with real accounts is unknown. Remove or gate the data before deployment and do not reuse these values. |
| `gsrtc-backend/src/scripts/validatePhase35Integration.js` and `gsrtc-backend/src/scripts/validatePhase4AdminIntegration.js` | Contain hardcoded test login/password inputs for integration scripts. These scripts can make API requests when run; they were not executed in this audit. Whether their configured endpoint or any corresponding test account is isolated was not verified. | **Likely synthetic test credentials; uncertain endpoint/account isolation.** Do not run against production. Confirm scripts use disposable local test data and rotate any values found to match real accounts. |
| `gsrtc-backend/src/scripts/testPhase8PaymentScaffold.js` and `gsrtc-backend/src/scripts/testRazorpayTestConfiguration.js` | The scanner found Razorpay test-format key-ID strings in payment configuration tests. No Razorpay credentials were present among the six `.env` variable names. These are test fixtures; no provider request was made and validity was not checked. | **Test-format identifiers, not confirmed working credentials.** Treat as public test data unless independently confirmed otherwise. If any string is a real provider key, revoke/rotate it; do not put live payment credentials in source. |

The other credential-shaped assignments found in candidate source were password inputs/state, password validation, environment references, or synthetic test values. A pattern scan of 330 text candidate files found no other high-confidence private-key block, credentialed connection URI, common cloud/API token, or live payment-key pattern. The scan excluded dependencies, generated output, source maps, binary/media/archive files, package lockfiles, and files over 2 MB. It is not proof that all secrets or personal data are absent; no dedicated secret-scanning utility was available.

No project `.env.example` files were found outside dependency/generated directories. There were therefore no templates to assess. Do not create one until a later authorized change; if created, include placeholder-only values and no real host credentials or keys.

### Ordered remediation checklist (plan only; no changes made)

1. Keep `gsrtc-backend/.env` unstaged. Preserve the verified ignore rule and re-run `git check-ignore -v -- gsrtc-backend/.env` immediately before any future staging.
2. Establish the provenance and validity of `MONGODB_URI` and `JWT_SECRET` through the responsible secret owner, without connecting from this workspace. If either is live, shared, reused, or was exposed outside this machine, rotate it; update approved secret storage and invalidate sessions if the deployed JWT signing key changes. If provenance cannot be established, treat both as potentially real and rotate before deployment.
3. Remove remote database credentials from local-only configuration in a later approved configuration change. Keep local runs explicitly on loopback MongoDB and `gsrtc_tracker`; retain any remote URI only in the appropriate protected runtime secret store. Do not copy it into `.env.example`.
4. Before release, remove or explicitly gate the hardcoded Passenger demo accounts. Ensure demo logins cannot be submitted to a real backend and cannot match production account identifiers. If mock accounts must remain for local demos, use clearly non-production identities and a deliberate local-demo-only path.
5. Review the two backend integration scripts and confirm their API target and data are disposable/local. Replace any fixture that matches a real account; never execute these scripts against production. Keep Razorpay tests on mocks and synthetic keys, and confirm no live key or secret enters source or test configuration.
6. Before the first commit, run a dedicated secret scan on the exact candidate set and manually review the staged diff after a separately authorized staging step. Recheck that `.env` and any credentials are absent; no staging or commit was performed here.

**Phase 2E outcome:** The local environment contains potentially real secrets, but its MongoDB URI is ignored and the reviewed backend path currently selects local MongoDB. Passenger contains browser-visible demo passwords that are not proven placeholders or proven real account credentials; treat them as disclosed until removed or safely gated. No application file, environment value, credential, or runtime setting was changed. No remote or payment service was contacted.

## Phase 2F - Credential remediation and local-demo boundary (2026-10-12)

### Changes made

- Added `gsrtc-backend/.env.example` for local setup. It documents `NODE_ENV`, `PORT`, `USE_LOCAL_DB`, `JWT_SECRET`, and `JWT_EXPIRES_IN`; the only secret field is an explicit replacement placeholder. It contains no Atlas URI or real credentials. The local backend uses `USE_LOCAL_DB=true` and defaults to loopback MongoDB database `gsrtc_tracker`; `MONGODB_URI` is used only when local mode is not selected. The existing `gsrtc-backend/.env` was not read, printed, copied, or modified in this phase and remains ignored.
- A candidate text scan found no credential-bearing database URI outside ignored environment files. Source and docs continue to refer to the `MONGODB_URI` setting and Atlas mode as configuration concepts; test files contain noncredentialed local/example/invalid URI fixtures. No source-controlled file contains the embedded credential-bearing URI reported in Phase 2E.
- Removed literal password fields from `gsrtc-tracker/src/data/localConductors.js`. Local demo identities now carry only their demo IDs, display names, and a local-demo marker.
- Changed `gsrtc-tracker/src/utils/localConductorAuth.js` so local demo login is passwordless, stores no password/hash, and handles known demo IDs before any API call. That local branch never contacts the backend. For all other IDs, ordinary backend login still posts credentials to the same API endpoint; failed/network requests no longer fall through to cached demo credentials. Production builds reject stale local demo sessions without a backend token.
- Removed the unused intercity demo password records and seeding function from `gsrtc-tracker/src/utils/conductorAuth.js`; its backend login, logout, and session handling remain in place. Updated the local-conductor login page to label the development-only local demo and omit the password field for its demo IDs. Updated the shared conductor login comment to match its backend-only behavior.
- Added `gsrtc-tracker/src/utils/localConductorDemoGate.js` and set the Vite compile-time gate only for `command=serve` with `mode=development`. All `build` commands compile the gate as false, including a build with a custom development mode name. Added focused gate/auth tests.

### Test and script safety review

- `validatePhase35Integration.js` uses `connectDB()` and performs database cleanup with broad test-prefix selectors before its assertions. It lacks its own local-only preflight, so with local mode unset its connection path can select Atlas; even locally, those cleanup filters could delete pre-existing records matching the test patterns. Its test identities look synthetic, but this script is **not safe to run against an unverified database**. It was left unchanged and not run; an isolated database and run-scoped cleanup are prerequisites for a future safe integration test.
- `validatePhase4AdminIntegration.js` uses a per-run generated password and a loopback API URL, checks for local database mode, and creates/deletes temporary Mongo records. It was not run because no isolated test database was provisioned. It does not call the payment provider.
- `testPhase8PaymentScaffold.js` exercises HMAC/configuration/lifecycle logic without provider or database access. `testRazorpayTestConfiguration.js` uses synthetic test-shaped values and an injected mock fetch; its test asserts no external request/database call for rejected configuration and uses only the mock for its valid path. Both were run; this is not Razorpay sandbox verification.

### Verification results

- `node src/utils/localConductorDemoGate.test.js` in `gsrtc-tracker`: **3/3 passed**. Covered development-server enablement, production/build rejection, backend routing for a demo ID in production mode, and passwordless development demo auth without an API call.
- `npm.cmd run build` in `gsrtc-tracker`: **passed** with Vite production build. The generated `dist` output is ignored. No frontend bundle contains the removed demo password pattern, and the compile-time gate identifier was replaced.
- `npm.cmd run test:phase8` in `gsrtc-backend`: **4/4 passed**; unit-only, no API/provider/database access.
- `npm.cmd run test:payment-config` in `gsrtc-backend`: **5/5 passed**; synthetic values and mocked fetch only, no external request or database access.
- Initial `node --test` was blocked by a Windows `spawn EPERM`, and PowerShell blocked the `npm.ps1` wrapper. Retrying the same frontend tests directly with Node and npm scripts through `npm.cmd` succeeded.
- Native Git confirms `gsrtc-backend/.env` remains ignored, `.env.example` is eligible, and Passenger `dist` is ignored. The index remains empty; no commit exists. No integration script was run, and no database or payment service was contacted.
- Secret-pattern checks on the modified demo source, safe example configuration, and report found no credential-bearing URI, provider token/key, or literal demo password. The review remains pattern-based; dependencies, source maps, binary/generated files, and unrelated fixture content were not exhaustively reviewed.

### Remaining owner actions and limits

1. Keep `gsrtc-backend/.env` ignored and out of the first commit. Its potentially live Atlas database credential and JWT signing secret remain untouched. The owner must establish whether either is valid, reused, or shared; rotate the database credential if live/exposed and rotate the deployed JWT secret plus invalidate sessions if it is shared with a deployed service. No rotation was performed.
2. Local demo authentication is enabled only by Vite's development-server command/mode gate; it is not independently enabled in production builds. It is a browser-only demo convenience, not a security feature. Do not publish a development server as a production service.
3. Do not run `validatePhase35Integration.js` until its broad cleanup is replaced with run-scoped cleanup and the script is restricted to an isolated loopback test database. Do not run `validatePhase4AdminIntegration.js` until its database is isolated from user/demo data.

**Phase 2F outcome:** Frontend-shipped demo passwords and the unused intercity seeder are removed. The local conductor demo remains passwordless and development-server-only; ordinary backend authentication remains available. A safe local `.env.example` was added, payment unit tests and the Passenger production build passed, and the existing `.env` remains ignored and untouched. No files were staged or committed.

## Phase 2G — pre-commit secret review

### Scope and scan

- Confirmed the Git root is the workspace root (`C:/alsi project/gsrtc-tracker-ui-polish-3`); the branch is `master`, there are no prior commits, no files are staged, and all three project trees plus the root ignore file are untracked candidates. No remote was configured or contacted.
- Reviewed 359 non-ignored candidate paths. A local value-suppressing content scan covered 344 text/config files for private-key blocks, credential-bearing database/service URIs, common cloud and source-control token formats, payment live-key formats, JWT-shaped strings, and credential assignments. Fifteen binary image/icon assets were excluded from text scanning; their source asset paths and names were reviewed. Dependencies and generated output were excluded by Git's ignore rules.
- Dedicated scanner executables (`gitleaks`, `trufflehog`, `detect-secrets`, `secretlint`, `ripsecrets`, and `git-secrets`) are not installed in this environment. The scan was therefore a local pattern scan, not a claim of exhaustive secret detection. The custom patterns can miss obfuscated, encoded, novel, or nonstandard credentials.
- No credential-bearing URI, private-key block, common cloud/source-control token, or JWT-shaped credential was detected in the scanned candidate text. Generic credential-assignment matches were limited to password/secret fields and fixtures in authentication/payment tests, the Phase 3.5/Phase 4 integration scripts, and ordinary frontend password form/auth code. The payment-shaped strings in the payment tests are synthetic test inputs used by local assertions/mocked fetch; no payment provider was contacted. The Phase 3.5 script's fixed test-account inputs remain test fixtures, but its broad prefix cleanup can affect matching records and the script remains unsafe to run without an isolated database.
- The Passenger demo credential source was checked: `localConductors.js` has no password values; the local demo auth implementation is gated to Vite's development server and the production build gate is false. The ordinary backend conductor login path remains present. Phase 2F source could not be compared with a prior Git revision because this repository has no commits; current contents were reviewed against the Phase 2F implementation record and scanned.
- Filename review found no candidate database dumps, SQL/BSON/SQLite files, private-key/certificate files, or obvious user-data export files. The 15 binary candidates are Admin UI image/icon assets. They were visually inspected: the nine 128×128 portraits are generic template-style avatars, while the remaining assets are framework logos/backgrounds, UI illustrations, and a favicon. Metadata inspection found only image orientation/resolution fields on the portraits and no location or capture-time fields. No passenger/account-specific information was visible. This visual/metadata check does not replace scanning arbitrary binary formats.

### Ignore and template checks

- Native `git check-ignore -v` confirms `gsrtc-backend/.env`, Passenger `dist`, Passenger `node_modules`, and Admin `build` are ignored. `gsrtc-backend/.env.example` is eligible for version control.
- The example contains `NODE_ENV`, `PORT`, `USE_LOCAL_DB`, `JWT_SECRET`, and `JWT_EXPIRES_IN`; its only secret field is classified as a replacement placeholder. No environment values were read from `gsrtc-backend/.env` during this phase.
- The scan's candidate set excludes ignored files, so the ignored `.env` was not part of any content scan. Its database credential and JWT signing secret remain owner-review/rotation items if they are live, reused, or shared, as described above.

### Staging/commit review

- Staged 359 reviewed project paths: root ignore rules, all three project source trees, project documentation, safe environment template, package manifests/lockfiles, and source assets. The staged stat is 359 files and 50,896 insertions, with no deletions. All six existing manifests/lockfiles are staged and eligible.
- The staged filename review found no environment secret, dependency tree, generated build directory, database export, dump, private-key file, or user-data export. The only staged environment file is `gsrtc-backend/.env.example`. The ignored real `.env`, Passenger `dist` and `node_modules`, and Admin `build` remain excluded. A sensitive-name filter's four path matches are the JWT-secret utility source filename and three ordinary authentication screen names; they are source files, not secret files.
- Re-scanned the 344 staged text/config worktree files (staged and worktree contents match; zero unstaged tracked changes) with high-confidence credential patterns. The only payment live-key marker matches are expected rejection/test markers in the two payment test scripts previously reviewed as synthetic/mock-only. The 15 binary UI assets were excluded from text scanning and separately reviewed visually/for metadata as described above.
- `git diff --cached --check` reported existing trailing whitespace and extra blank lines at EOF in several docs/source files. These are formatting findings; they do not contain secrets. They were not edited to avoid rewriting existing project content.
- The full staged diff was reviewed by staged path inventory, binary/text classification, secret-pattern scan, ignore checks, and diff/stat checks. No raw secret-bearing values were emitted.
- The requested baseline commit succeeded: `172f1c4` (`chore: establish reviewed project baseline`) on branch `master` at the workspace root. Git identity was supplied for this invocation only; no global or repository Git configuration was changed. The commit contains the 359 reviewed files and the worktree was clean immediately after commit creation. No remote was configured or contacted.

### Remaining security limitations and owner actions

1. The pattern scan is not a substitute for a dedicated secret-scanning engine. A dedicated scanner is unavailable locally; this limitation should be considered during review of the staged candidate set.
2. The owner must determine whether the ignored backend database credential or JWT signing secret is live, reused, or shared. Rotate the database credential if it may be live/exposed; rotate any shared/deployed JWT signing secret and invalidate affected sessions. No credentials were rotated or changed.
3. `validatePhase35Integration.js` and `validatePhase4AdminIntegration.js` were not run. Phase 3.5 has broad cleanup filters and needs run-scoped cleanup plus an isolated loopback test database before execution; Phase 4 also requires a database isolated from real/demo records.

**Phase 2G outcome:** No confirmed secret or real user-data exposure was identified in scanned candidate text. Specialized scanner limitations remain. The reviewed baseline commit is `172f1c4`; the real `.env` and generated/dependency directories were excluded.

## Phase 3A — local MongoDB verification and enforcement

### Target and configuration verification

- Verified the Windows `MongoDB` service is running and `127.0.0.1:27017` accepts connections. A read-only `admin` ping through the backend's Mongoose dependency returned `ok: 1` and the selected database name `gsrtc_tracker`. No collections or records were read or changed; no external database was contacted.
- Parsed `gsrtc-backend/.env` in memory with a value-suppressing check. It selects `USE_LOCAL_DB=true`; before remediation its `MONGODB_URI` was remote. Replaced only the value of that `MONGODB_URI` setting with the verified local URI. The write check confirmed all other parsed settings were preserved, including `JWT_SECRET`. The file remains ignored by Git.
- `.env.example` remains placeholder-only and local by default. Added `LOCAL_MONGODB_URI=mongodb://127.0.0.1:27017/gsrtc_tracker`; the JWT setting remains a replacement placeholder. No remote URI or credential was added to the template.
- Environment loading remains `dotenv.config()` in `src/server.js` before `connectDB()` is called. `MONGODB_URI` is used only by remote mode; `LOCAL_MONGODB_URI` is considered only in local mode. Database name is fixed to `gsrtc_tracker` and passed as the Mongoose `dbName` option.

### Changes made

- Added `src/config/dbConfig.js` to resolve local/remote selection. Local development defaults to loopback when no explicit mode is set. Local URIs are restricted to one host at `127.0.0.1:27017` and the exact database `gsrtc_tracker`; remote values, SRV URIs, multi-host URIs, alternate ports, and alternate database names are rejected for local mode.
- Updated `src/config/db.js` to use the resolver, emit target-safe startup messages, use `directConnection` locally, and fail clearly on local connection failure. It never retries or falls back to `MONGODB_URI` in local mode. Remote mode requires a valid MongoDB URI and rejects loopback endpoints.
- Updated `/api/v1/health` to report the same resolved database mode as startup.
- Added `src/config/dbConfig.test.js` and the `test:db-config` package script.
- Changed files: `gsrtc-backend/.env` (only `MONGODB_URI` value), `gsrtc-backend/.env.example`, `gsrtc-backend/package.json`, `gsrtc-backend/src/config/db.js`, `gsrtc-backend/src/config/dbConfig.js`, `gsrtc-backend/src/config/dbConfig.test.js`, `gsrtc-backend/src/server.js`, and this report.

### Verification

- Local MongoDB service: **running**; TCP reachability to `127.0.0.1:27017`: **passed**; read-only Mongoose ping selected `gsrtc_tracker`: **passed**.
- `npm.cmd run test:db-config`: **6/6 passed**. Covers local development default, explicit local mode despite a remote `MONGODB_URI`, local endpoint/database restrictions, conflicting flags, missing remote configuration, and simulated local connection failure with exactly one local connection attempt and no remote retry.
- `npm.cmd run test:payment-audit`: **16/16 passed**; synthetic fixtures and mocked connection metadata only.
- `npm.cmd run test:auth`: **14/14 passed**; mocked account lookup, no database/API access.
- `npm.cmd run test:phase8`: **4/4 passed**; unit-only, no provider/database access.
- `npm.cmd run test:payment-config`: **5/5 passed**; synthetic configuration and mocked fetch only.
- `node --check` passed for `src/config/db.js`, `src/config/dbConfig.js`, `src/config/dbConfig.test.js`, and `src/server.js`.
- `validatePhase35Integration.js` and `validatePhase4AdminIntegration.js` were not run. No payment service was contacted. Nothing was staged or committed for Phase 3A.

### Remaining limits

- Local mode cannot fall back to a remote host. A remote connection remains possible only when local mode is disabled or remote target is selected and a non-loopback `MONGODB_URI` is provided; that path was not invoked.
- The local `.env` no longer contains the former remote URI. If its old database credential was live, reused, or shared outside this machine, the owner should still rotate it at the appropriate service; this phase did not rotate secrets. The existing JWT secret was preserved unchanged.
- Database verification was limited to service status, loopback TCP, and a read-only ping; collection contents and production indexes were not inspected.

## Phase 3B � environment configuration security review

### Findings

- The ignored `gsrtc-backend/.env` remains ignored by the workspace rule `*.env`, and `git ls-files -- .env` returned no tracked path from the backend directory. Its contents were not displayed or copied during this review. The working tree's Phase 3A `.env` change is preserved.
- `.env.example` contains the following keys: `NODE_ENV`, `PORT`, `USE_LOCAL_DB`, `LOCAL_MONGODB_URI`, `JWT_SECRET`, and `JWT_EXPIRES_IN`. The MongoDB example points to loopback `127.0.0.1:27017` and database `gsrtc_tracker`; `JWT_SECRET` is a replacement placeholder. No credential value is present in the template.
- For local development, Mongo settings have safe defaults: `USE_LOCAL_DB` is selected by default outside production, and the URI defaults to `mongodb://127.0.0.1:27017/gsrtc_tracker`. `LOCAL_MONGODB_URI`, if supplied, is constrained to that single loopback host, port, and database. `MONGODB_URI` is ignored in local mode, and the local connector uses `directConnection`; connection failure reports a safe local target and does not retry against a remote URI.
- Missing/invalid local configuration and missing remote `MONGODB_URI` produce explicit `MongoConfigurationError` messages that do not include URI contents. A local connection failure is wrapped in a safe message; startup logs only the wrapper message. In production, remote access is still possible only when local mode is disabled or `MONGODB_TARGET=atlas` is selected and a non-loopback `MONGODB_URI` is supplied. This is an intentional remote configuration path, not an automatic local-to-remote fallback. It was not invoked in this review.
- `PORT` defaults to 5000, and `NODE_ENV` defaults to development for reporting/selection behavior. `JWT_SECRET` is not needed to resolve MongoDB or start the listener, but `getJwtSecret()` requires a strong configured value when an authenticated token is generated or verified. Missing/weak JWT configuration returns a safe error without echoing the value.
- `dotenv.config()` runs in `src/server.js` before `connectDB()` and before the server starts listening. Static imports execute before that call, so imported backend modules were checked for eager environment reads. The inspected `process.env` references are deferred to function calls/default parameters; no imported module was found resolving MongoDB or JWT configuration at module evaluation time.

### Safe verification run

- `git check-ignore -v -- .env`: **passed**, matched `*.env`.
- `git ls-files -- .env`: **empty**, confirming the backend `.env` is not tracked.
- `.env.example` key/value classification: **passed**; local endpoint and database are correct, and the only secret-named field is a placeholder.
- `npm.cmd run test:db-config`: **6/6 passed**; covers default local selection, local-over-remote precedence, endpoint constraints, invalid/conflicting configuration, missing remote URI, and no remote retry after simulated local connection failure.
- `npm.cmd run test:auth`: **14/14 passed**; mocked/unit checks, with no database or API access.
- `npm.cmd run test:payment-audit`: **16/16 passed**; synthetic fixtures and mocked connection metadata only.
- `npm.cmd run test:phase8`: **4/4 passed**; unit-only, no provider/database access.
- `npm.cmd run test:payment-config`: **5/5 passed**; synthetic values and mocked fetch only, no external request or database.
- `git diff --check`: **passed**; Git printed only line-ending normalization warnings for existing modified text files.
- No startup script, database-mutating integration script, Atlas endpoint, or payment provider was contacted. No application code, runtime configuration, environment value, or database record was changed in Phase 3B. Only this report was updated.

### Limitations and remaining state

- The tests validate configuration and failure behavior with isolated inputs/mocks. This review did not start a second backend process or perform a fresh MongoDB connection; Phase 3A's documented read-only service check/ping remains the latest live local database verification.
- Phase 3A implementation changes remain in the working tree and are unstaged; this phase did not stage or commit files. The Phase 3A update to the ignored local `.env` and the existing JWT secret were preserved.
- No Atlas or payment service was contacted. No remote fallback remains possible while local mode is selected; an explicitly configured remote production target remains supported by design.

**Phase 3B outcome:** The example configuration is placeholder-only and matches the backend's local database target. Missing configuration errors are safe, startup loads dotenv before resolving MongoDB, and local connection failure cannot fall back to a remote database. The safe test set passed; the limits above remain.

## Phase 4A - backend and authentication read-only audit

### Scope and checks

Reviewed the latest audit history, backend route mounts, authentication middleware/controllers, User/Conductor models, passenger booking and emergency-contact handlers, conductor trip/ticket handlers, Admin record handlers, request parsers, package dependencies, and available test scripts. No `.env` values were read. No external systems or database-mutating scripts were used. Existing Phase 3A working-tree changes were preserved.

### Actionable findings

1. **Medium - API accepts arbitrarily weak passenger passwords (confirmed).** `src/controllers/authController.js::register` (lines 9-46) checks only that `password` is truthy before bcrypt hashing at cost 10; it enforces no minimum or maximum length/strength. A caller can register an account with a trivial password and later authenticate with it. **Minimal fix:** enforce a documented password length policy server-side before hashing (including a byte-length bound compatible with bcrypt), and cover direct API requests that bypass frontend validation.

2. **Medium - authentication endpoints have no application-level throttling (confirmed in backend; deployment mitigation unverified).** `src/routes/authRoutes.js` exposes passenger registration/login and conductor/Admin login without a rate-limit middleware; `src/server.js` installs no limiter and the backend dependencies contain no rate-limiting package. Repeated password guesses and account probing are therefore not constrained by this app. A reverse proxy or gateway may provide controls, but that was outside this source audit. **Minimal fix:** apply per-IP and per-account throttling with safe retry responses to login endpoints; add registration abuse controls and verify any production gateway policy.

3. **Low - login responses reveal whether passenger/conductor accounts exist (confirmed).** `authController.js::login` returns `404` and "Account not found" when no passenger matches (around lines 100-106), while a known account with a wrong password gets `401` and "Incorrect password" (around lines 109-114). `conductorLogin` similarly returns a distinct `404` for an unknown employee ID (around lines 271-278) and a distinct missing-user-link response. This enables account/employee-ID enumeration. **Minimal fix:** return the same status and message for unknown identity and wrong password; keep detailed cause only in protected server logs.

4. **Low - several API handlers return raw exception messages (confirmed).** `authController.js` returns `error.message` in registration, login, current-user, profile, conductor/Admin login, and emergency-contact error paths (for example lines 76-80 and 149-153). Similar direct responses appear in `routeController.js`, `scheduleController.js`, and `busController.js` (identified by source search). Mongoose/driver errors can disclose collection/index/schema details or echo rejected input. **Minimal fix:** return stable generic 5xx messages to clients and retain sanitized diagnostic IDs/details in server-side logs. Preserve intentionally validated 4xx messages.

5. **Low, deployment-dependent - permissive CORS and no security-header middleware (confirmed in app; exploitability not established).** `src/server.js:28` uses bare `cors()`, which permits arbitrary origins, and no Helmet/security-header middleware is installed. This backend uses bearer authorization in the inspected routes, and CORS alone does not bypass those guards; no cookie-based auth flow was found. The actual production proxy/TLS/header policy was not available for review. **Minimal fix:** configure an explicit production origin allowlist and apply an appropriate security-header policy at the app or verified edge layer.

### Controls observed; no confirmed defect found in scope

- `verifyToken` rejects absent, malformed, expired/invalid tokens; JWT verification uses the configured validated secret, and `jsonwebtoken` enforces the signed token's `exp` claim. It reloads the user and rejects deleted, inactive, or role-changed accounts. JWT generation uses `JWT_EXPIRES_IN` or a seven-day default.
- Passenger registration hardcodes `role: 'USER'`; request bodies cannot choose an Admin or Conductor role there. Admin login queries only `role: 'ADMIN'`; conductor login verifies the linked User has the `CONDUCTOR` role and both records are active. `requireRole` is applied to passenger booking/user routes, conductor routes, and Admin route mounts.
- Passenger booking list/detail and payment operations scope lookups to `req.user.id`; emergency-contact update/delete include both contact ID and owner ID. No cross-user booking IDOR was evident in inspected handlers.
- Conductor trip lookup matches the authenticated conductor assignment (or the configured assigned bus) and checks conductor type/category before exposing manifests or issuing local tickets. Admin routes are mounted behind Admin authentication/role middleware.
- Query input inspected in Admin search is length-limited and regex-escaped; Admin writes use allowlisted fields and validators. The reviewed authentication queries use normalized scalar values rather than passing request objects as Mongo filters.
- Passwords are bcrypt-hashed before storage; no password hash is returned in the inspected auth responses. JWT configuration rejects missing, short, placeholder-prefixed, or repetitive secrets.

### Existing coverage and gaps

- Ran `npm.cmd run test:auth`: **14/14 passed**. These tests use mocked account lookup and cover JWT-secret rejection, token/account status and role behavior, DB lookup failure, conductor-role guard, local Admin bootstrap validation, and hidden password input. No live DB or API was contacted.
- Existing tests do not exercise registration/login HTTP responses, account enumeration, weak-password rejection, rate limits, raw API error response redaction, authorization across all route mounts, passenger booking ownership over HTTP, conductor schedule-assignment boundaries, or CORS/security headers. Database-backed Phase 3.5/Phase 4 and other integration scripts were not run because they can mutate database records; those scripts are not evidence for this audit.
- Static route/controller inspection was used for ownership and role checks. No live API fuzzing or deployment-proxy verification was performed.

### Recommended fix order

1. Add server-side password length/strength validation and focused registration tests.
2. Add login throttling/lockout controls and confirm the production gateway enforces them.
3. Make unknown-user and wrong-password responses indistinguishable for passenger and conductor login.
4. Replace raw exception messages in client responses with stable generic errors; review all controller catches consistently.
5. Set an explicit production CORS allowlist and verify security headers/TLS at the app or edge layer.
6. Add isolated route tests for Admin/Conductor access, passenger IDOR boundaries, token expiry/revocation, error redaction, and security headers without using the live database.

**Phase 4A outcome:** The audit identified four confirmed backend hardening defects and one deployment-dependent configuration concern. No source, environment, test, configuration, database, staging, or commit changes were made; this report update is the only file change for this phase.


## Phase 4B - passenger registration password policy

### Implementation

- Added `src/utils/registrationPasswordPolicy.js` with a minimum of 8 Unicode code points. It checks the supplied string as received; the policy does not trim, normalize, or otherwise transform the password.
- Updated `src/controllers/authController.js::register` to validate the password before account lookup, hashing, or persistence. Missing, empty, non-string, and too-short passwords receive the same `400` JSON response with `field: password` and a generic policy message. The request body is safely defaulted to an empty object when absent.
- Valid passwords continue through the existing bcrypt salt/hash path and normal registration response. No password value, hash, or token is emitted by the tests.
- Added mocked controller-level regression coverage in `src/controllers/registrationPassword.test.js` and the `test:registration-password` package script. Rejected cases assert that account lookup and both User/Profile creation are not called. The valid case checks HTTP-style status 201, persisted hash differs from the raw password, and bcrypt verifies the original password unchanged. Unicode code-point counting and preserved leading/trailing spaces are covered.

### Related flows and scope

- No password reset/change route was found in the backend route map. Passenger registration is the only runtime public account creation path inspected.
- The first-Admin bootstrap has a separate `validateAdminPassword` policy (14-72 UTF-8 bytes plus character-class rules) in `src/utils/adminBootstrap.js`; this change does not reuse or alter it. Integration scripts that create temporary test users are test fixtures, not production account flows, and were not run.
- This phase enforces the requested minimum only. It does not change login, existing stored passwords, Admin bootstrap rules, or hashing behavior.

### Verification

- First `npm.cmd run test:registration-password` attempt: **failed** because the test fixture marked a seven-character whitespace sample as eight characters. The implementation correctly rejected the sample; the fixture was corrected.
- Final `npm.cmd run test:registration-password`: **5/5 passed**, using mocked model persistence; no database or API server access. Includes missing, empty, too-short, and valid passwords, with rejected requests creating no account/profile records.
- `npm.cmd run test:auth`: **14/14 passed**; existing mocked authentication/bootstrap suite.
- `node --check` passed for `authController.js`, `registrationPassword.test.js`, and `registrationPasswordPolicy.js`. `git diff --check` passed; Git emitted only line-ending normalization warnings for modified text files.
- No database-mutating tests, integration scripts, Atlas/provider calls, or live API tests were run. The test uses the real bcrypt hashing/comparison code with mocked model persistence and a synthetic in-process JWT secret.

### Remaining authentication risks

- The Phase 4A findings for login throttling, account enumeration, raw exception messages, and production CORS/security headers remain unresolved and are not changed by this phase.
- The new tests exercise the registration controller directly rather than starting an HTTP server; route wiring was inspected and the existing `/api/v1/auth/register` route invokes this controller.
- Phase 3A changes remain preserved and unstaged. No source outside the files listed above, environment value, JWT secret, database record, or Git history was changed.

**Phase 4B outcome:** Passenger registration now rejects passwords shorter than 8 server-counted characters before any account lookup or write, while accepted passwords are passed unchanged to the existing hash flow. Focused and existing authentication tests passed.


## Phase 4C - login endpoint protection

### Implementation

- Added `src/middleware/loginRateLimit.js`, a bounded, in-memory fixed-window limiter. It is shared by every login route in `authRoutes`, so attempts through the same process and client IP are counted together regardless of route path. Defaults are 10 requests per 15 minutes per IP. `AUTH_LOGIN_RATE_LIMIT_WINDOW_MS` and `AUTH_LOGIN_RATE_LIMIT_MAX` configure the window and limit; values must be positive bounded integers or the safe defaults are used. No dependency was added because no rate-limiting package was already present.
- The limiter runs before each login controller and returns a generic `429` response with code `LOGIN_RATE_LIMITED` and a `Retry-After` header. It does not log or persist request bodies, passwords, identifiers, or tokens. Registration is not a login route and was not changed.
- The router is mounted under both `/api/v1/auth` and `/api/v1/conductor`. Passenger login is available at `/api/v1/auth/login` and the existing alias `/api/v1/conductor/login`. Conductor login is available at `/api/v1/auth/conductor/login` and `/api/v1/conductor/conductor/login`. Admin login is also limited at `/api/v1/auth/admin/login` and `/api/v1/conductor/admin/login`. The router uses the same limiter instance across each path and mount.
- Added `AUTH_LOGIN_RATE_LIMIT_WINDOW_MS=900000` and `AUTH_LOGIN_RATE_LIMIT_MAX=10` to `.env.example`; the ignored `.env` was not changed.
- Passenger and conductor credential failures now return the same public `401` status and `Invalid credentials.` message for unknown identities and wrong passwords. Inactive passenger/conductor accounts and conductor accounts with missing/incorrect role linkage also fail with the same public response. Missing identities execute a bcrypt comparison against a process-local dummy hash to reduce the main password-work timing difference. Successful login response fields, bcrypt verification, last-login updates, JWT signing, and role guards remain unchanged. Timing equivalence was not measured and is not claimed.

### Verification

- `npm.cmd run test:login-security`: **9/9 passed**. Covers defaults and bounded configuration overrides, 429 and `Retry-After`, window reset, IP isolation, shared path counters, limiter-before-controller order, passenger/conductor failure equivalence, successful passenger/conductor response compatibility, and actual router aliases using a loopback-only HTTP server with mocked model methods. The first run exposed a test fixture retaining the successful passenger mock; the fixture was reset before requests, after which the suite passed.
- `npm.cmd run test:auth`: **14/14 passed**; existing isolated authentication/bootstrap suite.
- `npm.cmd run test:registration-password`: **5/5 passed**; Phase 4B regression suite remains green.
- `node --check` passed for `src/middleware/loginRateLimit.js`, `src/controllers/authController.js`, `src/routes/authRoutes.js`, and `src/scripts/testLoginSecurity.js`. `git diff --check` passed; Git emitted line-ending normalization warnings only.
- No database, Atlas, payment provider, or external system was contacted. The HTTP test binds only to loopback and replaces model methods with in-memory mocks. No database-mutating integration scripts were run.

### Changed files and remaining limitations

- Phase 4C changes: `.env.example`, `package.json`, `src/controllers/authController.js`, `src/routes/authRoutes.js`, new `src/middleware/loginRateLimit.js`, new `src/scripts/testLoginSecurity.js`, and this report. Earlier Phase 3A and Phase 4B work was preserved; nothing was staged or committed.
- Rate limiting is per IP only, not per account. It uses process memory, so counters reset on process restart and are not shared across multiple backend instances. The map is capped at 10,000 tracked IPs; under high-cardinality distributed traffic older entries can be evicted. Distributed clients can also spread attempts across IPs.
- Express currently uses its default proxy trust behavior. Behind a reverse proxy, `req.ip` may represent the proxy address and rate limits may be shared by its users. Configure Express proxy trust only for known proxy hops and verify gateway limits in deployment; do not trust arbitrary forwarded headers.
- Limits count all login requests from an IP, including successful logins. Tune the configured window/limit for expected NAT/shared-network traffic. Invalid configuration values fall back to the safe defaults.
- Dummy-hash comparison reduces password-work differences for missing users, but database lookup paths and other runtime effects can still differ. No statistical timing test was performed.
- The Phase 4A concerns about raw exception responses and production CORS/security headers remain unresolved. Admin inactive-account responses were not changed; Admin login remains protected by the shared limiter and already uses the same status/message for unknown identity and incorrect password.

**Phase 4C outcome:** Passenger, conductor, and Admin login routes and their mounted aliases now share configurable per-IP rate limits. Passenger and conductor invalid-credential responses are indistinguishable at the public status/message level; successful authentication contracts are preserved. Focused and existing auth tests passed.

## Phase 4D - safe errors, CORS, and response headers

### Implementation

- Added `src/middleware/httpSecurity.js` for request IDs, safe unexpected-error responses, metadata-only server logging, and baseline security headers. Unexpected errors return HTTP 500 with `INTERNAL_SERVER_ERROR`, a generic public message, and `requestId`; `X-Request-ID` is also returned as a response header. Logs include only the request ID, a bounded static context label, and an allowlisted error type. Logger failures are swallowed. No exception message, stack, request body, credential, password, token, cookie, or payment field is logged.
- Applied the request-ID and header middleware before CORS/body parsing and installed the safe Express error handler last in `src/server.js`. Invalid JSON keeps a safe 400 response; oversized JSON keeps a safe 413 response. Known validation/business responses retain their existing statuses. Remaining `error.message` responses are limited to controller branches gated by an explicit expected 400 or 4xx status; unexpected internal catches use the generic 500 helper. Startup failure logging now records only a safe error type.
- CORS allows the observed local development origins: Passenger `http://localhost:5173` and `http://127.0.0.1:5173`; Admin `http://localhost:3000` and `http://127.0.0.1:3000`. The Admin Vite config currently uses port 3000. In production, only exact origins in comma-separated `CORS_ALLOWED_ORIGINS` are allowed; an empty or invalid list denies browser origins. Credentials are disabled and no wildcard is used. `X-Request-ID` is exposed to allowed browser origins. `.env.example` documents the variable with an empty placeholder; deployment must supply its real frontend origins outside source control.
- The installed backend dependencies do not include Helmet or another security-header middleware, and no local cached package was available. Added a small middleware using standard response headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `X-DNS-Prefetch-Control: off`, `X-Download-Options: noopen`, `X-Permitted-Cross-Domain-Policies: none`, and `X-XSS-Protection: 0`. CSP was not enabled because frontend script/style requirements and deployment hosting were not verified. HSTS remains a TLS/edge deployment decision and is not emitted by this app.
- Added `src/scripts/testHttpSecurity.js` and `test:http-security` to `package.json`. Tests use an ephemeral loopback HTTP server and synthetic errors/origins only.

### Verification

- `npm.cmd run test:http-security`: initial run **4/5 completed before a failing assertion** because Express's default 404 handler attached its own CSP header. The test was corrected to inspect a successful application route. Final run: **7/7 passed**, covering generic 500 redaction and request ID, global error handling, malformed-JSON status preservation, allowed/disallowed development origins, production allowlist/fail-closed behavior and no credentials, security headers/CSP choice, and safe/non-throwing logging.
- `npm.cmd run test:auth`: **14/14 passed**.
- `npm.cmd run test:registration-password`: **5/5 passed**.
- `npm.cmd run test:login-security`: **9/9 passed**.
- `node --check` passed for the Phase 4D middleware, server, HTTP security test, and touched controllers (`authController`, `routeController`, `busController`, `scheduleController`, `bookingController`, `conductorController`, `adminController`, `adminRecordsController`, and `paymentController`). `git diff --check` passed; Git printed only existing line-ending normalization warnings.
- No production build script is defined for this backend. No database, payment provider, Atlas, external service, or database-mutating integration script was used. The CORS/security tests exercise middleware in-process and do not verify a deployed proxy, TLS termination, or actual production origins.

### Deployment caveats and remaining limitations

- Before production deployment, set `CORS_ALLOWED_ORIGINS` to the exact deployed Passenger, Admin, and any browser-based Conductor origins. With no valid entries, cross-origin browser access is intentionally denied. This project has no separate Conductor frontend directory in the inspected workspace.
- `credentials: false` is deliberate for the current bearer-token API. If cookie-based authentication is introduced, review CORS and CSRF controls before enabling credentials.
- Confirm whether `X-Frame-Options: DENY` suits any embedding requirement. CSP was deferred pending a frontend asset review. Configure HSTS only at a verified HTTPS app/proxy boundary.
- Generic client errors carry a request ID for correlation; current logging intentionally omits exception messages and stack traces, so operators need protected diagnostic tooling if deeper server-side investigation is required.
- No application build was available, and no live runtime/deployment-origin verification was performed. This is not a production-readiness claim.

**Phase 4D outcome:** Unexpected internal exceptions now return a stable, request-correlated 500 response without exposing internal messages; local CORS is explicit and production CORS fails closed until configured; baseline response headers and isolated regression coverage are in place. Existing authentication, registration, and login-hardening suites passed.

## Phase 4E - backend regression audit and safe verification

### Regression matrix

| Area | Result | Evidence |
| --- | --- | --- |
| MongoDB environment resolution | PASS | `USE_LOCAL_DB`, `LOCAL_MONGODB_URI`, `MONGODB_URI`, and `MONGODB_TARGET` names match the resolver and template. `dotenv.config()` runs before CORS options, health checks, or `connectDB()` resolve environment-dependent configuration. Local selection ignores remote URI; connection failure does not retry remotely. `test:db-config` passed 6/6. |
| Authentication and role gates | PASS | Passenger, Admin, and Conductor login paths share the limiter in `authRoutes`, including the legacy `/api/v1/conductor` mount. Admin, Conductor, and Passenger protected route middleware remains in the inspected route modules/server mounts. `test:auth` passed 14/14; `test:login-security` passed 9/9. |
| Registration/password validation | PASS | Registration checks the server-side policy before lookup/write; accepted passwords retain hashing. `test:registration-password` passed 5/5 with mocked persistence. |
| Login throttling and public failure contracts | PASS | One process-shared, per-IP limiter runs before each login handler. Passenger/Conductor invalid-credential status/messages match; success response compatibility checks pass. Limiter remains in-memory and per-process. |
| Request IDs, unexpected errors, CORS, response headers | PASS | Middleware order is request ID, response headers, CORS, body parsers, routers, then the final error handler. Webhook raw-body capture remains in the JSON parser before payment routes. `test:http-security` passed 7/7, including malformed-JSON 400 preservation and fail-closed production CORS. |
| Booking, seat, bus, route, schedule, Admin, Conductor, payment, and webhook routes | PASS by static review | User/role middleware remains attached to protected operations; public availability/config and signed webhook paths remain intentionally public; payment operations require a Passenger token. Admin aliases are guarded before reuse of CRUD routers. Payment lifecycle/security suites passed as listed below. |
| Local unpaid booking | PASS for isolated behavior; real persistence unverified | `test:local-demo-bookings` passed 9/9 using an in-memory store. The test does not exercise real Mongoose sessions, unique indexes, or persisted concurrent seat conflicts. |
| Admin development port | CONSISTENT | `safarix admin site/vite.config.mjs` sets port 3000; Passenger config sets 5173. CORS and the Phase 4D report name these observed origins. The report retains 5174 only as the earlier requested/expected port that differs from current Admin configuration. |

### Tests run

All safe unit/config/security suites completed successfully: `test:db-config` 6/6, `test:auth` 14/14, `test:registration-password` 5/5, `test:login-security` 9/9, `test:http-security` 7/7, `test:phase8` 4/4, `test:phase9` 17/17, `test:local-demo-bookings` 9/9, `test:payment-config` 5/5, and `test:payment-audit` 16/16. Total: **92/92 checks passed across 10 commands; no failures in this phase**. Payment tests use synthetic fixtures and mocked fetch/provider/store; the Phase 9 HTTP server binds loopback and mocks the User lookup. No MongoDB or payment provider was contacted.

### Skipped tests and data boundary

- Skipped `test:integration`, `test:phase36`, `test:phase4`, `test:phase5`, `test:phase6`, `test:phase7`, and `test:concurrency`: these integration/concurrency scripts connect to MongoDB and create, delete, or update records. They require a disposable isolated scratch database and must not target `gsrtc_tracker`.
- Skipped `test:db`: it opens a connection to the configured local database; connectivity was not needed for this regression audit.
- Skipped `audit:payments:dry-run`: it is read-only but queries existing local booking/payment records, so it was not run against user data. It needs an explicitly approved local target, not a scratch database for writes.
- Did not run Admin bootstrap; it can create a persistent account. No production build script is defined for the backend.

### Change and safety review

- Reviewed the combined tracked and untracked backend candidates since the baseline. The only Git changes are the previously accumulated backend source, tests, `.env.example`, and audit report; no frontend files, dependency directories, build output, database dumps, or user-data exports appeared in the changed candidate paths. No staged paths were present.
- `git check-ignore -v gsrtc-backend/.env` confirmed the root `*.env` rule; Git does not track the backend `.env`. Its contents were not read in this phase. A value-suppressed scan of 22 changed/tracking-candidate files (excluding environment files, dependencies, and generated output) found no high-confidence private-key marker, credential-bearing MongoDB URI, live payment/cloud-key marker, or database-export marker. This pattern scan is not proof that all possible secrets are absent; synthetic credentials remain only in isolated test fixtures.
- `node --check` passed for all 20 changed JavaScript files, and `git diff --check` passed. No application source was changed during this audit; only this report was updated.

### Confirmed remaining risks and next action

- The existing local-demo gate is still only `LOCAL_DEMO_BOOKINGS_ENABLED === 'true'`; the feature does not itself reject production mode or a remote database target. A literal true in a production environment can expose the unpaid booking endpoint against that configured database. This is an existing pre-enable blocker already recorded in the earlier findings, not a regression introduced by Phases 3A or 4B-4D. The flag is absent from `.env.example`, so absence remains the documented disabled state.
- Mocked local-demo tests do not validate actual MongoDB transaction behavior, unique-index conflict handling, or retry races. No claim of real-database concurrency safety is made by this regression run.
- Production frontend origins, proxy trust/rate-limit behavior, TLS/HSTS, and CSP requirements remain deployment checks. Production CORS intentionally denies origins until exact values are configured.

**Highest-priority next action:** Before enabling local-demo booking anywhere, add and test a server-side gate that requires non-production mode and verified loopback `gsrtc_tracker` storage, then validate persistence and concurrent seat conflicts against a disposable scratch database.

**Phase 4E outcome:** The reviewed combined diff showed no test-confirmed regressions in Phases 3A or 4B-4D. All 92 isolated checks passed; database-mutating/live-data scripts were skipped. No code, environment value, database record, staging area, or commit was changed.

## Phase 4F - Local-demo booking gate and scratch MongoDB verification (2026-10-12)

### Changes
- `src/bookings/bookingCreationService.js` now rejects local-demo requests unless `NODE_ENV` is explicitly `development` or `test`, `LOCAL_DEMO_BOOKINGS_ENABLED=true`, any supplied local-mode selectors agree with local mode, and the active Mongoose connection is ready, direct, and reports host `127.0.0.1` and port `27017`. Development is restricted to `gsrtc_tracker`; test mode is restricted to a randomly named `gsrtc_tracker_phase4f_scratch_<12 hex>` database. This checks the live resolved Mongoose connection metadata rather than trusting a separate URI string. Production, unknown environment, disconnected/ambiguous connection, remote host, alternate port, and non-direct connection fail closed. The gate is applied only to local-demo creation; normal paid booking flow does not use it.
- Idempotent replay handling now checks expiration before requiring child booking-seat records. This handles the Mongo TTL monitor having already removed an expired hold row and returns the expired-hold response instead of treating the retry as an in-progress request.
- `.env.example` documents `LOCAL_DEMO_BOOKINGS_ENABLED=false`.
- Added `test:local-demo-mongo` and `src/scripts/testLocalDemoBookingMongoIntegration.js`, an isolated real-Mongo exercise that uses only a generated scratch database on loopback. The test verifies the database target and confirms the scratch name did not already exist before creating indexes or records. Cleanup removes only IDs/PNRs generated by that run and checks that those test-owned documents are gone. It does not drop the database or indexes.
- Expanded `src/scripts/testLocalDemoBookings.js` with fail-closed gate cases and an unchanged paid-booking hold-flow regression case.

### Verification
- Local MongoDB service was observed running and `127.0.0.1:27017` was reachable. Mongoose connection metadata on the integration path was verified as loopback, port 27017, direct connection. No connection to `gsrtc_tracker` was made by Phase 4F tests; no Atlas or payment provider was contacted.
- `npm run test:local-demo-bookings`: 12/12 passed.
- `npm run test:local-demo-mongo`: 14/14 passed on `gsrtc_tracker_phase4f_scratch_8cd892013a4c`. Earlier complete scratch runs also passed and cleaned their run-owned records: `gsrtc_tracker_phase4f_scratch_5391a3432d9b` (12/12, before expanded assertions) and `gsrtc_tracker_phase4f_scratch_443e046ae9f3` (14/14). These databases are disposable scratch databases and were not dropped; the test-owned records were cleaned and empty collections/indexes may remain.
- Safe regression suite, using mocks/isolated fixtures and no configured application database: `test:db-config` 6/6; `test:auth` 14/14; `test:registration-password` 5/5; `test:login-security` 9/9; `test:http-security` 7/7; `test:phase8` 4/4; `test:phase9` 17/17; `test:local-demo-bookings` 12/12; `test:payment-config` 5/5; `test:payment-audit` 16/16. Total: 95/95 across 10 scripts. `test:phase8` is a local scaffold unit suite; `test:phase9` uses mock/local fixtures and does not call a provider.
- Separate real Mongo scratch integration: 14/14. Combined count: 109 passing assertions/checks across 11 test commands. One intermediate `test:local-demo-bookings` attempt failed because a paid-flow test fixture did not inject its fixed clock; the fixture was corrected and the final full run passed 12/12. No application behavior change was needed for that fixture issue.
- Final checks: `node --check` on the changed booking service and local-demo test scripts passed; `package.json` parsed; `git diff --check` passed; `git check-ignore` confirmed `gsrtc-backend/.env` remains ignored; staged path list was empty. The audit’s working tree remains unstaged.

### Persistence and concurrency evidence
The final scratch run used `gsrtc_tracker_phase4f_scratch_8cd892013a4c`. It passed assertions for persisted booking fields and unpaid status, no ticket/payment success, idempotent same-key replay, expired-hold replay after simulating TTL row removal, subsequent seat reuse, authentication and ownership checks, and cleanup of this run’s records. Two synchronized attempts for the same seat produced one successful booking and one conflict under the scratch database’s unique seat index; the losing operation left no duplicate booking/seat allocation. The test exercises the real Express route and Mongoose models. Concurrency rollback here is compensating cleanup backed by the unique index, not a replica-set transaction guarantee.

### Tests intentionally skipped and limits
- Existing broad integration scripts that write/delete configured database records were not run: `test:integration` (Phase 3.5), `test:phase36`, `test:phase4`, `test:phase5`, `test:phase6`, `test:phase7`, and `test:concurrency`. `test:db` was also omitted because it resolves the configured app database. Admin bootstrap/account-creation checks and `audit:payments:dry-run` were omitted because they touch existing local account/data state or inspect user records. No test was run against `gsrtc_tracker`.
- The expired-hold integration assertion sets an expired timestamp and removes only its own seat-hold row to model TTL monitor cleanup; it does not wait for the real Mongo TTL monitor interval. The scratch test does not simulate production deployment, multi-instance behavior, or replica-set transactions.
- Local-demo remains disabled by default. To use it in a local development environment, the owner must explicitly set `LOCAL_DEMO_BOOKINGS_ENABLED=true`; the runtime gate still requires the verified direct loopback Mongo connection and expected database. The feature is unavailable in production regardless of the flag.
- Previous audit statements that the local-demo flag was absent from `.env.example` are superseded by this section. Prior phase findings remain historical unless explicitly addressed here.
- No `.env`, JWT secret, business/payment flow, existing database record, or staging state was changed. No files were staged or committed.

## Phase 5A - Payment system audit (2026-10-12)

Read-only payment flow audit is recorded in `docs/payment-diagnosis-report.md`. Current payment code remains unchanged. Confirmed findings: (1) Medium, Passenger cannot retry a failed payment for the existing pending booking/active hold: a failed attempt blocks order creation, and the Passenger action creates another booking that conflicts with the held seats. (2) Medium, Passenger summary labels a browser-only illustrative GST/convenience total as payable while backend booking/order amount is server `baseFare * seats`. (3) Low, simultaneous duplicate webhooks may process concurrently because RECEIVED/RETRY records are not atomically claimed; no incorrect confirmation/ticket was demonstrated. Razorpay sandbox config is absent by presence-only check and the adapter fails closed; `.env.example` omits optional payment variable names. This is configuration absence, not a provider-gate defect.

Flow review confirmed checkout HMAC, webhook raw-body signature, provider capture/amount/order/INR checks, owner checks, expired-hold review, and ticket issuance only after booking confirmation. Admin payment page is read-only. Successful provider/webhook behavior outside mocks, real Mongo payment persistence/races/indexes, proxy raw-body delivery, and actual refund handling remain unverified. No `.env` values were printed; no provider/database calls occurred.

Safe tests run: `test:phase8` 4/4, `test:phase9` 17/17, `test:payment-config` 5/5, `test:payment-audit` 16/16; total 42/42 mock/fixture checks, no database/provider access. Highest-priority next step: implement an owner-scoped retry path for the existing pending booking and active hold after a failed attempt, with repeated/late-capture tests before any sandbox checkout.

## Phase 5B - Payment retry for an existing booking (2026-10-12)

Added an owner- and Passenger-authenticated `POST /api/v1/payments/bookings/:bookingId/retry` flow. It accepts only an owned PENDING booking with a valid active seat hold and a known existing order. It recalculates/compares the amount from the schedule and booking, requires INR and a consistent Razorpay attempt, and conditionally resets FAILED -> PENDING while reusing the original provider order. Concurrent/repeated retry calls return one order. Passenger `Payment.jsx` now retains the created booking after failure/dismissal and calls the retry route rather than creating a second booking. Capture/signature/webhook/ticket safeguards are unchanged; a verified late capture can confirm once, while a distinct second payment ID is rejected without issuing another ticket.

Verification: Phase 8 4/4; Phase 9 25/25; payment config 5/5; payment reconciliation 16/16; local-demo bookings 12/12; auth 14/14; registration password 5/5; login security 9/9; DB config 6/6. Total 96/96 backend checks across nine scripts. Passenger production build and changed-backend JS syntax checks passed. Tests use mocks/isolated fixtures; no database/provider access or real payment occurred. No files staged or committed.

Remaining: provider/browser and Mongo persistence retry are unverified; no refund path exists if a second distinct payment capture occurs; fare labels and concurrent webhook event claiming remain as reported in Phase 5A. See `docs/payment-diagnosis-report.md` for detailed evidence and scope.

## Phase 5C - Passenger fare aligned with server pricing (2026-10-12)

Resolved the Phase 5A fare-display finding. Backend `Schedule.baseFare * seat count`, rounded to paise, is now the single source of truth via `src/bookings/bookingPricing.js`; booking persistence and INR payment-order minor units share that helper. Added authenticated `POST /api/v1/bookings/quote` returning the server total. Passenger Booking Summary displays the quote and no longer adds illustrative GST/convenience fees. Payment uses the persisted booking total and refuses to open checkout if the initial or retry order amount/currency differs.

Tests: backend 104/104 across pricing 7/7, Phase 8 4/4, Phase 9 26/26, payment config 5/5, payment audit 16/16, local-demo booking 12/12, auth 14/14, registration password 5/5, login security 9/9, and database config 6/6. Passenger pricing tests 5/5; Passenger production build passed after a sandbox esbuild spawn permission retry. `node --check` and `git diff --check` passed. Mocks/isolated fixtures only; no provider or database calls/writes.

No fees beyond schedule base fare are currently defined in backend business rules. A quote may become stale if the schedule fare changes before booking creation; the Payment screen replaces it with the saved booking amount. Real Mongo/payment provider behavior remains unverified. See payment diagnosis report for remaining retry, capture, webhook, and refund limitations. No environment, database, staging, or commit state was changed.

## Phase 5D - Payment webhook concurrency safety (2026-10-12)

### Finding addressed and code changes
The Phase 5A finding was confirmed: the unique webhook event ID prevented later sequential duplicates but did not claim a nonterminal event atomically, so simultaneous deliveries could both execute. Payment capture handling also used a read-before-write comparison for `providerPaymentId`, allowing different captured IDs to race.

- `src/models/PaymentWebhookEvent.js` adds a persisted PROCESSING state, processing token, processing start timestamp, and attempt count. `src/payments/mongoosePaymentStore.js` atomically claims RECEIVED/RETRY events and reclaims PROCESSING events after a five-minute lease; token-scoped terminal/retry writes prevent an expired worker from updating a newer owner's event claim. Active duplicate delivery returns 503; completed/ignored duplicates return the existing successful duplicate acknowledgement.
- `src/payments/paymentLifecycleService.js` uses that claim before processing. It keeps raw webhook signature validation first, and preserves 502 when provider lookup fails so a provider retry can resume a RETRY event. A stopped worker can be recovered after its lease expires.
- Captured payment IDs are conditionally claimed on `PaymentAttempt`. A distinct valid capture is persisted as a separate captured payment and moves the attempt to `REVIEW` with `MULTIPLE_CAPTURED_PAYMENTS_REQUIRES_RECONCILIATION`. Fenced final updates cannot overwrite that reconciliation state. Payment/ticket upserts handle unique-key races by returning the existing matching record; booking confirmation remains conditional and ticket number remains stable per booking.
- `src/controllers/paymentController.js` maps the active-claim 503 to a safe public retry message. `src/scripts/testPhase9PaymentLifecycle.js` covers duplicates, active concurrency, stale-lease recovery, transient retry, signature rejection, and conflicting capture IDs.

### Verification and limits
The updated Phase 9 lifecycle suite passed 31/31. Related isolated regression scripts passed: Phase 8 4/4, booking pricing 7/7, local-demo booking 12/12, authentication 14/14, registration password 5/5, login security 9/9, Razorpay config 5/5, and payment audit 16/16. Total was **103/103 checks across nine scripts**. All provider interactions were mocked and booking/payment fixtures were in memory; no local MongoDB, scratch DB, Razorpay, or other external service was used. Thus atomic behavior is implemented through Mongoose conditional updates and model-declared unique indexes, but real persistence, deployed index presence, and MongoDB concurrency remain unverified. No test touched `gsrtc_tracker`.

The PowerShell `npm.ps1` execution policy blocked `npm run` invocation. The corresponding Node script entrypoints were run directly and passed. No database record, `.env`, credential, staging area, or commit changed. A second real captured payment is recorded and flagged for manual reconciliation; no automatic refund flow exists. Multi-instance provider behavior and operational reconciliation remain deployment/operations risks. See `docs/payment-diagnosis-report.md` for the detailed state flow and test scope.

## Phase 5E - Webhook idempotency verified on disposable local MongoDB (2026-10-12)

### Isolation and database evidence
The local MongoDB Windows service was Running and `127.0.0.1:27017` was reachable. Without printing environment values or the resolved URI, the runtime config guard confirmed application mode LOCAL with intended target `127.0.0.1:27017/gsrtc_tracker`. The new integration runner separately connected direct to loopback, checked active connection host/port and scratch database name, and confirmed the randomly generated scratch database was absent before writes. It stopped on any remote, non-loopback, wrong-database, or pre-existing scratch target.

Scratch database: **`gsrtc_payment_webhook_37dd9d2b1b5c`**. Unique model indexes were created and checked only there: webhook event `{provider,eventId}`; payment attempt `{bookingId}`, `{idempotencyKey}`, partial unique `{providerOrderId}` and `{providerPaymentId}`; payment `{transactionId}`; ticket `{ticketNumber}`; and seat `{scheduleId,seatNumber}`. Test-owned synthetic documents were cleaned by IDs collected from generated records; cleanup verified those IDs were absent. The empty scratch database and indexes were retained. `gsrtc_tracker` was not connected to for test writes, read, or cleanup. No `.env` value was printed or changed.

### Test results
New `src/scripts/testPaymentWebhookMongoIntegration.js` and package command `test:payment-webhook-mongo` passed **12/12** checks against real local MongoDB and the actual Mongoose store. It verified sequential/repeated duplicate handling, one owner under simultaneous delivery with 503 for the competing worker, one persisted confirmation/payment/ticket, RETRY reclaim, stale lease recovery after disconnect/reconnect and reloading the event document, second capture persisted and marked for reconciliation without replacing the original ID or creating another ticket, and concurrent duplicate-key payment/ticket upserts resolving to one record.

The related isolated suites passed **103/103**: Phase 9 31/31; Phase 8 4/4; booking pricing 7/7; local-demo booking 12/12; authentication 14/14; registration password 5/5; login security 9/9; payment configuration 5/5; payment reconciliation audit 16/16. Total: **115/115 checks** including MongoDB integration. All provider calls were mocked. No Razorpay or other external service was contacted. The PowerShell `npm.ps1` execution policy prevented `npm run`; tests were executed by their equivalent Node entrypoints. No test failed or was skipped in this run.

Persistence verification covers the local standalone MongoDB instance only. It does not verify production index deployment, replica-set transactions, production multi-instance/provider timing, real Razorpay delivery, or refunds. Distinct captures remain flagged for manual reconciliation; no automatic refund is performed. No records outside this new scratch database were changed; nothing was staged or committed.

## Phase 5F - Payment readiness review (2026-10-12)

### Verified behavior and remaining code gaps
Backend pricing remains schedule fare multiplied by seat count and rounded to paise; the Passenger quote is advisory and booking creation recalculates the fare. Initial payment order and retry validate current schedule fare against the persisted booking total and payment-attempt INR minor amount, and require an active booking hold and held seats. A schedule fare change between quote and booking creation is reflected in the created booking; a change after booking/hold creation but before order or retry safely returns `BOOKING_FARE_MISMATCH` and creates no mismatched order. Whether the fare should be locked at hold creation or refreshed/rebooked is an owner/product decision.

Capture validation checks provider status, order ID, amount, attempt currency, and payment ID. Normal paid confirmation is conditional and ticket creation uses the stable booking ticket number. Late capture after expired/unclaimed seats remains REVIEW with no ticket. A capture can resume a same-booking seat claim after interruption. Duplicate event processing, persisted lease recovery, unique indexes, duplicate-key upserts, and multiple capture handling passed the Phase 5E scratch MongoDB integration.

Two confirmed code-level readiness gaps were identified. First, `processCapturedPayment` does not explicitly verify `Booking.totalAmount` equals `PaymentAttempt.amountMinor / 100` before ticket creation. Current booking creation sets this server-side, and no normal booking-total update route was found, so the reachable source of mismatch is unverified; nevertheless, corrupted/legacy/out-of-band inconsistency could charge one amount and issue a ticket reflecting another. Second, `handleWebhook` performs a redundant second event insert after claiming the event (payment lifecycle lines 242-249). With the unique index it incurs an ignored duplicate-key exception on every new webhook; without the index it can create a second row and fail token-fenced completion. The scratch test passed because the required unique index was present. Both require focused fixes/tests before test-mode readiness.

### Decisions and configuration
- **Fare-lock policy needed:** guarantee fare at the initial seat hold, or reject/rebook/refresh after schedule fare changes. No fee or fare policy was invented.
- **Double-capture policy needed:** automatic refund or manual reconciliation, authorized operator/approval, and customer/accounting handling. The current code records the second captured transaction and marks REVIEW; it does not refund.
- A value-only presence check found `RAZORPAY_MODE`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` missing from local configuration. Code requires exact Test mode, a `rzp_test_` alphanumeric key ID, and nonempty key/webhook secrets. `.env.example` contains no credentials. Owner must configure real test-only values locally before testing; none were added or exposed.

### Tests and prioritized readiness
Phase 5F ran Phase 9 lifecycle/webhooks 31/31, Phase 8 scaffold 4/4, backend pricing 7/7, Razorpay config 5/5, payment audit 16/16, and Passenger pricing readers 5/5: **68/68 passed** across six isolated commands. The Phase 5E real local MongoDB scratch test previously passed 12/12 and cleaned only its run-owned records; no database was touched in this review. All Phase 5F provider interactions were mocked; no sandbox verification is claimed.

Priority checklist: (1) enforce booking-total/attempt-amount equality before confirmation/ticket and remove redundant event insertion, with targeted regressions; (2) get owner fare-lock and refund/reconciliation decisions; (3) only then configure test-mode secrets in ignored local `.env` and test provider callbacks with explicit test credentials. No production payment readiness is claimed. No `.env` values, database records, staging, or commit state changed; only the two requested reports were updated.

## Phase 5G - Focused payment hardening (2026-10-12)

### Implementation
`src/payments/paymentLifecycleService.js` now compares the persisted booking total in rupees, converted to integer paise, against the captured payment attempt amount and requires INR before seat claim, booking confirmation, or ticket issuance. Invalid or mismatched pricing is safely quarantined as attempt status `REVIEW` with code `BOOKING_PAYMENT_AMOUNT_MISMATCH`; the booking/payment amounts are not rewritten and no ticket is created. Existing capture recording, retry, duplicate, late-capture, and expired-hold flows remain otherwise intact.

Removed the redundant second webhook-event insert after a successful atomic lease claim. Initial create/duplicate handling and claim semantics remain unchanged. The Phase 9 lifecycle tests assert only one event-create call on normal processing and no duplicate payment/ticket side effects after duplicate delivery. Added a mismatch regression asserting pending booking, unchanged persisted amount, retained capture, review outcome, held seat, and no ticket.

### Verification
Seven isolated commands passed **81/81 checks**: Phase 9 lifecycle/webhook **32/32**, disposable Mongo webhook integration **12/12**, Phase 8 signature/config **4/4**, backend pricing **7/7**, payment configuration **5/5**, payment audit **16/16**, and Passenger pricing **5/5**. `node --check` passed on both changed JavaScript files; `git diff --check` passed. The integration used fresh scratch DB `gsrtc_payment_webhook_e83d6cfc83ef` on local `127.0.0.1:27017`; it was verified absent before writes. Unique indexes, duplicate delivery/concurrency, retry and stale-lease recovery, second-capture review, and duplicate-key upserts passed. Cleanup removed and verified absence of only run-created records. `gsrtc_tracker` was not read or written. No external provider was contacted; no tests failed or were skipped.

### Limitations and remaining decisions
No real Razorpay or production verification was performed. Fare locking across schedule changes and the operational refund/reconciliation policy for multiple captures still require owner decisions. Local Razorpay test configuration is absent. The working tree already contained broad uncommitted work; this phase preserved it and did not stage or commit anything.

## Phase 6 - Local bus tracking discovery and implementation (2026-10-12)

### Existing architecture and confirmed gaps
The original Passenger `/local-bus` catalogue uses `LOCAL_BUSES`/`LOCAL_ROUTES` fixtures and advances stop/ETA state in browser `localStorage`; `/bus/:id/track` and Admin `LiveTracking` also use simulations. The backend already had `TrackingSession` and `BusLocation` schemas, and conductor trip start/completion created/closed a session linked to assigned `Bus` and `Schedule`, but no API read or wrote location records. The conductor dashboard disclosed that location was unavailable. The browser-only local conductor demo login does not issue a backend JWT, while assigned-trip/ticket operations already call protected backend endpoints.

### Implemented behavior and changed files
- Added `POST /api/v1/conductor/trips/:id/location`, behind the existing `verifyToken` and `requireRole('CONDUCTOR')` router middleware. It resolves the active conductor through the authenticated user, then reuses the assigned-schedule rules. Only a RUNNING assigned schedule with that conductor's ACTIVE `TrackingSession` accepts coordinates. The request has latitude/longitude only; the server derives Bus/Schedule/Session IDs and timestamp, so a client bus ID cannot redirect a write.
- Added strict numeric/range validation (`-90..90` latitude, `-180..180` longitude) in the service and Mongoose schema. Added a `{scheduleId,timestamp}` index for latest-location lookup.
- Added public `GET /api/v1/tracking/local-buses`, returning RUNNING LOCAL schedules with bus/route identity and latest associated coordinates. Each result reports `CURRENT`, `STALE` (older than two minutes or implausibly future-dated), or `UNAVAILABLE`. Stale last coordinates remain labeled stale; absent or mismatched bus/schedule records return no coordinate.
- The Local Conductor dashboard now offers an explicit “Share current location” action using browser geolocation while its assigned trip is running. Permission/device errors are surfaced. Passenger Local Bus Details polls snapshots every 15 seconds and displays current/stale coordinates; when no matching backend location exists, it clearly labels stop/ETA values as simulated. The existing mock route cards, general Intercity tracking view, and Admin map remain simulations; there is no configured map provider or key.
- Backend changes: `src/controllers/conductorController.js`, `src/controllers/trackingController.js`, `src/controllers/trackingController.test.js`, `src/models/BusLocation.js`, `src/routes/conductorRoutes.js`, `src/routes/trackingRoutes.js`, `src/server.js`, `src/tracking/trackingService.js`, `src/tracking/trackingService.test.js`, `package.json`.
- Passenger changes: `src/pages/LocalBusDetails.jsx`, `src/pages/LocalConductorDashboard.jsx`, `src/utils/conductorApi.js`, `src/utils/trackingApi.js`, `src/utils/trackingApi.test.js`, `package.json`.
- Report change: this file.

### Tests and checks
Isolated scripts passed **52/52 checks across five test commands**: tracking service 17/17; tracking API handlers 4/4; authentication regressions 14/14; local-demo booking regressions 12/12; Passenger tracking reader 5/5. Backend and Passenger JavaScript `node --check` checks passed. `npm.cmd run build` in `gsrtc-tracker` passed. `git diff --check` passed (Git emitted existing LF/CRLF normalization warnings only). No test used the configured application DB; `gsrtc_tracker` was not read or modified. No external service, map provider, or real GPS device was contacted.

### Verification limits and remaining blockers
The API/service and Passenger data-selection contracts are verified with mocks, not live Mongo persistence or an interactive browser session. No local conductor account, assigned local schedule, tracking session, or browser geolocation permission/device was exercised. End-to-end use requires a backend-authenticated active Conductor, a correctly assigned LOCAL schedule started as RUNNING, and browser location permission. The browser-only local demo conductor fixtures have no backend token and therefore cannot use this protected write endpoint; use ordinary backend authentication or define a safe server-side demo identity flow separately. Passenger snapshots match the existing static local fixture by bus number; where a stored backend bus does not share that number, the detail page correctly remains unavailable/simulated. Coordinates are shown as text because no map provider is configured. No real-device/live GPS verification is claimed, and no files were staged or committed.

## Phase 7 - Passenger, Admin, and Conductor integration audit (2026-10-12)

### Confirmed gaps and fixes
- **Passenger/Conductor role boundary:** the local conductor login path accepted any successful backend conductor response, including an INTERCITY conductor, and treated it as local. In addition, browser demo sign-in could leave an older `gsrtc_conductor_token` in storage, which the API client would then attach to protected `/conductor/*` calls. `gsrtc-tracker/src/utils/localConductorAuth.js` now accepts backend sessions on this path only when `conductorType` is `LOCAL`; both demo and backend-local sign-in clear the competing intercity token and identity before setting local session state. Regression cases prove intercity rejection, stale-token replacement, and that a browser-only demo has no bearer token for protected conductor endpoints. Ordinary backend conductor login still routes LOCAL and INTERCITY accounts by the server-returned type.
- **Admin staff filtering:** `listAdminRecords` destructured its options but later referenced the now-undefined `options` identifier. A filtered staff request therefore threw a `ReferenceError` instead of calling `/admin/staff?type=...`. It now retains the options object; focused tests cover typed conductor results and the existing combined driver/conductor fallback.
- **Admin local origin/port mismatch:** the Admin Vite server and development CORS list used port 3000, inconsistent with the workspace's requested Admin URL on 5174. Admin now binds to port 5174 with `strictPort: true`; backend development CORS allows `localhost` and `127.0.0.1` on 5174 and no longer allows the obsolete 3000 origin. The HTTP security regression verifies Passenger 5173 and Admin 5174 are allowed, and that 3000 and an unknown origin are rejected. Both frontends retain the default API base `http://localhost:5000/api/v1`; production origins remain controlled by `CORS_ALLOWED_ORIGINS`.

### Contract review and simulated behavior
Admin API-backed routes, buses, schedules, users, staff, bookings, and payments were checked against the backend `/api/v1/admin/*` route shapes and the shared Admin token client. Supported CRUD/list screens use the expected `data`/`pagination` contract; unsupported product actions such as refunds remain read-only or undisclosed as supported capabilities. Passenger booking and payment use the current quote, booking, retry, verification, and owner-scoped detail endpoints; no payment lifecycle code changed in this phase. Conductor location updates use the authenticated assigned-trip path and server-resolved schedule/bus/session; Passenger snapshots are selected by bus number and explicitly label stale/unavailable values. Local tracking writes still require an actual backend-authenticated LOCAL Conductor, assigned RUNNING LOCAL schedule, active tracking session, and browser geolocation permission.

The Passenger local bus catalogue/ETA, Passenger intercity tracking, and Admin fleet map remain simulations. Tracking coordinates are rendered as text; no map provider/API key or live GPS hardware is configured. A browser-only demo conductor cannot write to the protected backend tracking endpoint by design. No full browser E2E, account provisioning, or runtime service/API verification was performed.

### Tests, builds, and safety scope
Safe tests passed **155/155 checks**: backend auth 14, registration password 5, login security 9, DB config 6, booking pricing 7, local-demo booking 12, payment lifecycle 32, payment scaffold/signature 4, payment config 5, payment audit 16, HTTP security/CORS 7, and tracking service/controller 21 (138 total); Passenger conductor auth/demo 5, pricing 5, and tracking API 5 (15 total); Admin staff API contracts 2. No database-mutating integration scripts ran, the `gsrtc_tracker` database was untouched, and no payment provider or other external service was contacted.

Passenger and Admin production builds passed. Admin build emitted existing Vite `__dirname` and large-chunk warnings. Syntax checks passed for changed JavaScript modules and tests; `git diff --check` passed with existing line-ending normalization warnings. An initial `node --test` attempt could not spawn its child process (`EPERM` on this Windows environment); invoking the same test file directly via the added Admin npm script passed both checks. A separate Vite `resolveConfig` port probe also hit the environment's `spawn EPERM`; the checked-in Vite config specifies 5174/strictPort, the production build passed, and backend HTTP CORS tests verified the 5174 origin. No test failed assertions or was skipped in the final run.

The existing working tree contains extensive uncommitted changes from earlier phases; this audit preserved them. This phase changed `gsrtc-tracker/src/utils/localConductorAuth.js`, `gsrtc-tracker/src/utils/localConductorDemoGate.test.js`, `safarix admin site/src/utils/adminApi.js`, `safarix admin site/src/utils/adminApi.test.js`, `safarix admin site/package.json`, `safarix admin site/vite.config.mjs`, `gsrtc-backend/src/middleware/httpSecurity.js`, `gsrtc-backend/src/scripts/testHttpSecurity.js`, and this report. No `.env` was read or changed; nothing was staged, committed, or discarded.

**Highest-priority next step:** verify the tracking journey with a real backend-authenticated LOCAL Conductor assigned to a running local schedule, then confirm its location appears in the Passenger page; current tests validate this contract with isolated mocks, not live Mongo/browser GPS.

## Phase 8 - Full integration and regression verification (2026-10-12)

### Configuration and integration contracts
Source configuration agrees on the requested local defaults: Passenger Vite `5173`; Admin Vite `5174` with `strictPort`; backend `PORT` defaults to `5000`; both frontend API clients default to `http://localhost:5000/api/v1`. `VITE_API_BASE_URL` and backend `PORT` remain deployment overrides. Development CORS permits `localhost` and `127.0.0.1` for Passenger 5173 and Admin 5174; the loopback HTTP test confirms the Admin 5174 origin and rejects the obsolete 3000 origin and an unknown origin. Production CORS still needs explicit `CORS_ALLOWED_ORIGINS`. No long-running application server was started and no `.env` values were inspected; these are code/configuration checks plus ephemeral test-server HTTP checks, not verification of live app URLs.

### Commands and results
Backend commands passed serially: `npm.cmd run test:auth` 14/14; `test:registration-password` 5/5; `test:login-security` 9/9; `test:db-config` 6/6; `test:booking-pricing` 7/7; `test:local-demo-bookings` 12/12; `test:phase9` 32/32; `test:phase8` 4/4; `test:payment-config` 5/5; `test:payment-audit` 16/16; `test:http-security` 7/7; `test:tracking` 21/21; and `test:tracking-mongo` 4/4. Total serial backend assertions: **142/142**.

Two additional isolated MongoDB integration commands passed: `npm.cmd run test:payment-webhook-mongo` 12/12 and `npm.cmd run test:local-demo-mongo` 14/14. These use their own run-unique database names and clean only run-created documents. Together with the serial suite, the consolidated backend pass was **168/168 distinct assertions**. The tracking Mongo suite was also run once before the serial pass and passed 4/4 again, so there were **172/172 backend assertion executions** including that repeat.

Passenger commands passed: `node src/utils/localConductorDemoGate.test.js` 5/5, `npm.cmd run test:pricing` 5/5, and `npm.cmd run test:tracking` 5/5 (**15/15**). Admin `npm.cmd run test:api-contract` passed **2/2**. Both `npm.cmd run build` commands passed for Passenger and Admin. Backend has no production build script. JavaScript syntax checks passed for **50** changed `.js`/`.mjs` files; `git diff --check` passed. No assertions failed. Suites were run serially per app where possible; integration suites used separate processes/databases and did not share fixtures.

Across all three applications, **185 distinct assertions passed** (backend 168, Passenger 15, Admin 2), or **189 passing executions** when counting the repeated tracking Mongo run. Build results: Passenger PASS, Admin PASS. Admin emits existing Vite `__dirname` and large-chunk warnings. Its direct config-resolution probe was blocked by Windows `spawn EPERM`; the configured port was inspected in `vite.config.mjs`, the build succeeded, and CORS for 5174 was tested over loopback.

### Tracking persistence scope and scratch cleanup
MongoDB service was Running and loopback `127.0.0.1:27017` was reachable. No authenticated backend LOCAL Conductor, active schedule, or tracking session was available, so no credentials/accounts or main-database fixtures were invented. Existing mock tests cover role/assignment/session rejection. The new `src/scripts/testTrackingMongoIntegration.js` uses a fresh run-unique database, verifies its host, port, exact database name, and absence before writes, injects synthetic conductor/schedule/session identities, writes/reads actual `BusLocation` documents through MongoDB, and verifies current/stale/unavailable Passenger snapshot results plus assignment rejection. It passed twice:

- `phase8_tracking_1777cb01d6214f729e9ef58b3b498c2b`: 4/4; two run-owned location documents removed and verified absent; database retained.
- `phase8_tracking_d544397db0c64111a2ed5d5962d8d5e7`: 4/4; two run-owned location documents removed and verified absent; database retained.
- `gsrtc_payment_webhook_0b584ba4b785`: 12/12 webhook persistence/concurrency checks; run-owned records cleaned and verified; database/indexes retained.
- `gsrtc_tracker_phase4f_scratch_0cd5f1ab9c42`: 14/14 local-demo booking/ownership/idempotency/seat-conflict checks; run-owned records cleaned and verified; database retained.

No writes, reads, or cleanup targeted `gsrtc_tracker`. No Razorpay/provider or external service was called. Scratch databases were not dropped. Tracking persistence is verified for the service/query contract with synthetic resolver identities, but not through a real JWT, persisted Conductor/Schedule/TrackingSession fixture, running backend process, browser, GPS device, or live Passenger page.

### Changes and remaining limits
No new runtime integration defect was reproduced in this verification pass, so no application behavior was changed. Added `src/scripts/testTrackingMongoIntegration.js` and the `test:tracking-mongo` package script to make the isolated persistence check reproducible; this audit section records the verification. Prior Phase 7 fixes remain in the working tree. `.env` was not read or changed. No files were staged, committed, pushed, reset, cleaned, or discarded.

**Remaining blocker:** a real backend-authenticated LOCAL Conductor assignment and browser location permission are needed to verify the complete live tracking journey; mock authorization plus isolated Mongo persistence does not establish live GPS/browser integration.

## Phase 9 - Final local run and QA (2026-10-12)

### Port preflight and live HTTP results
Before launching, ports 5000, 5173, and 5174 had no listeners. The local MongoDB Windows service was Running and `127.0.0.1:27017` accepted a loopback TCP connection. Passenger was started with `npm.cmd run dev -- --host 127.0.0.1`; Admin with `npm.cmd run start -- --host 127.0.0.1`. Both Vite processes remain running in persistent sessions. `netstat` confirmed listeners owned by Node processes PID 21732 (Passenger on 5173) and PID 15052 (Admin on 5174). Direct `curl.exe --noproxy '*'` requests returned Passenger `/` **HTTP 200 text/html** and Admin `/` **HTTP 200 text/html**.

Port 5000 remained unoccupied. `http://127.0.0.1:5000/api/v1/health` returned curl status **000** (connection failure; no HTTP response). The backend was not started: its existing startup calls `connectDB()` with a local configuration restricted to `127.0.0.1:27017/gsrtc_tracker`, then immediately and periodically runs payment-hold expiry updates. Starting it would access and mutate the protected main database. Its config does not support a separate local scratch DB for this run, and no existing backend process was available to reuse. No main database connection was made.

The frontends both default to `http://localhost:5000/api/v1`; therefore their pages load, but live API requests are unavailable while backend port 5000 is closed. CORS middleware was verified by `npm.cmd run test:http-security` (7/7) using an ephemeral loopback Express server: local Passenger 5173 and Admin 5174 origins pass, obsolete Admin 3000 and unknown origins are rejected. This is middleware HTTP testing, not a live frontend-to-backend request.

### Final regression and build results
Safe backend tests passed **154/154**: auth 14, registration policy 5, login security 9, DB config 6, booking pricing 7, local-demo service 12, payment lifecycle/webhook 32, payment scaffold 4, payment config 5, payment audit 16, HTTP security/CORS 7, tracking service/controller 21, tracking Mongo persistence 4, and payment webhook Mongo persistence 12. The payment webhook Mongo command used a `DOTENV_CONFIG_PATH` pointing to a nonexistent temporary path, so its configuration guard selected the explicit local default without reading the workspace `.env`; it used a new isolated scratch database and mocked provider adapter.

Passenger passed `node src/utils/localConductorDemoGate.test.js` 5/5, `npm.cmd run test:pricing` 5/5, and `npm.cmd run test:tracking` 5/5 (**15/15**). Admin passed `npm.cmd run test:api-contract` (**2/2**). Overall: **171/171 assertions passed** (backend 154, Passenger 15, Admin 2), with no repeated suite assertions counted. Passenger and Admin `npm.cmd run build` both passed. Admin retains Vite `__dirname` and large-chunk warnings. Backend has no production build command. JavaScript syntax and `git diff --check` passed; nothing was staged.

The local-demo Mongo API integration was not rerun in this phase because its test imports `server.js`, which executes `dotenv.config()` and reads `.env`; the in-memory local-demo tests passed 12/12 here, and the prior Phase 8 scratch integration result remains 14/14. No payment provider or production endpoint was called.

### Tracking, payment, and working-tree limitations
Tracking Mongo persistence passed 4/4 on fresh scratch database `phase8_tracking_9bf679568a16402d9e1b0985f38eb8df`; the test wrote two synthetic `BusLocation` records, verified persistence and current/stale/unavailable snapshots, deleted only those two records, and retained the empty database. Payment webhook persistence passed 12/12 on `gsrtc_payment_webhook_c29b915668a4`; all run-owned documents were removed and verified absent, and the database/indexes were retained. Neither test connected to or changed `gsrtc_tracker`.

No valid backend-authenticated LOCAL Conductor plus assigned RUNNING LOCAL schedule was obtained. No main records or credentials were used to manufacture one. Therefore assignment/auth behavior and persistence have automated coverage, but no live Conductor-to-Passenger session, browser location permission, or device GPS was verified. Passenger local timetable/ETA, Passenger intercity tracking, and Admin fleet map remain simulations. Admin dev server port 5174 is listening; a backend-dependent screen cannot complete API loading until a safe backend target is available.

Payment readiness is unchanged: local Razorpay sandbox credentials are not available for this phase, no provider request or payment was made, the fare-lock rule still needs an owner decision (lock at hold or refresh/rebook after schedule fare change), and handling for a distinct second capture still needs an owner-approved refund or manual reconciliation policy. Production/payment readiness is not claimed.

This phase changed only this audit report. All existing modified and untracked work was preserved; no stage, commit, push, reset, cleanup, or process termination occurred. The Passenger and Admin dev servers remain running in their separate sessions. The safe next action is to provide a backend startup path isolated from `gsrtc_tracker` before attempting a live backend health/API check.

## Task 1 local demo-payment journey follow-up (2026-10-13)

The corrected backend startup now uses process-only values with `SKIP_DOTENV_CONFIG=true`, explicit `USE_LOCAL_DB=true`, `MONGODB_TARGET=local`, `ALLOW_LOCAL_SCRATCH_DB=true`, and the verified `LOCAL_SCRATCH_DATABASE=gsrtc_scratch_470d7f3b20841b060b0d177235e20f3e`. The current health endpoint reports only that scratch DB. Passenger 5173 and Admin 5174 return HTTP 200. The Passenger booking configuration handler was fixed to pass its active Mongo connection to `isDemoPaymentEnabled`; without the connection the handler falsely reported the feature disabled.

The local API exercise covered Passenger search (200), seat availability (200), server fare quote (200), booking creation (201), demo payment (200), payment retry (200), Passenger booking read (200), Admin booking read (200), and Admin payment read (200). Scratch persistence checks confirmed exactly one simulated payment, confirmed booking, finalized seat, and one ticket after retry. The Passenger and Admin API views returned the `DEMO_PAYMENT` classification and ticket reference. Run-owned scratch records and fixtures were removed and verified absent; the scratch database and indexes were retained.

Final focused regressions: **102/102 assertions passed** (Backend 89, Passenger 10, Admin 3). Passenger and Admin production builds passed; source syntax and `git diff --check` passed. Browser provider inventory was empty and the in-app browser unavailable, so no live visual UI verification is claimed. One Mongo integration attempt initially failed because its 60-second fixture hold elapsed; the fixture now uses 15 minutes and the fresh-scratch rerun passed and cleaned its own records.

**Safety/readiness note:** the first backend startup attempt lost its process-only environment assignments due nested PowerShell quoting and fell back to its normal local database selection, with dotenv loading active. The process log named `gsrtc_tracker`. A synthetic Passenger registration request returned 201 before the demo config assertion detected the mismatch, confirming that `college-review-470d7f3b20841b060b0d177235e20f3e@example.test` was created in that database. The process was stopped immediately after detection. No subsequent reads, requests, or cleanup targeted `gsrtc_tracker`; no `.env` contents were inspected or printed, though dotenv may have loaded values into that process. An owner should review/remove the account directly. Since the protected database must not be accessed by this run, its state is unverified. The demo flow passed against scratch, but it is **not safe to show yet until the account is reviewed/removed**, and visual browser verification remains outstanding.

## Task 1 Prompt 3 - Startup fail-closed hardening (2026-10-13)

`src/server.js` no longer automatically loads dotenv or `.env`. The shared Mongo resolver and non-test backend startup both require explicit database selection; neither defaults an empty environment to `gsrtc_tracker`. Demo mode additionally requires exact development/test, local-target, direct-loopback scratch settings. The resolver rejects missing or malformed scratch names, `gsrtc_tracker`, remote mode/URI, conflicting URI/target settings, and production. `isDemoPaymentEnabled` delegates to the same scratch resolver and validates the active Mongoose connection, so the demo endpoint and Passenger booking-config endpoint each enforce the live environment/database gate.

New coverage passed **11/11** DB/startup resolver checks and **4/4** server preflight checks. The additional focused suite total is **76/76** (Backend 63, Passenger 10, Admin 3), including service success, wrong owner, expired hold, fare mismatch, retry, environment refusal, fresh-scratch persistence, and existing payment regressions. Both Passenger and Admin production builds passed when rerun with Vite `envDir` set to an empty temporary directory. Earlier build invocations in this task used Vite's default `envDir` and could have loaded VITE-prefixed `.env` values if present; no values were printed. `node --check` and `git diff --check` passed.

A final current-source target, `gsrtc_scratch_bc6fe18122504b48a750c0a2d8fe8636`, was directly verified empty before the hardened backend started on loopback port 5002. Health and booking config returned HTTP 200 with that exact scratch target. The Passenger HTTP API journey used search/availability/quote (200), booking create (201), demo payment/retry (200), Passenger booking detail (200), Admin booking and payment reads (200). Mongo persisted one `DEMO_PAYMENT`/`DEMO` payment, confirmed the booking and seat, and issued one ticket. Retry retained counts at one payment and one ticket. The harness removed only its generated scratch fixtures and verified their removal; scratch DB and indexes were retained. Persistence regression separately used fresh scratch DB `gsrtc_scratch_888da2c476f0a9295705f59790f06e5f`, cleaned its own records, and retained indexes. No provider was contacted. Browser verification remains pending because safe browser tooling was unavailable.

The previously reported account `college-review-470d7f3b20841b060b0d177235e20f3e@example.test` remains an owner action. This task did not connect to, read, query, modify, or clean `gsrtc_tracker`; the account's current state is unknown and removal is not claimed. No `.env` was opened or printed during this task; the caveat above records possible automatic Vite env discovery by earlier unsanitized build invocations. Do not declare review readiness until the owner has reviewed and removed the incident account; browser verification remains outstanding.

## Task 1 - Minimal demo-payment flow (2026-10-13)

Added a database-backed simulated payment path across Backend, Passenger, and Admin. `POST /api/v1/payments/bookings/:bookingId/demo` is authenticated and owner-scoped. It validates the active booking hold and held seats, compares the stored/requested fare with the current server schedule fare, accepts only INR, rejects provider payment attempts/records, then finalizes seats and confirms the booking. A deterministic `DEMO_PAYMENT_<bookingId>` transaction ID and unique `payments.transactionId` index make the payment idempotent; the existing `T-<PNR>` ticket upsert and unique `ticketNumber` index ensure one ticket on retries. Payment rows use `paymentMethod: DEMO_PAYMENT`, `status: DEMO`, `paymentOption`, `currency`, and the existing rupee amount convention, so reports do not count demo rows as provider-paid revenue.

The endpoint and config discovery report enablement only for explicitly enabled development/test sessions connected directly to a validated local scratch DB. It rejects `gsrtc_tracker`, remote Mongo targets, and production. Passenger provides payment option choices and Pay Now (Demo), and identifies the simulated record as **DEMO PAYMENT — NOT ACTUAL PAYMENT** in booking confirmation/history. Admin exposes the same classification in booking/payment tables. Razorpay checkout, verification, and webhook safeguards remain in their existing code paths.

Validation for this task: Backend **68/68**, Passenger **10/10**, Admin **3/3**, total **81/81** test checks. Both production builds and backend/Admin JS syntax checks passed; `git diff --check` passed. Passenger/Admin JSX was compiled by Vite. Fresh scratch Mongo databases `gsrtc_scratch_2ac197b38f8845b1061ef0be3eacf9f5`, `gsrtc_scratch_8c6260ab68beb11b66b3c76016c2ebb6`, and `gsrtc_scratch_a1612f7db13be0b95eec7cd3613eba7f` were retained with indexes after deleting only their respective test-owned records. Automated persistence was not browser verification; no live payment action/provider was used. No `.env` values were read or modified, and no connection was made to the protected main DB.

## Phase 10 - Safe end-to-end local integration (2026-10-12)

### Safe backend startup target
The previous startup path selected only `gsrtc_tracker`, so the backend was not started until a scratch-only configuration was implemented and verified. `src/config/dbConfig.js` now supports `ALLOW_LOCAL_SCRATCH_DB=true` plus `LOCAL_SCRATCH_DATABASE=gsrtc_scratch_<32 lowercase hex chars>`. It requires `USE_LOCAL_DB=true`, rejects `NODE_ENV=production`, rejects contradictory remote selection or a conflicting local URI, constructs the URI itself as `mongodb://127.0.0.1:27017/<validated-name>`, and returns `LOCAL_SCRATCH`. The existing default remains exactly `127.0.0.1:27017/gsrtc_tracker`; connector `directConnection` applies to both local modes. Scratch mode binds the backend HTTP listener only to `127.0.0.1`; normal listener binding is unchanged. Added resolver/connector and scratch loopback bind-host checks and placeholder-only documentation in `.env.example`. The local-demo booking gate still rejects a non-default scratch DB, and was explicitly disabled at startup.

Before launching, MongoDB service status was Running, loopback 27017 accepted TCP, and a new target resolved to and was read-only checked as absent: **`gsrtc_scratch_e7e844297d644ed3a24549c4762cdd8c`**. Backend startup used the existing `npm.cmd run start` script with explicit scratch environment values and `DOTENV_CONFIG_PATH` set to a nonexistent temporary path. Workspace `.env` was not loaded, read, printed, or changed. Startup logged `LOCAL_SCRATCH` and the exact scratch database name; the health response reports `connected:true` and the same name. Hold-expiry startup work therefore targeted only that scratch database. No connection to, read, write, or cleanup of `gsrtc_tracker` occurred.

### Listening ports and HTTP results
`netstat -ano` confirmed live listener owners:

| Service | Listening address | PID | HTTP result |
| --- | --- | ---: | --- |
| Backend | `127.0.0.1:5000` | 2884 | `GET http://127.0.0.1:5000/api/v1/health` -> **200**, connected to the verified scratch DB |
| Passenger Vite | `127.0.0.1:5173` | 21732 | `GET http://127.0.0.1:5173/` -> **200** |
| Admin Vite | `127.0.0.1:5174` | 15052 | `GET http://127.0.0.1:5174/` -> **200** |

All three processes remain running. Live health responses included `Access-Control-Allow-Origin` for both allowed Passenger 5173 and Admin 5174 origins. An obsolete Admin 3000 origin received no CORS permission. API tests, not a browser automation run, verified the frontend origin headers.

### Live isolated API journeys
A temporary API fixture runner connected to the already verified scratch DB and used synthetic test-only identities. It passed **9/9** journey checks: scratch health/CORS; rejected unauthenticated Admin route; Passenger, LOCAL Conductor and Admin backend login; public route and schedule discovery; authenticated Passenger quote (two seats at the schedule fare returned INR 31); Admin route read accepted only the Admin role; assigned Conductor trip listing/start created an active tracking session; no-token and Passenger location writes were rejected; an authenticated Conductor location write ignored a spoofed client bus ID, persisted to the assigned bus/schedule, and was returned to Passenger as CURRENT; advancing that test-owned location timestamp produced STALE; and a second RUNNING local schedule without a location was UNAVAILABLE.

A separate authenticated `POST /api/v1/bookings` check passed **1/1**: a server-priced booking and HELD seat persisted as PENDING/UNPAID, with no payment attempt and no ticket. The fixture records and exact booking/seat/identity/schedule records were deleted and verified absent. No provider order, checkout, or payment was started. Normal database-backed local-demo booking remains unavailable on this scratch target by its preexisting safety gate.

For the live API fixtures, cleanup verified zero remaining run-owned documents in locations, tracking sessions, schedules, conductors, passenger profiles, users, routes, buses, bus types, booking, booking passenger, held seat, and seat layout. The backend scratch DB was retained. Separate persistence suites retained their own empty scratch DBs and indexes after cleanup: tracking **`phase8_tracking_bf2ab86292554d6da9f5c79a999b2a87`** (two test location documents deleted and verified); webhook **`gsrtc_payment_webhook_6714ac63ee30`** (run-created payment/booking/event/ticket records removed and verified). No scratch DB was dropped.

### Regression tests, builds, and static checks
Backend passed **156/156** checks across: `test:auth` 14, `test:registration-password` 5, `test:login-security` 9, `test:db-config` 8, `test:booking-pricing` 7, `test:local-demo-bookings` 12, `test:phase9` 32, `test:phase8` 4, `test:payment-config` 5, `test:payment-audit` 16, `test:http-security` 7, `test:tracking` 21, `test:tracking-mongo` 4, and `test:payment-webhook-mongo` 12. Payment/provider behavior in lifecycle tests is mocked; Mongo suites use only their new local scratch DBs. The webhook test's dotenv loading was redirected to a nonexistent path; it connected only to its separately verified scratch DB.

Passenger passed **15/15**: local-conductor demo gate/auth 5, fare/pricing 5, tracking API 5. Admin passed **2/2** API contract checks. Total automated assertions: **173/173** (backend 156, Passenger 15, Admin 2), excluding the separately reported live API journeys so no assertions are double-counted. Passenger and Admin production builds both passed. The initial sandbox build attempts failed at Windows `spawn EPERM`; retrying with permission for the local Vite/esbuild helper succeeded. Admin build reports existing `__dirname` and large-chunk warnings. Backend has no production build script.

`node --check` passed for **153** JavaScript/MJS files under the three `src` trees; Passenger JSX compilation is covered by its successful Vite build. `git diff --check` passed. HTTP pages were verified with direct requests; no full browser UI run was performed.

### Scope and remaining limits
Tracking was verified end-to-end through actual authenticated local API calls and Mongo persistence using a synthetic backend Conductor, synthetic assigned LOCAL schedule, and server-created tracking session. This does not verify a real conductor account, physical GPS/device permission, browser rendering, production deployment, or a customer journey in a real browser. No Razorpay sandbox credentials were used and no payment provider was contacted. Fare locking after schedule-price changes and the owner-approved refund versus manual-reconciliation policy for multiple captures remain unresolved. No payment was initiated. Existing uncommitted work was preserved; the Phase 10 application/config changes are `.env.example`, `src/config/db.js`, `src/config/dbConfig.js`, `src/config/dbConfig.test.js`, and `src/server.js`; this report was updated. `.env` remains ignored. Nothing was staged, committed, pushed, reset, cleaned, or discarded.
