import assert from 'node:assert/strict';
import { connectDB } from './db.js';
import {
  DATABASE_NAME,
  MongoConfigurationError,
  resolveBackendStartupConfig,
  resolveDemoPaymentStartupConfig,
  resolveMongoConfig,
  shouldRunPaymentReconciliationAtStartup,
} from './dbConfig.js';

const atlasUri = 'mongodb+srv://user:password@cluster.example.invalid/gsrtc_tracker';
const checks = [];
const test = (name, fn) => checks.push({ name, fn });

test('all environments select Atlas without target flags', () => {
  for (const NODE_ENV of ['development', 'test', 'production', undefined]) {
    assert.deepEqual(resolveBackendStartupConfig({ NODE_ENV, ATLAS_MONGODB_URI: atlasUri }), {
      mode: 'ATLAS', uri: atlasUri, databaseName: DATABASE_NAME,
    });
  }
});

test('missing or malformed Atlas URI fails clearly without exposing its value', () => {
  assert.throws(() => resolveMongoConfig({}), /ATLAS_MONGODB_URI is required/);
  for (const ATLAS_MONGODB_URI of ['', 'not-a-uri', 'mongodb://']) {
    assert.throws(() => resolveMongoConfig({ ATLAS_MONGODB_URI }), MongoConfigurationError);
  }
  const secret = 'private-example-password';
  assert.throws(() => resolveMongoConfig({ ATLAS_MONGODB_URI: `invalid-${secret}` }), (error) => {
    assert.equal(error.message.includes(secret), false);
    return error instanceof MongoConfigurationError;
  });
});

test('Atlas URI cannot point at localhost or an IPv4 loopback address', () => {
  for (const host of ['localhost', 'app.localhost', '127.0.0.1', '127.22.1.5', '[::1]']) {
    assert.throws(() => resolveMongoConfig({ ATLAS_MONGODB_URI: `mongodb://user:pass@${host}:27017/gsrtc_tracker` }), /remote Atlas host/);
  }
});

test('legacy target and local fallback variables are rejected', () => {
  for (const name of [
    'USE_LOCAL_DB', 'LOCAL_MONGODB_URI', 'MONGODB_TARGET', 'MONGODB_URI',
    'ALLOW_MAIN_LOCAL_DB', 'ALLOW_LOCAL_SCRATCH_DB', 'LOCAL_SCRATCH_DATABASE',
    'LOCAL_PAYMENT_RECONCILIATION_ENABLED', 'ALLOW_MAIN_LOCAL_DEMO_PAYMENTS',
  ]) {
    assert.throws(() => resolveMongoConfig({ ATLAS_MONGODB_URI: atlasUri, [name]: 'true' }), new RegExp(name));
  }
});

test('connectDB passes only the Atlas URI and fixed database name to Mongoose', async () => {
  const calls = [];
  const mongooseClient = {
    connect: async (...args) => {
      calls.push(args);
      return { connection: { name: DATABASE_NAME } };
    },
  };
  const logs = [];
  const logger = { log: (line) => logs.push(line), error: (line) => logs.push(line) };

  await connectDB({ env: { NODE_ENV: 'development', ATLAS_MONGODB_URI: atlasUri }, mongooseClient, logger });

  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], atlasUri);
  assert.deepEqual(calls[0][1], {
    dbName: DATABASE_NAME, autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 5000,
  });
  assert.equal(logs.join('\n').includes('password'), false);
  assert.equal(logs.join('\n').includes(atlasUri), false);
});

test('Atlas connection failure reports a safe error and does not disclose the URI', async () => {
  const secret = 'do-not-print-this-password';
  const uri = `mongodb+srv://user:${secret}@cluster.example.invalid/gsrtc_tracker`;
  const logger = { log() {}, error() {} };
  await assert.rejects(connectDB({
    env: { NODE_ENV: 'test', ATLAS_MONGODB_URI: uri },
    mongooseClient: { connect: async () => { throw new Error(uri); } },
    logger,
  }), (error) => {
    assert.match(error.message, /Failed to connect to MongoDB Atlas/);
    assert.equal(error.message.includes(secret), false);
    return true;
  });
});

test('payment reconciliation and demo payment flags retain explicit safe behavior', () => {
  assert.equal(shouldRunPaymentReconciliationAtStartup({}), false);
  assert.equal(shouldRunPaymentReconciliationAtStartup({ NODE_ENV: 'development' }), false);
  assert.equal(shouldRunPaymentReconciliationAtStartup({ NODE_ENV: 'production' }), true);
  assert.equal(shouldRunPaymentReconciliationAtStartup({ NODE_ENV: 'test' }), false);
  assert.equal(shouldRunPaymentReconciliationAtStartup({ NODE_ENV: 'development', PAYMENT_RECONCILIATION_ENABLED: 'true' }), true);
  assert.equal(shouldRunPaymentReconciliationAtStartup({ PAYMENT_RECONCILIATION_ENABLED: 'false' }), false);
  assert.throws(() => shouldRunPaymentReconciliationAtStartup({ PAYMENT_RECONCILIATION_ENABLED: 'yes' }), /exactly true or false/);
  assert.equal(resolveDemoPaymentStartupConfig({ NODE_ENV: 'development', DEMO_PAYMENTS_ENABLED: 'false' }), null);
  assert.throws(() => resolveDemoPaymentStartupConfig({ NODE_ENV: 'development', DEMO_PAYMENTS_ENABLED: 'true', ATLAS_MONGODB_URI: atlasUri }), /explicit shared-database write opt-in/);
  assert.equal(resolveDemoPaymentStartupConfig({ NODE_ENV: 'development', DEMO_PAYMENTS_ENABLED: 'true', ALLOW_SHARED_ATLAS_DEMO_WRITES: 'true', ATLAS_MONGODB_URI: atlasUri }).mode, 'ATLAS');
  assert.throws(() => resolveDemoPaymentStartupConfig({ NODE_ENV: 'production', DEMO_PAYMENTS_ENABLED: 'true', ALLOW_SHARED_ATLAS_DEMO_WRITES: 'true', ATLAS_MONGODB_URI: atlasUri }), /development or test/);
});

for (const { name, fn } of checks) {
  await fn();
  console.log(`✅ ${name}`);
}
console.log(`\n${checks.length} Atlas-only database configuration checks passed.`);
