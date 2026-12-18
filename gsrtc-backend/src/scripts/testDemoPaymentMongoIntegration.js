import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { Booking, BookingSeat, Payment, PaymentAttempt, Schedule, Ticket } from '../models/index.js';
import { createDemoPaymentService, isDemoPaymentEnabled } from '../payments/demoPaymentService.js';
import { mongoosePaymentStore } from '../payments/mongoosePaymentStore.js';
import { createPaymentLifecycleService } from '../payments/paymentLifecycleService.js';

const databaseName = `gsrtc_scratch_${randomBytes(16).toString('hex')}`;
const mongoUri = `mongodb://127.0.0.1:27017/${databaseName}`;
const ids = { booking: new mongoose.Types.ObjectId(), schedule: new mongoose.Types.ObjectId(), seat: new mongoose.Types.ObjectId(), user: new mongoose.Types.ObjectId(), bus: new mongoose.Types.ObjectId(), route: new mongoose.Types.ObjectId() };
let connected = false;
let writesStarted = false;
let error = null;
let cleanupComplete = false;

const assertScratchConnection = () => {
  const connection = mongoose.connection;
  assert.equal(connection.readyState, 1);
  assert.equal(connection.host, '127.0.0.1');
  assert.equal(Number(connection.port), 27017);
  assert.equal(connection.name, databaseName);
  assert.notEqual(connection.name, 'gsrtc_tracker');
};

try {
  await mongoose.connect(mongoUri, { dbName: databaseName, directConnection: true, autoIndex: false, serverSelectionTimeoutMS: 5000 });
  connected = true;
  assertScratchConnection();
  const existingCollections = await mongoose.connection.db.listCollections({}, { nameOnly: true }).toArray();
  assert.equal(existingCollections.length, 0, 'the random scratch database must be fresh');
  console.log(`SCRATCH TARGET VERIFIED: 127.0.0.1:27017/${databaseName}; no existing collections.`);

  writesStarted = true;
  await Promise.all([Booking.createIndexes(), BookingSeat.createIndexes(), Schedule.createIndexes(), Payment.createIndexes(), PaymentAttempt.createIndexes(), Ticket.createIndexes()]);
  const holdExpiresAt = new Date(Date.now() + 15 * 60_000);
  await Schedule.create({ _id: ids.schedule, busId: ids.bus, routeId: ids.route, travelDate: '2026-10-15', departureTime: '10:00', arrivalTime: '12:00', baseFare: 125, totalSeats: 10, availableSeats: 9 });
  await Booking.create({ _id: ids.booking, pnr: `DEMO${randomBytes(4).toString('hex').toUpperCase()}`, userId: ids.user, scheduleId: ids.schedule, busId: ids.bus, routeId: ids.route, boardingPoint: 'Scratch Start', destination: 'Scratch End', journeyDate: '2026-10-15', departureTime: '10:00', totalAmount: 125, status: 'PENDING', bookingMode: 'ONLINE_PAYMENT', holdExpiresAt, seats: ['1A'] });
  await BookingSeat.create({ _id: ids.seat, bookingId: ids.booking, scheduleId: ids.schedule, seatNumber: '1A', status: 'HELD', holdExpiresAt });

  const env = { NODE_ENV: 'test', DEMO_PAYMENTS_ENABLED: 'true', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local', ALLOW_LOCAL_SCRATCH_DB: 'true', LOCAL_SCRATCH_DATABASE: databaseName };
  assert.equal(isDemoPaymentEnabled(env, mongoose.connection), true);
  const service = createDemoPaymentService({ store: mongoosePaymentStore });
  const request = { bookingId: ids.booking, userId: ids.user, currency: 'INR', amount: 125, paymentOption: 'UPI' };
  const [first, second] = await Promise.all([service.pay(request), service.pay(request)]);
  const [booking, seat, payments, tickets] = await Promise.all([
    Booking.findById(ids.booking).lean(), BookingSeat.find({ bookingId: ids.booking }).lean(),
    Payment.find({ bookingId: ids.booking }).lean(), Ticket.find({ bookingId: ids.booking }).lean(),
  ]);
  assert.equal(first.status, 'CONFIRMED');
  assert.equal(second.ticketReference, first.ticketReference);
  assert.equal(booking.status, 'CONFIRMED');
  assert.equal(booking.holdExpiresAt, null);
  assert.equal(seat.length, 1);
  assert.equal(seat[0].status, 'BOOKED');
  assert.equal(payments.length, 1);
  assert.equal(payments[0].transactionId, `DEMO_PAYMENT_${ids.booking}`);
  assert.equal(payments[0].paymentMethod, 'DEMO_PAYMENT');
  assert.equal(payments[0].status, 'DEMO');
  assert.equal(payments[0].amount, 125);
  assert.equal(payments[0].currency, 'INR');
  assert.equal(tickets.length, 1);
  assert.equal(tickets[0].ticketNumber, first.ticketReference);
  const status = await createPaymentLifecycleService({ store: mongoosePaymentStore, provider: { configured: () => false } }).paymentStatus({ bookingId: ids.booking, userId: ids.user });
  assert.equal(status.paymentStatus, 'DEMO');
  assert.equal(status.paymentMethod, 'DEMO_PAYMENT');
  assert.equal(status.ticketReference, first.ticketReference);
  console.log('PASS scratch Mongo persistence, confirmed seat finalization, idempotent demo payment, and exactly one ticket.');
} catch (caught) {
  error = caught;
}

if (connected && writesStarted) {
  try {
    const [payments, tickets] = await Promise.all([
      Payment.find({ bookingId: ids.booking, transactionId: `DEMO_PAYMENT_${ids.booking}` }).select('_id').lean(),
      Ticket.find({ bookingId: ids.booking, ticketNumber: /^T-/ }).select('_id').lean(),
    ]);
    await Promise.all([
      Payment.deleteMany({ _id: { $in: payments.map((row) => row._id) } }),
      Ticket.deleteMany({ _id: { $in: tickets.map((row) => row._id) } }),
      BookingSeat.deleteMany({ _id: ids.seat }), Booking.deleteMany({ _id: ids.booking }), Schedule.deleteMany({ _id: ids.schedule }),
    ]);
    const remaining = await Promise.all([
      Payment.countDocuments({ _id: { $in: payments.map((row) => row._id) } }), Ticket.countDocuments({ _id: { $in: tickets.map((row) => row._id) } }),
      BookingSeat.countDocuments({ _id: ids.seat }), Booking.countDocuments({ _id: ids.booking }), Schedule.countDocuments({ _id: ids.schedule }),
    ]);
    cleanupComplete = remaining.every((count) => count === 0);
    assert.equal(cleanupComplete, true, 'test-owned records were not fully cleaned');
    console.log('PASS removed only records owned by this integration run; retained the scratch database and indexes.');
  } catch (caught) { error ||= caught; }
}
if (connected) await mongoose.disconnect();
console.log(`SCRATCH DATABASE RETAINED: ${databaseName}`);
if (error) {
  console.error(`FAILED: ${error.name || 'TestError'}${error.code ? ` (${error.code})` : ''}; no connection URI or environment values were printed.`);
  if (!cleanupComplete && writesStarted) console.error('CLEANUP STATUS: incomplete; any remaining test records are confined to the named scratch database.');
  process.exitCode = 1;
} else console.log('1/1 demo-payment MongoDB integration checks passed.');
