import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import {
  assertSafePaymentAuditConnection,
  auditPaymentRecords,
  resolvePaymentAuditTarget,
} from '../payments/paymentReconciliationAudit.js';

const envPath = fileURLToPath(new URL('../../.env', import.meta.url));

const readAll = (db, collectionName, projection) => db.collection(collectionName)
  .find({}, { projection })
  .toArray();

export async function runPaymentReconciliationDryRun(env = process.env) {
  const target = resolvePaymentAuditTarget(env);
  try {
    await mongoose.connect(target.uri, {
      dbName: target.expectedDatabase,
      directConnection: true,
      autoIndex: false,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
    });
  } catch {
    throw new Error('Local MongoDB connection failed; no reconciliation audit was completed.');
  }

  try {
    const actual = assertSafePaymentAuditConnection(mongoose.connection);
    const db = mongoose.connection.db;
    const [payments, attempts, bookings, tickets, webhookEvents] = await Promise.all([
      readAll(db, 'payments', { bookingId: 1, paymentMethod: 1, transactionId: 1, status: 1 }),
      readAll(db, 'payment_attempts', { bookingId: 1, status: 1, outcome: 1, providerPaymentId: 1, capturedAt: 1 }),
      readAll(db, 'bookings', { status: 1, pnr: 1 }),
      readAll(db, 'tickets', { bookingId: 1, ticketNumber: 1, ticketCategory: 1, status: 1 }),
      readAll(db, 'payment_webhook_events', { provider: 1, eventId: 1, state: 1 }),
    ]);
    const result = auditPaymentRecords({ payments, attempts, bookings, tickets, webhookEvents });
    return {
      mode: 'READ_ONLY_DRY_RUN',
      database: actual.database,
      host: actual.host,
      ...result,
    };
  } catch {
    throw new Error('Local read-only reconciliation query failed; no audit report was produced.');
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
}

async function main() {
  dotenv.config({ path: envPath, quiet: true });
  try {
    const result = await runPaymentReconciliationDryRun(process.env);
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    const message = error?.name === 'PaymentAuditSafetyError'
      ? error.message
      : error?.message === 'Local MongoDB connection failed; no reconciliation audit was completed.'
        ? error.message
        : error?.message === 'Local read-only reconciliation query failed; no audit report was produced.'
          ? error.message
          : 'Payment reconciliation audit refused; no changes were made.';
    console.error(message);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
