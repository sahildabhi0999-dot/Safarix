import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { resolveDemoPaymentStartupConfig } from '../config/dbConfig.js';
import { isDemoPaymentEnabled } from '../payments/demoPaymentService.js';

const config = resolveDemoPaymentStartupConfig(process.env);
if (!config || config.mode !== 'LOCAL_SCRATCH') throw new Error('Demo-payment target verification requires the explicitly enabled loopback scratch target; no connection attempted.');
assert.equal(config.mode, 'LOCAL_SCRATCH', 'backend must resolve only to an explicitly selected local scratch target');
assert.match(config.databaseName, /^gsrtc_scratch_[a-f0-9]{32}$/);
assert.notEqual(config.databaseName, 'gsrtc_tracker');

try {
  await mongoose.connect(config.uri, { dbName: config.databaseName, directConnection: true, autoIndex: false, serverSelectionTimeoutMS: 5000 });
  const connection = mongoose.connection;
  assert.equal(connection.host, '127.0.0.1');
  assert.equal(Number(connection.port), 27017);
  assert.equal(connection.name, config.databaseName);
  assert.equal(connection.client?.options?.directConnection, true);
  assert.equal(isDemoPaymentEnabled(process.env, connection), true);
  const collections = await connection.db.listCollections({}, { nameOnly: true }).toArray();
  assert.equal(collections.length, 0, 'scratch database must be fresh before the backend starts');
  console.log(`SAFE SCRATCH TARGET VERIFIED: ${config.mode} 127.0.0.1:27017/${config.databaseName}; no existing collections; demo payment enabled.`);
} finally {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}
