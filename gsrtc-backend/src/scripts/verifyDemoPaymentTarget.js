import assert from 'node:assert/strict';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { resolveDemoPaymentStartupConfig } from '../config/dbConfig.js';
import { isDemoPaymentEnabled } from '../payments/demoPaymentService.js';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
const config = resolveDemoPaymentStartupConfig(process.env);
if (!config) throw new Error('DEMO_PAYMENTS_ENABLED=true is required for this read-only target check.');

try {
  await mongoose.connect(config.uri, {
    dbName: config.databaseName,
    autoIndex: false,
    autoCreate: false,
    serverSelectionTimeoutMS: 5000,
  });
  const connection = mongoose.connection;
  assert.equal(connection.name, config.databaseName);
  assert.equal(isDemoPaymentEnabled(process.env, connection), true);
  console.log(`Atlas demo-payment target verified: database=${connection.name}; enabled=true. No database writes were attempted.`);
} finally {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}
