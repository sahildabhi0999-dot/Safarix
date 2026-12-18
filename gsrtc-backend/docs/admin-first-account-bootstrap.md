# First local Admin bootstrap

This procedure is for an authorized system owner creating the first Admin in the local development database. The CLI is not an HTTP endpoint and is never called by backend startup. It creates one new `ADMIN` User only; it does not create or modify a Passenger, Driver, Conductor, bus, route, schedule, booking, or payment.

## Prerequisites

- You are the authorized owner/operator of this local development environment.
- Node dependencies are installed in `gsrtc-backend/`.
- Local MongoDB is already running. This command does not start MongoDB or the Express backend.
- The backend environment explicitly selects local mode with `USE_LOCAL_DB=true` or `MONGODB_TARGET=local`.
- `LOCAL_MONGODB_URI`, if set, uses exactly one literal loopback host (`127.0.0.1`, `::1`, or `localhost`) and names exactly `gsrtc_tracker`. SRV, multiple hosts, replica-set discovery, load balancing, and remote hosts are refused before connecting.
- The existing local `users` collection has its unique `email` and `mobile` indexes. The CLI checks them and refuses to create indexes or accounts if either is absent.
- Configure a strong `JWT_SECRET` for later Admin login. The application now refuses missing or weak signing keys. Do not place credentials in shell command arguments or shared notes.

## Run manually

From PowerShell, after reviewing the target environment:

```powershell
Set-Location "C:\alsi project\gsrtc-tracker-ui-polish-3\gsrtc-backend"
npm.cmd run admin:bootstrap:local
```

The script loads the backend `.env` internally without printing it. It verifies the connected host and database name after the connection. It refuses if any Admin record already exists, even if inactive. It also refuses if the email or mobile belongs to any existing User. It never elevates or overwrites an account.

Enter an email, an Indian 10-digit mobile (optionally prefixed with `+91`), and a password at the interactive prompts. The password policy is 14 to 72 printable ASCII characters with at least one lowercase letter, uppercase letter, digit, and symbol. Password entry is in terminal raw mode with no echo; re-enter it to confirm. Then type the exact phrase:

```text
CREATE FIRST LOCAL ADMIN
```

The password is hashed with the existing `bcryptjs` dependency at 10 salt rounds and the resulting hash is stored only in the new User record as required for login. The CLI does not print or write the plaintext password, hash, JWT, or token to a file or log. Its only success output confirms that one account was created.

The script acquires an exclusive local temporary lock to prevent concurrent copies of this CLI from racing. The lock is removed on normal completion or handled failure. If the process is forcibly terminated, the lock can remain. Before removing a stale lock file from the system temporary directory, confirm no bootstrap process is active and check whether an Admin was created. If an Admin exists, do not rerun; the CLI intentionally refuses any existing Admin. If no Admin exists and no process is active, an authorized operator may remove only that specific stale lock file and retry.

The operation is one `User.create` after all checks and confirmation. If the terminal loses connection after the insert, inspect Admin count and attempt normal login before taking any recovery action. Do not delete or rewrite the account as a retry strategy.

## After creation

1. Start the backend once using the normal project workflow, after checking port 5000.
2. Verify `/api/v1/health` reports `databaseMode: "LOCAL"`, `connected: true`, and `database: "gsrtc_tracker"`.
3. Sign in through the Admin UI.
4. Use the existing Admin UI to configure test buses, seat layouts, routes, and schedules.

Do not use this procedure for production, Atlas, later Admin accounts, or Conductor provisioning. Additional accounts require the system owner's approved account-management process. No Conductor creation flow is provided by this CLI.

