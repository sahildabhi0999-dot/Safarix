import assert from 'node:assert/strict';
import { connectDB } from './db.js';
import {
  DEFAULT_LOCAL_MONGODB_URI,
  MongoConfigurationError,
  assertLocalDevelopmentMainDatabase,
  resolveMongoBindHost,
  resolveMongoConfig,
  resolveBackendStartupConfig,
  shouldRunPaymentReconciliationAtStartup,
} from './dbConfig.js';

const checks = [];
const test = (name, fn) => checks.push({ name, fn });

test('ordinary local database requires a separate explicit development opt-in', () => {
  assert.throws(() => resolveMongoConfig({ NODE_ENV: 'development', MONGODB_TARGET: 'local' }), /ALLOW_MAIN_LOCAL_DB=true/);
  assert.throws(() => resolveMongoConfig({ NODE_ENV: 'development', MONGODB_TARGET: 'local', ALLOW_MAIN_LOCAL_DB: 'true' }), /LOCAL_MONGODB_URI must be explicitly set/);
  assert.deepEqual(resolveMongoConfig({ NODE_ENV: 'development', MONGODB_TARGET: 'local', ALLOW_MAIN_LOCAL_DB: 'true', LOCAL_MONGODB_URI: DEFAULT_LOCAL_MONGODB_URI }), {
    mode: 'LOCAL', uri: DEFAULT_LOCAL_MONGODB_URI, databaseName: 'gsrtc_tracker',
  });
  assert.throws(() => resolveMongoConfig({ NODE_ENV: 'development' }), /explicit USE_LOCAL_DB or MONGODB_TARGET/);
  assert.throws(() => resolveMongoConfig({}), /explicit USE_LOCAL_DB or MONGODB_TARGET/);
});

test('backend startup rejects implicit database defaults', () => {
  assert.throws(() => resolveBackendStartupConfig({ NODE_ENV: 'development' }), /explicit USE_LOCAL_DB or MONGODB_TARGET/);
  assert.throws(() => resolveBackendStartupConfig({}), /explicit USE_LOCAL_DB or MONGODB_TARGET/);
});

test('demo and review modes reject main, missing, malformed, remote, production, and ambiguous targets', () => {
  const scratch = `gsrtc_scratch_${'a'.repeat(32)}`;
  for (const feature of ['DEMO_REVIEW_MODE', 'DEMO_PAYMENTS_ENABLED', 'LOCAL_DEMO_BOOKINGS_ENABLED']) {
    assert.throws(() => resolveBackendStartupConfig({
      NODE_ENV: 'development', [feature]: 'true', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local', ALLOW_MAIN_LOCAL_DB: 'true',
    }), /ALLOW_MAIN_LOCAL_DB cannot be combined/);
    assert.throws(() => resolveBackendStartupConfig({
      NODE_ENV: 'development', [feature]: 'true', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local',
    }), /require an explicitly selected local scratch/);
    assert.throws(() => resolveBackendStartupConfig({
      NODE_ENV: 'development', [feature]: 'true', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local', ALLOW_LOCAL_SCRATCH_DB: 'true', LOCAL_SCRATCH_DATABASE: 'gsrtc_tracker',
    }), /unique gsrtc_scratch_/);
    assert.throws(() => resolveBackendStartupConfig({
      NODE_ENV: 'development', [feature]: 'true', USE_LOCAL_DB: 'false', MONGODB_TARGET: 'atlas', MONGODB_URI: 'mongodb+srv://cluster.example.invalid/db',
    }), /require an explicitly selected local scratch/);
    assert.throws(() => resolveBackendStartupConfig({
      NODE_ENV: 'production', [feature]: 'true', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local', ALLOW_LOCAL_SCRATCH_DB: 'true', LOCAL_SCRATCH_DATABASE: scratch,
    }), /development or test/);
    assert.throws(() => resolveBackendStartupConfig({
      NODE_ENV: 'development', [feature]: 'TRUE', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local',
    }), new RegExp(`${feature} must be exactly true or false`));
  }
  assert.throws(() => resolveBackendStartupConfig({
    NODE_ENV: 'development', DEMO_REVIEW_MODE: 'true', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local',
    ALLOW_LOCAL_SCRATCH_DB: 'true', LOCAL_SCRATCH_DATABASE: scratch, LOCAL_MONGODB_URI: 'mongodb://127.0.0.1:27017/gsrtc_tracker',
  }), /conflicts with the verified scratch/);
  assert.throws(() => resolveBackendStartupConfig({
    NODE_ENV: 'development', DEMO_REVIEW_MODE: 'true', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local',
    ALLOW_LOCAL_SCRATCH_DB: 'true', LOCAL_SCRATCH_DATABASE: scratch, MONGODB_URI: 'mongodb+srv://cluster.example.invalid/db',
  }), /MONGODB_URI must be unset/);
});

test('explicit local mode requires opt-in and ignores an unused generic URI', () => {
  assert.throws(() => resolveMongoConfig({
    NODE_ENV: 'development',
    USE_LOCAL_DB: 'true',
    MONGODB_URI: 'mongodb+srv://placeholder.invalid/remote-db',
  }), /ALLOW_MAIN_LOCAL_DB=true/);
  assert.throws(() => resolveMongoConfig({
    NODE_ENV: 'development', USE_LOCAL_DB: 'true', ALLOW_MAIN_LOCAL_DB: 'true', MONGODB_URI: 'mongodb+srv://placeholder.invalid/remote-db',
  }), /LOCAL_MONGODB_URI must be explicitly set/);
  const localWithUnusedGenericUri = resolveMongoConfig({
    NODE_ENV: 'development',
    USE_LOCAL_DB: 'true',
    MONGODB_TARGET: 'local',
    ALLOW_MAIN_LOCAL_DB: 'true',
    LOCAL_MONGODB_URI: DEFAULT_LOCAL_MONGODB_URI,
    MONGODB_URI: 'mongodb+srv://placeholder.invalid/remote-db',
  });
  assert.deepEqual(localWithUnusedGenericUri, {
    mode: 'LOCAL', uri: DEFAULT_LOCAL_MONGODB_URI, databaseName: 'gsrtc_tracker',
  });
  assert.equal(localWithUnusedGenericUri.uri, DEFAULT_LOCAL_MONGODB_URI);
  const config = resolveMongoConfig({
    NODE_ENV: 'development', USE_LOCAL_DB: 'true', ALLOW_MAIN_LOCAL_DB: 'true', LOCAL_MONGODB_URI: DEFAULT_LOCAL_MONGODB_URI,
  });
  assert.equal(config.mode, 'LOCAL');
  assert.equal(config.uri, DEFAULT_LOCAL_MONGODB_URI);
  assert.equal(config.databaseName, 'gsrtc_tracker');
});

test('main local opt-in is limited to explicit development local targets', () => {
  assert.throws(() => resolveMongoConfig({ NODE_ENV: 'production', MONGODB_TARGET: 'local', ALLOW_MAIN_LOCAL_DB: 'true' }), /development/);
  assert.throws(() => resolveMongoConfig({ NODE_ENV: 'test', MONGODB_TARGET: 'local', ALLOW_MAIN_LOCAL_DB: 'true' }), /development/);
  assert.throws(() => resolveMongoConfig({ NODE_ENV: 'development', MONGODB_TARGET: 'atlas', ALLOW_MAIN_LOCAL_DB: 'true', MONGODB_URI: 'mongodb+srv://cluster.example.invalid/db' }), /valid only with an explicit local/);
  assert.throws(() => resolveMongoConfig({ NODE_ENV: 'development', MONGODB_TARGET: 'local', ALLOW_MAIN_LOCAL_DB: 'TRUE' }), /exactly true or false/);
});

test('local mode rejects a non-loopback URI and contradictory target flags', () => {
  for (const LOCAL_MONGODB_URI of [
    'mongodb://db.example.invalid:27017/gsrtc_tracker',
    'mongodb://127.0.0.1:27018/gsrtc_tracker',
    'mongodb://127.0.0.1:27017/other_db',
    'mongodb://127.0.0.1:27017,localhost:27017/gsrtc_tracker',
  ]) {
    assert.throws(() => resolveMongoConfig({ USE_LOCAL_DB: 'true', LOCAL_MONGODB_URI }), MongoConfigurationError);
  }
  assert.throws(() => resolveMongoConfig({
    USE_LOCAL_DB: 'true',
    MONGODB_TARGET: 'atlas',
  }), MongoConfigurationError);
});

test('remote mode fails clearly when its URI is missing', () => {
  assert.throws(() => resolveMongoConfig({
    NODE_ENV: 'production',
    MONGODB_TARGET: 'atlas',
  }), /MONGODB_URI is required/);
  assert.throws(() => resolveMongoConfig({
    USE_LOCAL_DB: 'false',
  }), /MONGODB_URI is required/);
});

test('remote mode requires an explicit non-loopback URI', () => {
  assert.throws(() => resolveMongoConfig({
    USE_LOCAL_DB: 'false',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/gsrtc_tracker',
  }), /targets loopback/);
  assert.equal(resolveMongoConfig({
    NODE_ENV: 'production',
    MONGODB_TARGET: 'atlas',
    MONGODB_URI: 'mongodb+srv://cluster.example.invalid/gsrtc_tracker',
  }).mode, 'REMOTE');
});

test('local connection failure is clear and never retries with MONGODB_URI', async () => {
  const calls = [];
  const logger = { log() {}, error() {} };
  const mongooseClient = {
    async connect(uri, options) {
      calls.push({ uri, options });
      throw new Error('simulated local service unavailable');
    },
  };

  await assert.rejects(connectDB({
    env: {
      NODE_ENV: 'development',
      USE_LOCAL_DB: 'true',
      LOCAL_MONGODB_URI: DEFAULT_LOCAL_MONGODB_URI,
      ALLOW_MAIN_LOCAL_DB: 'true',
    },
    mongooseClient,
    logger,
  }), /no remote fallback was attempted/);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].uri, DEFAULT_LOCAL_MONGODB_URI);
  assert.equal(calls[0].options.dbName, 'gsrtc_tracker');
  assert.equal(calls[0].options.directConnection, true);
  assert.equal(calls[0].options.autoIndex, false);
  assert.equal(calls[0].options.autoCreate, false);
});

test('explicit non-production scratch mode resolves only its unique loopback database', async () => {
  const scratchDatabase = `gsrtc_scratch_${'a'.repeat(32)}`;
  const scratchEnv = {
    NODE_ENV: 'development',
    USE_LOCAL_DB: 'true',
    MONGODB_TARGET: 'local',
    ALLOW_LOCAL_SCRATCH_DB: 'true',
    LOCAL_SCRATCH_DATABASE: scratchDatabase,
  };
  const config = resolveMongoConfig(scratchEnv);
  assert.deepEqual(config, {
    mode: 'LOCAL_SCRATCH',
    uri: `mongodb://127.0.0.1:27017/${scratchDatabase}`,
    databaseName: scratchDatabase,
  });
  assert.equal(resolveMongoBindHost(scratchEnv), '127.0.0.1');
  assert.equal(resolveMongoBindHost({ NODE_ENV: 'development', MONGODB_TARGET: 'local', ALLOW_MAIN_LOCAL_DB: 'true', LOCAL_MONGODB_URI: DEFAULT_LOCAL_MONGODB_URI }), '127.0.0.1');

  const calls = [];
  await connectDB({
    env: { NODE_ENV: 'development', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local', ALLOW_LOCAL_SCRATCH_DB: 'true', LOCAL_SCRATCH_DATABASE: scratchDatabase },
    mongooseClient: { async connect(uri, options) { calls.push({ uri, options }); return { connection: { name: scratchDatabase } }; } },
    logger: { log() {}, error() {} },
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].uri, `mongodb://127.0.0.1:27017/${scratchDatabase}`);
  assert.equal(calls[0].options.dbName, scratchDatabase);
  assert.equal(calls[0].options.directConnection, true);
  assert.equal(calls[0].options.autoIndex, false);
  assert.equal(calls[0].options.autoCreate, false);
});

test('local development skips payment reconciliation unless explicitly enabled', () => {
  const local = resolveMongoConfig({
    NODE_ENV: 'development', MONGODB_TARGET: 'local', ALLOW_MAIN_LOCAL_DB: 'true',
    LOCAL_MONGODB_URI: DEFAULT_LOCAL_MONGODB_URI,
  });
  assert.equal(shouldRunPaymentReconciliationAtStartup({ NODE_ENV: 'development' }, { ...local, mode: 'LOCAL' }), false);
  assert.equal(shouldRunPaymentReconciliationAtStartup({ NODE_ENV: 'development', LOCAL_PAYMENT_RECONCILIATION_ENABLED: 'false' }, local), false);
  assert.equal(shouldRunPaymentReconciliationAtStartup({ NODE_ENV: 'development', LOCAL_PAYMENT_RECONCILIATION_ENABLED: 'true' }, local), true);
  assert.throws(() => shouldRunPaymentReconciliationAtStartup({ NODE_ENV: 'development', LOCAL_PAYMENT_RECONCILIATION_ENABLED: 'yes' }, local), /must be exactly true or false/);
});

test('production reconciliation behavior remains enabled regardless of the local development option', () => {
  assert.equal(shouldRunPaymentReconciliationAtStartup({ NODE_ENV: 'production', LOCAL_PAYMENT_RECONCILIATION_ENABLED: 'false' }, { mode: 'REMOTE' }), true);
});

test('local development startup guard accepts only the exact approved main database target', () => {
  const env = { NODE_ENV: 'development' };
  const main = { mode: 'LOCAL', uri: DEFAULT_LOCAL_MONGODB_URI, databaseName: 'gsrtc_tracker' };
  assert.equal(assertLocalDevelopmentMainDatabase(main, env), main);
  assert.throws(() => assertLocalDevelopmentMainDatabase({
    mode: 'LOCAL_SCRATCH', uri: 'mongodb://127.0.0.1:27017/gsrtc_scratch_example', databaseName: 'gsrtc_scratch_example',
  }, env), /requires exactly 127\.0\.0\.1:27017\/gsrtc_tracker/);
  assert.throws(() => assertLocalDevelopmentMainDatabase({
    mode: 'REMOTE', uri: 'mongodb+srv://remote.example/gsrtc_tracker', databaseName: 'gsrtc_tracker',
  }, env), /requires exactly 127\.0\.0\.1:27017\/gsrtc_tracker/);
  assert.throws(() => assertLocalDevelopmentMainDatabase({
    mode: 'LOCAL', uri: 'mongodb://localhost:27017/gsrtc_tracker', databaseName: 'gsrtc_tracker',
  }, env), /requires exactly 127\.0\.0\.1:27017\/gsrtc_tracker/);
});

test('connectDB rejects scratch and remote targets before opening a mocked connection', async () => {
  const attempts = [];
  const mongooseClient = { async connect(...args) { attempts.push(args); } };
  const scratchEnv = {
    NODE_ENV: 'development', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local',
    ALLOW_LOCAL_SCRATCH_DB: 'true', LOCAL_SCRATCH_DATABASE: `gsrtc_scratch_${'e'.repeat(32)}`,
  };
  await assert.rejects(connectDB({ env: scratchEnv, mongooseClient, logger: { log() {}, error() {} }, requireLocalDevelopmentMainDatabase: true }), /requires exactly 127\.0\.0\.1:27017\/gsrtc_tracker/);
  const remoteEnv = {
    NODE_ENV: 'development', USE_LOCAL_DB: 'false', MONGODB_TARGET: 'atlas',
    MONGODB_URI: 'mongodb+srv://remote.example/gsrtc_tracker',
  };
  await assert.rejects(connectDB({ env: remoteEnv, mongooseClient, logger: { log() {}, error() {} }, requireLocalDevelopmentMainDatabase: true }), /requires exactly 127\.0\.0\.1:27017\/gsrtc_tracker/);
  assert.equal(attempts.length, 0);
});

test('connectDB passes the exact approved main config to a mocked connection', async () => {
  const attempts = [];
  const env = {
    NODE_ENV: 'development', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local',
    ALLOW_MAIN_LOCAL_DB: 'true', LOCAL_MONGODB_URI: DEFAULT_LOCAL_MONGODB_URI,
    MONGODB_URI: 'mongodb+srv://placeholder.invalid/unused-remote-db',
  };
  const result = { connection: { name: 'gsrtc_tracker' } };
  await connectDB({
    env,
    requireLocalDevelopmentMainDatabase: true,
    mongooseClient: { async connect(uri, options) { attempts.push({ uri, options }); return result; } },
    logger: { log() {}, error() {} },
  });
  assert.equal(attempts.length, 1);
  assert.equal(attempts[0].uri, DEFAULT_LOCAL_MONGODB_URI);
  assert.equal(attempts[0].options.dbName, 'gsrtc_tracker');
});

test('scratch mode fails closed for production, implicit local mode, and unsafe database names', () => {
  const base = { USE_LOCAL_DB: 'true', ALLOW_LOCAL_SCRATCH_DB: 'true', LOCAL_SCRATCH_DATABASE: `gsrtc_scratch_${'b'.repeat(32)}` };
  assert.throws(() => resolveMongoConfig({ ...base, MONGODB_TARGET: 'local', NODE_ENV: 'production' }), /development or test/);
  assert.throws(() => resolveMongoConfig({ ...base, MONGODB_TARGET: 'local', NODE_ENV: ' Production ' }), /development or test/);
  assert.throws(() => resolveMongoConfig({ NODE_ENV: 'development', ALLOW_LOCAL_SCRATCH_DB: 'true', LOCAL_SCRATCH_DATABASE: base.LOCAL_SCRATCH_DATABASE }), /explicit USE_LOCAL_DB or MONGODB_TARGET/);
  assert.throws(() => resolveMongoConfig({ NODE_ENV: 'development', USE_LOCAL_DB: 'true', ALLOW_LOCAL_SCRATCH_DB: 'true', LOCAL_SCRATCH_DATABASE: base.LOCAL_SCRATCH_DATABASE }), /exact USE_LOCAL_DB=true and MONGODB_TARGET=local/);
  for (const LOCAL_SCRATCH_DATABASE of ['gsrtc_tracker', 'gsrtc_scratch_existing', `gsrtc_scratch_${'A'.repeat(32)}`]) {
    assert.throws(() => resolveMongoConfig({ ...base, MONGODB_TARGET: 'local', NODE_ENV: 'development', LOCAL_SCRATCH_DATABASE }), /unique gsrtc_scratch_/);
  }
  assert.throws(() => resolveMongoConfig({ ...base, MONGODB_TARGET: 'local', NODE_ENV: 'development', LOCAL_MONGODB_URI: 'mongodb://127.0.0.1:27017/gsrtc_tracker' }), /conflicts/);
  assert.throws(() => resolveMongoConfig({ ...base, MONGODB_TARGET: 'local', NODE_ENV: 'development', MONGODB_URI: 'mongodb+srv://placeholder.invalid/db' }), /MONGODB_URI must be unset/);
  assert.throws(() => resolveMongoConfig({ ...base, NODE_ENV: 'development' }), /exact USE_LOCAL_DB=true and MONGODB_TARGET=local/);
  assert.throws(() => resolveMongoConfig({ ...base, MONGODB_TARGET: 'atlas', NODE_ENV: 'development' }), /conflicts/);
  assert.throws(() => resolveMongoConfig({ USE_LOCAL_DB: 'true', LOCAL_SCRATCH_DATABASE: base.LOCAL_SCRATCH_DATABASE }), /requires ALLOW_LOCAL_SCRATCH_DB/);
});

test('demo startup refuses malformed scratch names before any connection', () => {
  assert.throws(() => resolveBackendStartupConfig({
    NODE_ENV: 'development', DEMO_PAYMENTS_ENABLED: 'true', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local',
    ALLOW_LOCAL_SCRATCH_DB: 'true', LOCAL_SCRATCH_DATABASE: 'gsrtc_scratch_invalid',
  }), /unique gsrtc_scratch_/);
});

test('demo startup accepts only the explicitly selected approved loopback scratch target', () => {
  const scratchDatabase = `gsrtc_scratch_${'d'.repeat(32)}`;
  const config = resolveBackendStartupConfig({
    NODE_ENV: 'development', DEMO_PAYMENTS_ENABLED: 'true', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local',
    ALLOW_LOCAL_SCRATCH_DB: 'true', LOCAL_SCRATCH_DATABASE: scratchDatabase,
  });
  assert.equal(config.mode, 'LOCAL_SCRATCH');
  assert.equal(config.uri, `mongodb://127.0.0.1:27017/${scratchDatabase}`);
  assert.equal(resolveMongoBindHost({
    NODE_ENV: 'development', DEMO_PAYMENTS_ENABLED: 'true', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local',
    ALLOW_LOCAL_SCRATCH_DB: 'true', LOCAL_SCRATCH_DATABASE: scratchDatabase,
  }), '127.0.0.1');
});

test('development main-local demo payment requires a separate explicit opt-in and exact URI', () => {
  const main = {
    NODE_ENV: 'development', DEMO_PAYMENTS_ENABLED: 'true', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local',
    ALLOW_MAIN_LOCAL_DB: 'true', ALLOW_MAIN_LOCAL_DEMO_PAYMENTS: 'true', LOCAL_MONGODB_URI: DEFAULT_LOCAL_MONGODB_URI,
  };
  const config = resolveBackendStartupConfig(main);
  assert.equal(config.mode, 'LOCAL');
  assert.equal(config.uri, 'mongodb://127.0.0.1:27017/gsrtc_tracker');
  assert.throws(() => resolveBackendStartupConfig({ ...main, NODE_ENV: 'production' }), /development/);
  assert.throws(() => resolveBackendStartupConfig({ ...main, ALLOW_MAIN_LOCAL_DEMO_PAYMENTS: 'false' }), /ALLOW_MAIN_LOCAL_DB cannot be combined/);
  assert.throws(() => resolveBackendStartupConfig({ ...main, LOCAL_MONGODB_URI: 'mongodb://localhost:27017/gsrtc_tracker' }), /only 127.0.0.1/);
  assert.throws(() => resolveBackendStartupConfig({ ...main, DEMO_REVIEW_MODE: 'true' }), /ALLOW_MAIN_LOCAL_DB cannot be combined/);
});

let failed = 0;
for (const { name, fn } of checks) {
  try {
    await fn();
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}: ${error?.message || 'assertion failed'}`);
  }
}

if (failed) {
  console.error(`${failed}/${checks.length} MongoDB configuration checks failed.`);
  process.exitCode = 1;
} else {
  console.log(`${checks.length}/${checks.length} MongoDB configuration checks passed.`);
}
