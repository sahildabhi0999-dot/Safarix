# First Admin bootstrap

This procedure is for an authorized system owner creating the first Admin in MongoDB Atlas. The CLI is not an HTTP endpoint and is never called by backend startup. It creates one new `ADMIN` User only; it does not create or modify a Passenger, Driver, Conductor, bus, route, schedule, booking, or payment.

## Prerequisites

- You are the authorized Atlas owner/operator.
- Node dependencies are installed in `gsrtc-backend/`.
- The backend `.env` has a valid private `ATLAS_MONGODB_URI` and a strong `JWT_SECRET`.
- The existing Atlas `users` collection has its unique `email` and `mobile` indexes. The CLI checks them and refuses to create indexes or accounts if either is absent.
- Never place credentials in shell command arguments or shared notes.

## Run manually

From PowerShell:

```powershell
cd gsrtc-backend
npm run admin:bootstrap
```

The script loads the backend `.env` without printing it. It verifies the connected Atlas host and database name after connecting. It refuses if any Admin record already exists, even if inactive, or if the email or mobile belongs to an existing User. It never elevates or overwrites an account.

Enter an email, an Indian 10-digit mobile (optionally prefixed with `+91`), and a password at the interactive prompts. Password entry is hidden. Type the exact phrase `CREATE FIRST ATLAS ADMIN` only after reviewing the target. The password is hashed with the existing `bcryptjs` dependency and stored only in the new User record. The CLI does not print or write the plaintext password, hash, JWT, or token to a file or log.

The script acquires an exclusive temporary lock to prevent concurrent runs. A forced termination may leave the lock behind. Before removing a stale lock, confirm no bootstrap process is active and verify whether an Admin was created. If an Admin exists, do not rerun; the CLI intentionally refuses any existing Admin.

## After creation

1. Start the backend with the normal `npm run dev` or `npm start` command.
2. Verify `/api/v1/health` reports Atlas, `connected: true`, and database `gsrtc_tracker`.
3. Sign in through the Admin UI.

Use the existing Admin UI for later account management and operations. No Conductor creation flow is provided by this CLI.
