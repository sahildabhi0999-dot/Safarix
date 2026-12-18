# Phase 12: Safe local end-to-end test setup

This procedure configures one isolated test itinerary through the existing Admin UI and API. It is for the explicitly configured local development database only. It does not create an Admin or Conductor account, make a booking, or initiate a payment by itself.

## Supported setup paths and limits

- Passenger accounts can be created through the Passenger application's registration flow. Registration always creates a `USER` account.
- Admin login is supported at `/api/v1/auth/admin/login`; bus, route, schedule, and seat-layout writes are protected by `verifyToken` and `requireRole('ADMIN')`.
- The Admin bus form creates a BusType when the chosen type name does not exist. Seat layouts are managed through the existing bus seat-layout UI/API. Layouts are shared by every bus of that type and become immutable after a schedule uses that type.
- The Admin route form creates routes and optional route stops. The schedule form validates future departure in India time, active bus/route, positive fare, and a complete seat layout. It accepts a conductor assignment only when that Conductor record already exists.
- There is no supported Admin-account creation endpoint. Public registration cannot create an Admin. For the first local development Admin, see [admin-first-account-bootstrap.md](./admin-first-account-bootstrap.md); it is a separate manual CLI and is never run automatically.
- There is no supported Conductor-account creation endpoint. Conductor login requires a `CONDUCTOR` User and its matching Conductor profile. Admin can list/update existing conductors but cannot create them.
- Do not create privileged accounts by changing a role, writing MongoDB documents directly, or adding a development backdoor. Use only the reviewed local first-Admin CLI for the first development Admin. Additional Admin and all Conductor accounts require the system owner's approved trusted process. If that process is unavailable, stop before authenticated setup.
- Razorpay remains outside this procedure. Do not configure credentials or initiate provider checkout.

## Preconditions

1. Start MongoDB using the machine's normal local service workflow. Do not start another MongoDB instance if the local service is already listening on port 27017.
2. Start the backend only if port 5000 is not already occupied. Do not terminate an unknown listener.
3. Open `http://localhost:5000/api/v1/health`. Continue only when the response reports all of:
   - `connected: true`
   - `databaseMode: "LOCAL"`
   - `database: "gsrtc_tracker"`
4. Open `http://localhost:5000/api/v1/payments/config`. Continue only with provider checkout disabled for this phase. Do not copy secrets into notes or browser forms.
5. Sign in to the Safarix Admin UI with an already authorized local Admin account. The Admin login endpoint is `/api/v1/auth/admin/login`. If there is no authorized Admin account, stop and arrange approved provisioning; do not use an integration-test script to mint a privileged account.
6. Pick a unique run marker, such as `PH12-E2E-20261010-A`. Check the Admin bus, route, and schedule lists for this marker before creating anything. If any matching record already exists and its exact ID is not in your run notes, stop and inspect it; never overwrite it.
7. Keep a local run note containing the marker and exact IDs returned by the UI/API for the Bus, Route, Schedule, BusType, and any Passenger accounts created for this run. Do not record passwords, JWTs, or provider credentials.

## Create the minimum itinerary

All writes below require the authenticated Admin UI. Review each form before saving. The API equivalents are listed to make it clear which existing protected operation the UI uses; they are not unauthenticated setup endpoints.

1. **Create a test bus** in Admin → Buses. Use unique values containing the run marker for the bus number, registration number, bus name, and bus type. Set category `INTERCITY`, status `ACTIVE`, and capacity `4`. The backend creates a BusType for a new unique type name. Record the returned bus ID and BusType ID. If the type already exists, stop rather than reusing or changing its layout.
   - Existing API: `POST /api/v1/admin/buses`.
2. **Configure its four-seat layout** in the bus row's seat-layout action. Use four unique seat labels, for example `1A`, `1B`, `1C`, `1D`, and distinct row/column positions on the `LOWER` deck with category `SEATER`. Save only after confirming the BusType is unique to this run. Verify the saved layout contains exactly four seats.
   - Existing API: `PUT /api/v1/admin/buses/:busId/seats`.
3. **Create a test route** in Admin → Routes. Use unique route code/name containing the marker, source `Ahmedabad`, destination `Surat`, category `INTERCITY`, positive distance/duration, and active status. Optional source/destination stops can be configured in this form. Record the route ID.
   - Existing API: `POST /api/v1/admin/routes`.
4. **Create a future schedule** in Admin → Schedules. Choose the exact test bus and route, a travel date at least two days ahead, and a departure/arrival time in India local time (`Asia/Kolkata`, UTC+05:30) with departure later than the current local time. Use a positive fare such as ₹500. The server derives capacity and initial availability from the configured four-seat layout; do not try to supply or override those counts.
5. If an already provisioned test Conductor is available and its type matches the bus category, assign that account using the existing schedule form. Otherwise leave the assignment empty and mark Conductor-manifest verification as blocked. Do not create or repurpose a conductor account for this setup.
   - Existing API: `POST /api/v1/admin/schedules`.
6. Search the exact Ahmedabad → Surat date in the Passenger UI. Confirm the test bus appears with four available seats and the configured fare.

The schedule is not created automatically by a script because the only supported write path requires a valid Admin session and a unique BusType whose seat layout must be configured deliberately. The UI sequence above uses those same protected validations and is safe to repeat using a new marker; for an existing marker, inspect and reuse the recorded exact IDs instead of creating duplicates.

## Passenger and pending-hold checks

1. Register a Passenger through the Passenger UI with a unique test email/mobile for this run. Use a password manager or local-only test credential storage; do not put the password in run notes.
2. Sign in through the Passenger UI and search the configured route/date. Open the schedule, confirm the four-seat layout and fare, and choose one available seat.
3. Continue through checkout to create the existing 15-minute seat hold. Record the returned booking ID/PNR and hold expiration for cleanup decisions. Do not claim a ticket is confirmed.
4. With Razorpay disabled, verify the booking remains `PENDING` and payment remains `UNPAID` (or the app's supported equivalent), and that no ticket reference is issued.
5. Before the hold expires, search from a second Passenger account and verify the held seat is unavailable. If exercising a direct duplicate claim, expect the backend to reject it. Do not directly edit statuses or seat documents.
6. Verify Admin sees the booking as pending/unpaid. The existing Phase 7 lifecycle checks cover pending/expired visibility and schedule capacity. A Conductor manifest check requires a valid assigned Conductor account. When available, its manifest must omit the pending/unpaid hold.

## Authorization checks

- Existing protected API routes must continue to reject anonymous Admin writes (`401`) and non-Admin writes (`403`). Conductor trip/manifest routes require a `CONDUCTOR` token and resolve the assigned Conductor profile for that user.
- Do not paste tokens into shared notes or terminal history. Use the application's authenticated UI for normal checks. Existing safe Phase 4–7 integration scripts cover Admin authorization, schedule validation, seat availability, duplicate seat claims, and pending-hold visibility; run them only when local MongoDB is available and their local-mode preflight passes.

## Cleanup procedure

Cleanup is intentionally separate from setup. First review dependencies in Admin → Schedules, Bookings, and Payments, and confirm the marker and every exact ID against the run note. Type the confirmation phrase `DELETE PH12 TEST INVENTORY <marker>` into your local run note/checklist before beginning. Never use a broad delete, reset, or collection cleanup.

### If no booking was created

1. Confirm the exact Schedule ID has no Booking, BookingSeat, PaymentAttempt, Payment, Ticket, or TrackingSession references. If any reference exists, stop; do not delete it.
2. Delete only that exact schedule in Admin → Schedules.
3. Confirm the exact Bus ID has no schedule, booking, active tracking, or maintenance references. Delete only that bus in Admin → Buses.
4. Confirm the exact Route ID has no schedule or booking references. Delete only that route in Admin → Routes. Route stops are removed by the existing route delete handler.
5. The current UI/API has no BusType/seat-layout delete operation. Leave the unique PH12 BusType and its seats in place unless an approved exact-ID maintenance procedure is added. Do not delete seats through a broad query; layouts may be shared.

### If a pending hold or booking was created

1. Do not delete the booking, seat reservation, payment attempt, payment, or ticket records. Do not remove a schedule referenced by a booking; the existing API correctly rejects this.
2. Allow the 15-minute hold to expire through the existing lifecycle. Verify it is `EXPIRED` and `UNPAID` and that no payment attempt/provider capture requires review. Do not force a status transition.
3. Use the Admin schedule form to mark only the exact PH12 schedule `CANCELLED` if that transition is available and no operational trip is in progress. This keeps the referenced test history intact and removes the trip from passenger search.
4. Keep the bus and route while referenced by the schedule/history. Do not delete historical or dependency records to make cleanup appear complete.

Passenger accounts created for a run should be left intact if they own any booking/history. If an account has no booking and the project has no supported account-deletion UI/API, leave it in place or ask the authorized database operator to remove that exact User and profile after checking all references. Never delete by email pattern or run marker alone.

## Current workspace blockers

At the initial Phase 12 preflight, port checks did not find listeners on 27017 or 5000. Safe regression runs subsequently connected to and confirmed `LOCAL gsrtc_tracker`; the backend was started once for the tests and stopped afterward. No Admin or Conductor account is available, and the application has no supported creation workflow for either role. Therefore this workspace has not created a bus, route, schedule, Passenger test user, booking, or payment record as part of Phase 12. Recheck `/health` after starting the backend for any future UI setup session.
