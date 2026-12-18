import assert from 'node:assert/strict';
let importCount = 0;
const configKeys = [
  'NODE_ENV',
  'DEMO_REVIEW_MODE', 'DEMO_PAYMENTS_ENABLED', 'LOCAL_DEMO_BOOKINGS_ENABLED', 'ALLOW_MAIN_LOCAL_DB',
  'USE_LOCAL_DB', 'MONGODB_TARGET', 'MONGODB_URI',
  'LOCAL_MONGODB_URI', 'ALLOW_LOCAL_SCRATCH_DB', 'LOCAL_SCRATCH_DATABASE',
  'SKIP_DOTENV_CONFIG', 'LOAD_DOTENV_CONFIG', 'DOTENV_CONFIG_PATH',
];
const originalEnvironment = new Map(configKeys.map((key) => [key, process.env[key]]));

async function expectStartupFailure(overrides, expectedMessage) {
  for (const key of configKeys) delete process.env[key];
  process.env.NODE_ENV = 'development';
  Object.assign(process.env, overrides);
  // Exercise startup guards without reading the developer's project .env file.
  process.env.SKIP_DOTENV_CONFIG = 'true';
  let caught;
  try {
    await import(`../server.js?startup-safety=${++importCount}`);
  } catch (error) {
    caught = error;
  }
  assert.ok(caught, 'unsafe startup unexpectedly passed its preflight');
  assert.match(caught.message, expectedMessage);
}

try {
  await expectStartupFailure({}, /Backend startup requires explicit USE_LOCAL_DB or MONGODB_TARGET selection/);
  await expectStartupFailure({ USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local' }, /Main local MongoDB requires explicit ALLOW_MAIN_LOCAL_DB=true/);
  await expectStartupFailure({ DEMO_REVIEW_MODE: 'true', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local', ALLOW_MAIN_LOCAL_DB: 'true' }, /cannot be combined with demo or review mode/);
  await expectStartupFailure({ DEMO_REVIEW_MODE: 'true', USE_LOCAL_DB: 'false', MONGODB_TARGET: 'atlas', MONGODB_URI: 'mongodb+srv://cluster.invalid/db' }, /require an explicitly selected local scratch/);
  await expectStartupFailure({ LOCAL_DEMO_BOOKINGS_ENABLED: 'true', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local', ALLOW_MAIN_LOCAL_DB: 'true' }, /cannot be combined with demo or review mode/);
  await expectStartupFailure({ DEMO_PAYMENTS_ENABLED: 'true', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local' }, /Demo and review modes require an explicitly selected local scratch database/);
  await expectStartupFailure({ DEMO_PAYMENTS_ENABLED: 'true', USE_LOCAL_DB: 'false', MONGODB_TARGET: 'atlas', MONGODB_URI: 'mongodb+srv://cluster.invalid/db' }, /Demo and review modes require an explicitly selected local scratch database/);
  await expectStartupFailure({ DEMO_PAYMENTS_ENABLED: 'true', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local', ALLOW_LOCAL_SCRATCH_DB: 'true', LOCAL_SCRATCH_DATABASE: 'gsrtc_scratch_invalid' }, /unique gsrtc_scratch_/);
  console.log('8/8 fail-closed backend startup checks passed; no database connection or dotenv load was attempted.');
} finally {
  for (const key of configKeys) {
    const originalValue = originalEnvironment.get(key);
    if (originalValue === undefined) delete process.env[key];
    else process.env[key] = originalValue;
  }
}
