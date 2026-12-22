import assert from 'node:assert/strict';
import {
  assertSafePaymentAuditConnection,
  auditPaymentRecords,
  PaymentAuditSafetyError,
  resolvePaymentAuditTarget,
} from '../payments/paymentReconciliationAudit.js';

const pass = [];
const check = (label, callback) => {
  callback();
  pass.push(label);
  console.log(`PASS ${label}`);
};
const hasCategory = (result, category) => result.findings.some((finding) => finding.category === category);
const baseline = () => ({
  payments: [{ _id: 'payment-1', bookingId: 'booking-1', paymentMethod: 'RAZORPAY', transactionId: 'RAZORPAY_provider-payment-1', status: 'PAID' }],
  attempts: [{ _id: 'attempt-1', bookingId: 'booking-1', status: 'CONFIRMED', outcome: 'CAPTURED', providerPaymentId: 'provider-payment-1', capturedAt: new Date('2026-01-01T00:00:00Z') }],
  bookings: [{ _id: 'booking-1', status: 'CONFIRMED', pnr: 'PRIVATE-PNR-NOT-OUTPUT' }],
  tickets: [{ _id: 'ticket-1', bookingId: 'booking-1', ticketNumber: 'T-PRIVATE-PNR-NOT-OUTPUT', ticketCategory: 'INTERCITY', status: 'ISSUED' }],
  webhookEvents: [{ _id: 'event-1', provider: 'RAZORPAY', eventId: 'provider-event-1', state: 'PROCESSED' }],
});

check('consistent confirmed capture with one issued ticket produces no findings', () => {
  const result = auditPaymentRecords(baseline());
  assert.equal(result.dryRun, true);
  assert.equal(result.summary.findingCount, 0);
});

check('a correctly issued LOCAL ticket is eligible for a confirmed booking', () => {
  const data = baseline();
  data.tickets[0].ticketCategory = 'LOCAL';
  assert.equal(auditPaymentRecords(data).summary.findingCount, 0);
});

check('detects captured or paid value with a missing booking', () => {
  const data = baseline();
  data.bookings = [];
  const result = auditPaymentRecords(data);
  assert.ok(hasCategory(result, 'CAPTURED_OR_PAID_PAYMENT_BOOKING_MISSING'));
});

check('detects captured or paid value on a booking not confirmed', () => {
  const data = baseline();
  data.bookings[0].status = 'PENDING';
  assert.ok(hasCategory(auditPaymentRecords(data), 'CAPTURED_OR_PAID_BOOKING_NOT_CONFIRMED'));
});

check('detects confirmed paid booking without ticket', () => {
  const data = baseline();
  data.tickets = [];
  assert.ok(hasCategory(auditPaymentRecords(data), 'CONFIRMED_PAYMENT_BOOKING_TICKET_MISSING'));
});

check('detects incomplete, canceled, or mismatched confirmed ticket', () => {
  const data = baseline();
  data.tickets[0].status = 'CANCELLED';
  assert.ok(hasCategory(auditPaymentRecords(data), 'CONFIRMED_PAYMENT_BOOKING_TICKET_INCOMPLETE'));
});

check('detects captured attempt without its PAID payment record', () => {
  const data = baseline();
  data.payments = [];
  assert.ok(hasCategory(auditPaymentRecords(data), 'CAPTURED_ATTEMPT_WITHOUT_PAID_PAYMENT_RECORD'));
});

check('detects PAID Razorpay record without captured attempt', () => {
  const data = baseline();
  data.attempts = [];
  assert.ok(hasCategory(auditPaymentRecords(data), 'RAZORPAY_PAID_PAYMENT_WITHOUT_CAPTURED_ATTEMPT'));
});

check('detects multiple PAID records and captured attempts per booking', () => {
  const data = baseline();
  data.payments.push({ ...data.payments[0], _id: 'payment-2', transactionId: 'RAZORPAY_provider-payment-2' });
  data.attempts.push({ ...data.attempts[0], _id: 'attempt-2', providerPaymentId: 'provider-payment-2' });
  const result = auditPaymentRecords(data);
  assert.ok(hasCategory(result, 'MULTIPLE_PAID_PAYMENT_RECORDS'));
  assert.ok(hasCategory(result, 'MULTIPLE_CAPTURED_ATTEMPTS'));
});

check('detects multiple ticket documents linked to one booking', () => {
  const data = baseline();
  data.tickets.push({ ...data.tickets[0], _id: 'ticket-2' });
  assert.ok(hasCategory(auditPaymentRecords(data), 'MULTIPLE_TICKETS_FOR_BOOKING'));
});

check('detects ticket document attached to a nonconfirmed booking', () => {
  const data = baseline();
  data.bookings[0].status = 'EXPIRED';
  assert.ok(hasCategory(auditPaymentRecords(data), 'NONCONFIRMED_BOOKING_HAS_TICKET'));
});

check('detects missing capture metadata', () => {
  const data = baseline();
  data.attempts[0].providerPaymentId = null;
  data.attempts[0].capturedAt = null;
  assert.ok(hasCategory(auditPaymentRecords(data), 'CAPTURED_ATTEMPT_METADATA_INCOMPLETE'));
});

check('detects unfinished webhook retry/received states without exposing event payloads', () => {
  const data = baseline();
  data.webhookEvents = [
    { _id: 'event-retry', provider: 'RAZORPAY', eventId: 'private-provider-id', state: 'RETRY', safeErrorCode: 'RETRY' },
    { _id: 'event-received', provider: 'RAZORPAY', eventId: 'private-provider-id-2', state: 'RECEIVED' },
  ];
  const result = auditPaymentRecords(data);
  assert.equal(result.scanned.unfinishedWebhookEvents, 2);
  assert.ok(hasCategory(result, 'WEBHOOK_EVENT_UNFINISHED'));
  assert.equal(JSON.stringify(result).includes('private-provider-id'), false);
  assert.equal(JSON.stringify(result).includes('safeErrorCode'), false);
});

check('detects duplicate webhook event documents despite the intended unique index', () => {
  const data = baseline();
  data.webhookEvents.push({ _id: 'event-duplicate', provider: 'RAZORPAY', eventId: 'provider-event-1', state: 'PROCESSED' });
  assert.ok(hasCategory(auditPaymentRecords(data), 'DUPLICATE_WEBHOOK_EVENT_RECORDS'));
});

check('resolves the configured Atlas URI and fixed gsrtc_tracker database', () => {
  const target = resolvePaymentAuditTarget({ ATLAS_MONGODB_URI: 'mongodb+srv://user:pass@cluster.example.invalid/gsrtc_tracker' });
  assert.equal(target.expectedDatabase, 'gsrtc_tracker');
  assert.match(target.uri, /^mongodb\+srv:/);
  assert.throws(() => resolvePaymentAuditTarget({ ATLAS_MONGODB_URI: '' }), PaymentAuditSafetyError);
});

check('refuses local Atlas targets and obsolete local-selection flags', () => {
  assert.throws(() => resolvePaymentAuditTarget({ ATLAS_MONGODB_URI: 'mongodb://localhost/gsrtc_tracker' }), PaymentAuditSafetyError);
  assert.throws(() => resolvePaymentAuditTarget({ ATLAS_MONGODB_URI: 'mongodb+srv://cluster.example.invalid/gsrtc_tracker', USE_LOCAL_DB: 'true' }), PaymentAuditSafetyError);
});

check('verifies actual database name and remote Atlas topology after connection', () => {
  const atlas = {
    name: 'gsrtc_tracker',
    host: 'cluster-shard-00-00.example.invalid',
    client: { topology: { description: { servers: new Map([['cluster-shard-00-00.example.invalid:27017', {}], ['cluster-shard-00-01.example.invalid:27017', {}]]) } } },
  };
  assert.deepEqual(assertSafePaymentAuditConnection(atlas), { host: 'cluster-shard-00-00.example.invalid', database: 'gsrtc_tracker' });
  assert.throws(() => assertSafePaymentAuditConnection({ ...atlas, name: 'other_db' }), PaymentAuditSafetyError);
  assert.throws(() => assertSafePaymentAuditConnection({ ...atlas, host: 'localhost' }), PaymentAuditSafetyError);
  assert.throws(() => assertSafePaymentAuditConnection({ ...atlas, client: { topology: { description: { servers: new Map([['cluster.example.invalid:27017', {}], ['127.0.0.1:27017', {}]]) } } } }), PaymentAuditSafetyError);
});

console.log(`\n${pass.length}/${pass.length} payment reconciliation audit checks passed (synthetic fixtures and mocked connection metadata only; no database or provider access).`);
