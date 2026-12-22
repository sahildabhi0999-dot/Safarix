import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { resolveMongoConfig } from '../config/dbConfig.js';
import { Booking, BookingSeat, Payment, PaymentAttempt, PaymentWebhookEvent, Schedule, Ticket } from '../models/index.js';
import { createPaymentLifecycleService } from '../payments/paymentLifecycleService.js';
import { mongoosePaymentStore } from '../payments/mongoosePaymentStore.js';

const passes = [];
const record = (label, callback) => {
  callback();
  passes.push(label);
  console.log(`PASS ${label}`);
};
const webhookSecret = 'phase5e-scratch-only-webhook-secret';
const makeSignedEvent = (eventId, payment) => {
  created.eventIds.push(eventId);
  const body = { event: 'payment.captured', payload: { payment: { entity: { id: payment.id, order_id: payment.order_id, amount: payment.amount, currency: payment.currency, status: 'captured' } } } };
  const rawBody = Buffer.from(JSON.stringify(body));
  const signature = createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  return { rawBody, signature, eventId, body };
};
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const config = resolveMongoConfig(process.env);
if (config.mode !== 'LOCAL_SCRATCH' || config.uri !== `mongodb://127.0.0.1:27017/${config.databaseName}` || !/^gsrtc_scratch_[a-f0-9]{32}$/.test(config.databaseName)) {
  throw new Error('Webhook integration requires an explicitly selected loopback scratch database; no connection attempted.');
}

const scratchDbName = config.databaseName;
const created = { scheduleIds: [], bookingIds: [], seatIds: [], eventIds: [], paymentTransactionIds: [], ticketNumbers: [] };
let connected = false;
let writesStarted = false;
let testError = null;
let orderCounter = 0;
let providerFetches = 0;
const syntheticPayments = new Map();

const assertConnectionTarget = () => {
  const conn = mongoose.connection;
  assert.equal(conn.readyState, 1);
  assert.equal(conn.host, '127.0.0.1');
  assert.equal(Number(conn.port), 27017);
  assert.equal(conn.name, scratchDbName);
  assert.equal(conn.db.databaseName, scratchDbName);
};

const newProvider = () => ({
  configured: () => true,
  keyId: () => 'rzp_test_phase5e_mock',
  webhookSecret: () => webhookSecret,
  async createOrder(order) {
    orderCounter += 1;
    return { id: `order_phase5e_${orderCounter}`, amount: order.amount, currency: order.currency };
  },
  async fetchPayment(paymentId) {
    providerFetches += 1;
    const payment = syntheticPayments.get(paymentId);
    if (!payment) throw new Error('mock payment missing');
    return { ...payment };
  },
});

const createFlow = async (suffix) => {
  const scheduleId = new mongoose.Types.ObjectId();
  const bookingId = new mongoose.Types.ObjectId();
  const busId = new mongoose.Types.ObjectId();
  const routeId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const pnr = `P5E${suffix}${randomBytes(3).toString('hex').toUpperCase()}`;
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
  const schedule = await Schedule.create({ _id: scheduleId, busId, routeId, travelDate: '2026-10-15', departureTime: '10:00', arrivalTime: '12:00', baseFare: 125, totalSeats: 40, availableSeats: 39 });
  const booking = await Booking.create({ _id: bookingId, pnr, userId, scheduleId, busId, routeId, boardingPoint: 'Scratch Start', destination: 'Scratch End', journeyDate: '2026-10-15', departureTime: '10:00', totalAmount: 125, status: 'PENDING', holdExpiresAt: expiresAt, seats: ['1A'] });
  const seat = await BookingSeat.create({ bookingId, scheduleId, seatNumber: '1A', status: 'HELD', holdExpiresAt: expiresAt });
  created.scheduleIds.push(schedule._id); created.bookingIds.push(booking._id); created.seatIds.push(seat._id); created.ticketNumbers.push(`T-${pnr}`);
  const provider = newProvider();
  const service = createPaymentLifecycleService({ store: mongoosePaymentStore, provider, env: { RAZORPAY_KEY_SECRET: 'phase5e-checkout-mock-secret' } });
  const order = await service.start({ bookingId, userId });
  const payment = { id: `pay_phase5e_${suffix}_${randomBytes(3).toString('hex')}`, order_id: order.orderId, amount: order.amount, currency: order.currency, status: 'captured', created_at: Math.floor(Date.now() / 1000) };
  syntheticPayments.set(payment.id, payment);
  created.paymentTransactionIds.push(`RAZORPAY_${payment.id}`);
  return { booking, schedule, seat, provider, service, order, payment, userId };
};

const requireIndexes = async (collection, expectedKeys, expectedPartial) => {
  const indexes = await collection.listIndexes().toArray();
  return indexes.some((index) => index.unique === true
    && JSON.stringify(index.key) === JSON.stringify(expectedKeys)
    && (!expectedPartial || JSON.stringify(index.partialFilterExpression) === JSON.stringify(expectedPartial)));
};

try {
  await mongoose.connect(config.uri, { dbName: scratchDbName, directConnection: true, autoIndex: false, serverSelectionTimeoutMS: 5000 });
  connected = true;
  assertConnectionTarget();
  const names = (await mongoose.connection.db.admin().listDatabases({ nameOnly: true })).databases.map((row) => row.name);
  assert.equal(names.includes(scratchDbName), false, 'random scratch database must not exist before this test writes');
  console.log(`SCRATCH TARGET VERIFIED: 127.0.0.1:27017/${scratchDbName}; database absent before writes.`);

  // Only the fresh scratch database is indexed. Index declarations are the same
  // model definitions used by the application; no index is altered or dropped.
  writesStarted = true;
  await Promise.all([Booking.createIndexes(), BookingSeat.createIndexes(), Schedule.createIndexes(), PaymentAttempt.createIndexes(), PaymentWebhookEvent.createIndexes(), Payment.createIndexes(), Ticket.createIndexes()]);
} catch (error) {
  testError = error;
}

if (!testError) {
  try {
    const indexesOk = await Promise.all([
      requireIndexes(PaymentWebhookEvent.collection, { provider: 1, eventId: 1 }),
      requireIndexes(PaymentAttempt.collection, { bookingId: 1 }),
      requireIndexes(PaymentAttempt.collection, { idempotencyKey: 1 }),
      requireIndexes(PaymentAttempt.collection, { providerOrderId: 1 }, { providerOrderId: { $type: 'string' } }),
      requireIndexes(PaymentAttempt.collection, { providerPaymentId: 1 }, { providerPaymentId: { $type: 'string' } }),
      requireIndexes(Payment.collection, { transactionId: 1 }),
      requireIndexes(Ticket.collection, { ticketNumber: 1 }),
      requireIndexes(BookingSeat.collection, { scheduleId: 1, seatNumber: 1 }),
    ]);
    assert.ok(indexesOk.every(Boolean), 'one or more required unique indexes are missing');
    record('required unique indexes verified by MongoDB listIndexes', () => assert.ok(indexesOk.every(Boolean)));

    const sequential = await createFlow('SEQ');
    const sequentialEvent = makeSignedEvent('evt_phase5e_sequential', sequential.payment);
    const first = await sequential.service.handleWebhook(sequentialEvent);
    const eventAfterFirst = await PaymentWebhookEvent.findOne({ eventId: sequentialEvent.eventId }).lean();
    const bookingAfterFirst = await Booking.findById(sequential.booking._id).lean();
    const fetchCountAfterFirst = providerFetches;
    const second = await sequential.service.handleWebhook(sequentialEvent);
    const bookingAfterDuplicate = await Booking.findById(sequential.booking._id).lean();
    record('sequential duplicate is acknowledged from persisted PROCESSED state without repeating effects', () => {
      assert.equal(first.status, 'CONFIRMED'); assert.equal(eventAfterFirst.state, 'PROCESSED');
      assert.equal(second.duplicate, true); assert.equal(providerFetches, fetchCountAfterFirst);
      assert.equal(String(bookingAfterDuplicate.updatedAt), String(bookingAfterFirst.updatedAt));
    });
    assert.equal(await Payment.countDocuments({ bookingId: sequential.booking._id }), 1);
    assert.equal(await Ticket.countDocuments({ bookingId: sequential.booking._id }), 1);
    record('sequential duplicate leaves one persisted payment and one ticket', () => {});

    const concurrent = await createFlow('CON');
    let providerEntered;
    let releaseProvider;
    const entered = new Promise((resolve) => { providerEntered = resolve; });
    const gate = new Promise((resolve) => { releaseProvider = resolve; });
    concurrent.provider.fetchPayment = async (paymentId) => {
      providerFetches += 1; providerEntered(); await gate;
      const result = syntheticPayments.get(paymentId);
      if (!result) throw new Error('mock payment missing');
      return { ...result };
    };
    const concurrentEvent = makeSignedEvent('evt_phase5e_concurrent', concurrent.payment);
    const firstDelivery = concurrent.service.handleWebhook(concurrentEvent);
    await Promise.race([entered, delay(10000).then(() => { throw new Error('concurrent provider fetch did not start'); })]);
    let activeResult;
    try {
      await concurrent.service.handleWebhook(concurrentEvent);
    } catch (error) {
      activeResult = error;
    }
    releaseProvider();
    const firstConcurrent = await firstDelivery;
    const concurrentState = await PaymentWebhookEvent.findOne({ eventId: concurrentEvent.eventId }).lean();
    record('simultaneous identical deliveries allow only one active lease owner and preserve retry response', () => {
      assert.equal(activeResult?.status, 503); assert.equal(activeResult?.code, 'WEBHOOK_PROCESSING');
      assert.equal(firstConcurrent.status, 'CONFIRMED'); assert.equal(concurrentState.state, 'PROCESSED');
      assert.equal(concurrentState.processingAttempts, 1);
    });
    assert.equal(await Ticket.countDocuments({ bookingId: concurrent.booking._id }), 1);
    assert.equal(await Payment.countDocuments({ bookingId: concurrent.booking._id }), 1);
    record('concurrent delivery persists one booking confirmation, payment, and ticket', () => {});

    const transient = await createFlow('RETRY');
    let failOnce = true;
    const transientFetch = transient.provider.fetchPayment.bind(transient.provider);
    transient.provider.fetchPayment = async (paymentId) => {
      if (failOnce) { failOnce = false; providerFetches += 1; throw new Error('synthetic transient fetch failure'); }
      return transientFetch(paymentId);
    };
    const retryEvent = makeSignedEvent('evt_phase5e_retry', transient.payment);
    let retryError;
    try { await transient.service.handleWebhook(retryEvent); } catch (error) { retryError = error; }
    const retryState = await PaymentWebhookEvent.findOne({ eventId: retryEvent.eventId }).lean();
    assert.equal(retryError?.status, 502); assert.equal(retryState.state, 'RETRY');
    const resumed = await transient.service.handleWebhook(retryEvent);
    const resumedState = await PaymentWebhookEvent.findOne({ eventId: retryEvent.eventId }).lean();
    record('persisted RETRY event is reclaimed after a transient provider lookup failure', () => {
      assert.equal(resumed.status, 'CONFIRMED'); assert.equal(resumedState.state, 'PROCESSED');
      assert.equal(resumedState.processingAttempts, 2);
    });

    const stale = await createFlow('STALE');
    const staleEvent = makeSignedEvent('evt_phase5e_stale', stale.payment);
    const payloadHash = (await import('node:crypto')).createHash('sha256').update(staleEvent.rawBody).digest('hex');
    const staleDoc = await PaymentWebhookEvent.create({ provider: 'RAZORPAY', eventId: staleEvent.eventId, payloadHash, state: 'PROCESSING', processingToken: 'previous-process-token', processingStartedAt: new Date(Date.now() - 6 * 60 * 1000), processingAttempts: 1 });
    const persistedEventId = staleDoc._id;
    await mongoose.disconnect();
    connected = false;
    await delay(20);
    await mongoose.connect(config.uri, { dbName: scratchDbName, directConnection: true, autoIndex: false, serverSelectionTimeoutMS: 5000 });
    connected = true;
    assertConnectionTarget();
    const reloaded = await PaymentWebhookEvent.findById(persistedEventId).lean();
    assert.equal(reloaded.state, 'PROCESSING');
    const restartedService = createPaymentLifecycleService({ store: mongoosePaymentStore, provider: stale.provider, env: { RAZORPAY_KEY_SECRET: 'phase5e-checkout-mock-secret' } });
    const recovered = await restartedService.handleWebhook(staleEvent);
    const recoveredEvent = await PaymentWebhookEvent.findById(persistedEventId).lean();
    record('reloaded stale PROCESSING state is recovered after a disconnect/reconnect restart simulation', () => {
      assert.equal(recovered.status, 'CONFIRMED'); assert.equal(recoveredEvent.state, 'PROCESSED');
      assert.equal(recoveredEvent.processingAttempts, 2);
    });

    const secondCapture = { ...sequential.payment, id: 'pay_phase5e_distinct_capture' };
    syntheticPayments.set(secondCapture.id, secondCapture);
    created.paymentTransactionIds.push(`RAZORPAY_${secondCapture.id}`);
    const secondEvent = makeSignedEvent('evt_phase5e_second_capture', secondCapture);
    const secondResult = await sequential.service.handleWebhook(secondEvent);
    const sequentialAttempt = await PaymentAttempt.findOne({ bookingId: sequential.booking._id }).lean();
    record('distinct second capture is persisted for reconciliation without replacing first ID or issuing another ticket', () => {
      assert.equal(secondResult.status, 'REVIEW'); assert.equal(secondResult.reconciliationRequired, true);
      assert.equal(sequentialAttempt.status, 'REVIEW');
      assert.equal(sequentialAttempt.safeErrorCode, 'MULTIPLE_CAPTURED_PAYMENTS_REQUIRES_RECONCILIATION');
      assert.equal(sequentialAttempt.providerPaymentId, sequential.payment.id);
    });
    assert.equal(await Payment.countDocuments({ bookingId: sequential.booking._id }), 2);
    assert.equal(await Ticket.countDocuments({ bookingId: sequential.booking._id }), 1);
    assert.equal((await Booking.findById(sequential.booking._id).lean()).status, 'CONFIRMED');
    record('second capture keeps booking confirmed and leaves exactly one ticket plus two real-capture records', () => {});

    const paymentProbe = await createFlow('UPSERT');
    const paymentProbeAttempt = await PaymentAttempt.findOne({ bookingId: paymentProbe.booking._id }).lean();
    const probePayment = { id: 'pay_phase5e_upsert_race', created_at: Math.floor(Date.now() / 1000) };
    created.paymentTransactionIds.push(`RAZORPAY_${probePayment.id}`);
    const upserts = await Promise.all([
      mongoosePaymentStore.saveCapturedPayment(paymentProbeAttempt, probePayment),
      mongoosePaymentStore.saveCapturedPayment(paymentProbeAttempt, probePayment),
    ]);
    record('concurrent payment upsert duplicate-key race resolves to one matching persisted transaction', () => {
      assert.equal(String(upserts[0]._id), String(upserts[1]._id));
    });
    assert.equal(await Payment.countDocuments({ transactionId: `RAZORPAY_${probePayment.id}` }), 1);

    const ticketProbe = await createFlow('TICKET');
    await Booking.updateOne({ _id: ticketProbe.booking._id }, { $set: { status: 'CONFIRMED', holdExpiresAt: null } });
    const confirmedProbe = await Booking.findById(ticketProbe.booking._id).lean();
    const tickets = await Promise.all([
      mongoosePaymentStore.createTicket(confirmedProbe),
      mongoosePaymentStore.createTicket(confirmedProbe),
    ]);
    record('concurrent ticket upsert duplicate-key race resolves to one stable ticket', () => {
      assert.equal(String(tickets[0]._id), String(tickets[1]._id));
    });
    assert.equal(await Ticket.countDocuments({ bookingId: ticketProbe.booking._id }), 1);

    record('all persistence and concurrency assertions completed on the verified disposable database', () => assertConnectionTarget());
  } catch (error) {
    testError = error;
  }
}

let cleanupSucceeded = false;
if (connected && writesStarted) {
  try {
    const runBookingIds = created.bookingIds;
    const attemptRows = runBookingIds.length ? await PaymentAttempt.find({ bookingId: { $in: runBookingIds } }).select('_id').lean() : [];
    const eventRows = created.eventIds.length ? await PaymentWebhookEvent.find({ eventId: { $in: created.eventIds } }).select('_id').lean() : [];
    const paymentRows = created.paymentTransactionIds.length ? await Payment.find({ transactionId: { $in: created.paymentTransactionIds } }).select('_id').lean() : [];
    const ticketRows = created.ticketNumbers.length ? await Ticket.find({ ticketNumber: { $in: created.ticketNumbers } }).select('_id').lean() : [];
    const exactIds = {
      attempts: attemptRows.map((row) => row._id), events: eventRows.map((row) => row._id),
      payments: paymentRows.map((row) => row._id), tickets: ticketRows.map((row) => row._id),
    };
    await Promise.all([
      PaymentAttempt.deleteMany({ _id: { $in: exactIds.attempts } }),
      PaymentWebhookEvent.deleteMany({ _id: { $in: exactIds.events } }),
      Payment.deleteMany({ _id: { $in: exactIds.payments } }),
      Ticket.deleteMany({ _id: { $in: exactIds.tickets } }),
      BookingSeat.deleteMany({ _id: { $in: created.seatIds } }),
      Booking.deleteMany({ _id: { $in: created.bookingIds } }),
      Schedule.deleteMany({ _id: { $in: created.scheduleIds } }),
    ]);
    const remaining = await Promise.all([
      PaymentAttempt.countDocuments({ _id: { $in: exactIds.attempts } }), PaymentWebhookEvent.countDocuments({ _id: { $in: exactIds.events } }),
      Payment.countDocuments({ _id: { $in: exactIds.payments } }), Ticket.countDocuments({ _id: { $in: exactIds.tickets } }),
      BookingSeat.countDocuments({ _id: { $in: created.seatIds } }), Booking.countDocuments({ _id: { $in: created.bookingIds } }),
      Schedule.countDocuments({ _id: { $in: created.scheduleIds } }),
    ]);
    cleanupSucceeded = remaining.every((count) => count === 0);
    assert.equal(cleanupSucceeded, true, 'run-owned scratch records were not fully cleaned');
    console.log('PASS cleanup removed only record IDs created by this run; database and indexes were retained.');
  } catch (error) {
    testError ||= error;
    console.error('CLEANUP FAILED: scratch records may remain; database name is shown for safe manual cleanup only.');
  }
}

if (connected) await mongoose.disconnect();
console.log(`SCRATCH DATABASE: ${scratchDbName}`);
if (testError) {
  console.error(`FAILED: ${testError.name || 'TestError'}${testError.code ? ` (${testError.code})` : ''}; no connection URI or environment values were printed.`);
  if (!cleanupSucceeded && writesStarted) console.error(`CLEANUP STATUS: incomplete; records are confined to ${scratchDbName}.`);
  process.exitCode = 1;
} else {
  console.log(`\n${passes.length}/${passes.length} MongoDB webhook persistence checks passed; cleanup=${cleanupSucceeded ? 'complete' : 'not-needed'}. No provider or external service access occurred.`);
}
