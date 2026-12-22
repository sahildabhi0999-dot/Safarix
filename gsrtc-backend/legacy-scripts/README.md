# Legacy database scripts (disabled)

These text files preserve safe source or an omission note for database-backed integration and phase-validation scripts removed from the active script directory during the Atlas migration.

The old scripts target local scratch databases or depend on retired database-selection behavior. They are archived with a `.disabled.txt` suffix and are not referenced by `package.json`. Three scripts with no fixed contact or credential-like fixtures retain their source. Other scripts are represented by a note because their source contained fixed contact or credential-like test fixtures; their original versions remain in Git history. Do not rename or run archived files against the shared Atlas application database. Reintroduce a test only after removing fixed fixtures and converting it to a mock or a separately provisioned disposable database with explicit target checks.

The active `testConcurrency.js` command is fail-closed and never opens a MongoDB connection. Its former source is preserved here for reference.
