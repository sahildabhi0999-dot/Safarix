import assert from 'node:assert/strict';

let importCount = 0;
const configKeys = [
  'NODE_ENV', 'ATLAS_MONGODB_URI', 'JWT_SECRET', 'SKIP_DOTENV_CONFIG',
  'PAYMENT_RECONCILIATION_ENABLED', 'MONGODB_TARGET', 'USE_LOCAL_DB',
  'MONGODB_URI', 'LOCAL_MONGODB_URI', 'ALLOW_MAIN_LOCAL_DB',
];
const originalEnvironment = new Map(configKeys.map((key) => [key, process.env[key]]));

async function expectStartupFailure(overrides, expectedMessage) {
  for (const key of configKeys) delete process.env[key];
  process.env.NODE_ENV = 'development';
  Object.assign(process.env, overrides);
  process.env.SKIP_DOTENV_CONFIG = 'true';
  let caught;
  try {
    await import(`../server.js?atlas-startup-safety=${++importCount}`);
  } catch (error) {
    caught = error;
  }
  assert.ok(caught, 'unsafe startup unexpectedly passed its Atlas preflight');
  assert.match(caught.message, expectedMessage);
}

try {
  await expectStartupFailure({}, /ATLAS_MONGODB_URI is required/);
  await expectStartupFailure({ ATLAS_MONGODB_URI: 'not-a-mongodb-uri' }, /ATLAS_MONGODB_URI must use/);
  await expectStartupFailure({ ATLAS_MONGODB_URI: 'mongodb://user:pass@127.0.0.1:27017/gsrtc_tracker' }, /never localhost/);
  await expectStartupFailure({ USE_LOCAL_DB: 'true', ATLAS_MONGODB_URI: 'mongodb+srv://cluster.example.invalid/gsrtc_tracker' }, /Obsolete MongoDB settings/);
  await expectStartupFailure({ MONGODB_TARGET: 'local', ATLAS_MONGODB_URI: 'mongodb+srv://cluster.example.invalid/gsrtc_tracker' }, /Obsolete MongoDB settings/);
  await expectStartupFailure({ MONGODB_URI: 'mongodb+srv://cluster.example.invalid/gsrtc_tracker', ATLAS_MONGODB_URI: 'mongodb+srv://cluster.example.invalid/gsrtc_tracker' }, /Obsolete MongoDB settings/);
  console.log('6/6 Atlas-only startup safety checks passed; no database connection or dotenv load was attempted.');
} finally {
  for (const key of configKeys) {
    const originalValue = originalEnvironment.get(key);
    if (originalValue === undefined) delete process.env[key];
    else process.env[key] = originalValue;
  }
}
