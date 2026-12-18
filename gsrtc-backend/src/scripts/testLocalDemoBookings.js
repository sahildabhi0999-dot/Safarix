import assert from 'node:assert/strict';
import { createBookingCreationService, isLocalDemoBookingEnabled } from '../bookings/bookingCreationService.js';
import { isRazorpayTestConfigured } from '../payments/razorpayScaffold.js';

const fixedTime = new Date('2026-10-11T05:00:00.000Z');
const scheduleId = '64a000000000000000000001';
const userA = '64a000000000000000000010';
const userB = '64a000000000000000000011';
const requestId = 'req-local-demo-00000001';
const passenger = { seatNumber: '1A', fullName: 'Demo Passenger', age: 28, gender: 'Other', mobile: '9876543210', email: 'demo@example.test' };
const schedule = {
  _id: scheduleId, baseFare: 125, travelDate: '2026-10-12', departureTime: '10:00', arrivalTime: '14:00', status: 'SCHEDULED',
  busId: { _id: '64a000000000000000000020', busTypeId: '64a000000000000000000021', status: 'ACTIVE', busNumber: 'GJ-01', busName: 'Demo Bus' },
  routeId: { _id: '64a000000000000000000022', source: 'Ahmedabad', destination: 'Surat', status: 'ACTIVE' },
};

function fixture({ occupied = [], demoPaymentAllowed = false } = {}) {
  let now = new Date(fixedTime);
  let sequence = 0;
  const bookings = new Map();
  const passengers = [];
  const seats = occupied.map((seatNumber) => ({ bookingId: 'another-booking', scheduleId, seatNumber, status: 'BOOKED' }));
  const state = { paymentWrites: 0, ticketWrites: 0, bookingWrites: 0 };
  const store = {
    async getSchedule(id) { return id === scheduleId ? structuredClone(schedule) : null; },
    async getAvailability(_schedule, at) {
      const active = seats.filter((row) => row.status === 'BOOKED' || row.status === 'HELD' && row.holdExpiresAt && row.holdExpiresAt > at);
      return { layout: [{ seatNumber: '1A' }, { seatNumber: '1B' }], occupiedSeats: new Set(active.map((row) => row.seatNumber)) };
    },
    async getBookingByPnr(pnr, ownerId) {
      const row = bookings.get(pnr);
      return row && String(row.userId) === String(ownerId) ? row : null;
    },
    async getBookingChildren(bookingId) {
      return { passengers: passengers.filter((row) => row.bookingId === bookingId), seats: seats.filter((row) => row.bookingId === bookingId) };
    },
    async createBooking(data) {
      if (bookings.has(data.pnr)) { const error = new Error('duplicate PNR'); error.code = 11000; error.keyPattern = { pnr: 1 }; throw error; }
      const row = { ...data, _id: `booking-${++sequence}` };
      bookings.set(row.pnr, row); state.bookingWrites += 1; return row;
    },
    async createPassengers(rows) {
      const saved = rows.map((row) => ({ ...row, _id: `passenger-${passengers.length + 1}` }));
      passengers.push(...saved); return saved;
    },
    async reserveSeat(data) {
      const conflict = seats.find((row) => row.scheduleId === data.scheduleId && row.seatNumber === data.seatNumber && (row.status === 'BOOKED' || row.status === 'HELD' && row.holdExpiresAt > now));
      if (conflict) { const error = new Error('duplicate seat'); error.code = 11000; error.keyPattern = { scheduleId: 1, seatNumber: 1 }; throw error; }
      const row = { ...data }; seats.push(row); return row;
    },
    async rollbackBooking(id) {
      for (const [pnr, row] of bookings) if (row._id === id) bookings.delete(pnr);
      for (let index = passengers.length - 1; index >= 0; index--) if (passengers[index].bookingId === id) passengers.splice(index, 1);
      for (let index = seats.length - 1; index >= 0; index--) if (seats[index].bookingId === id) seats.splice(index, 1);
    },
    async expireBooking(id) { const row = [...bookings.values()].find((booking) => booking._id === id); if (row) row.status = 'EXPIRED'; },
    async writePayment() { state.paymentWrites += 1; },
    async createTicket() { state.ticketWrites += 1; },
  };
  return {
    service: createBookingCreationService({ store, clock: () => new Date(now), localDemoAllowed: () => true, demoPaymentAllowed: () => demoPaymentAllowed }),
    store, state, bookings, passengers, seats,
    setNow(value) { now = new Date(value); },
  };
}

assert.equal(isLocalDemoBookingEnabled({}), false);
assert.equal(isLocalDemoBookingEnabled({ LOCAL_DEMO_BOOKINGS_ENABLED: 'false' }), false);
console.log('PASS local-demo mode is explicitly disabled unless the exact enable flag is true');

const scratchDatabase = `gsrtc_scratch_${'e'.repeat(32)}`;
const validLocalDemoEnv = {
  NODE_ENV: 'development', LOCAL_DEMO_BOOKINGS_ENABLED: 'true', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local',
  ALLOW_LOCAL_SCRATCH_DB: 'true', LOCAL_SCRATCH_DATABASE: scratchDatabase,
};
const verifiedDevelopmentConnection = {
  readyState: 1, host: '127.0.0.1', port: 27017, name: scratchDatabase,
  client: { options: { directConnection: true } },
};
assert.equal(isLocalDemoBookingEnabled(validLocalDemoEnv, verifiedDevelopmentConnection), true);
assert.equal(isLocalDemoBookingEnabled({ ...validLocalDemoEnv, ALLOW_MAIN_LOCAL_DB: 'true' }, verifiedDevelopmentConnection), false);
assert.equal(isLocalDemoBookingEnabled(validLocalDemoEnv, { ...verifiedDevelopmentConnection, name: 'gsrtc_tracker' }), false);
assert.equal(isLocalDemoBookingEnabled({ ...validLocalDemoEnv, NODE_ENV: 'production' }, verifiedDevelopmentConnection), false);
assert.equal(isLocalDemoBookingEnabled({ NODE_ENV: 'development' }, verifiedDevelopmentConnection), false);
assert.equal(isLocalDemoBookingEnabled(validLocalDemoEnv, { ...verifiedDevelopmentConnection, host: 'db.example.invalid' }), false);
assert.equal(isLocalDemoBookingEnabled(validLocalDemoEnv, { ...verifiedDevelopmentConnection, port: 27018 }), false);
assert.equal(isLocalDemoBookingEnabled(validLocalDemoEnv, { ...verifiedDevelopmentConnection, readyState: 2 }), false);
assert.equal(isLocalDemoBookingEnabled(validLocalDemoEnv, { ...verifiedDevelopmentConnection, client: { options: { directConnection: false } } }), false);
assert.equal(isLocalDemoBookingEnabled({ ...validLocalDemoEnv, NODE_ENV: '' }, verifiedDevelopmentConnection), false);
assert.equal(isLocalDemoBookingEnabled({ ...validLocalDemoEnv, USE_LOCAL_DB: 'false' }, verifiedDevelopmentConnection), false);
assert.equal(isLocalDemoBookingEnabled({ ...validLocalDemoEnv, MONGODB_TARGET: 'atlas' }, verifiedDevelopmentConnection), false);
assert.equal(isLocalDemoBookingEnabled({ ...validLocalDemoEnv, NODE_ENV: 'test' }, {
  readyState: 1, host: '127.0.0.1', port: 27017, name: scratchDatabase,
  client: { options: { directConnection: true } },
}), true);
assert.equal(isLocalDemoBookingEnabled({ NODE_ENV: 'test', LOCAL_DEMO_BOOKINGS_ENABLED: 'true' }, {
  ...verifiedDevelopmentConnection,
}), false);
console.log('PASS local-demo gate requires explicit dev/test mode, enabled flag, and verified direct loopback Mongo target');

const blockedServiceFixture = fixture();
blockedServiceFixture.service = createBookingCreationService({
  store: blockedServiceFixture.store,
  clock: () => new Date(fixedTime),
  localDemoAllowed: () => false,
});
await assert.rejects(
  blockedServiceFixture.service.create({ userId: userA, scheduleId, seats: [passenger], localDemo: true, requestId }),
  (error) => error.code === 'LOCAL_DEMO_DISABLED' && error.status === 404,
);
assert.equal(blockedServiceFixture.state.bookingWrites, 0);
console.log('PASS booking service rejects local-demo requests when its safety gate is false');
const normalPaidFlow = await blockedServiceFixture.service.create({ userId: userA, scheduleId, seats: [passenger], localDemo: false });
assert.equal(normalPaidFlow.booking.bookingMode, 'ONLINE_PAYMENT');
assert.equal(normalPaidFlow.booking.status, 'PENDING');
console.log('PASS local-demo safety gate leaves normal paid-booking hold flow available');

const blockedDemoPayment = fixture();
await assert.rejects(
  blockedDemoPayment.service.create({ userId: userA, scheduleId, seats: [passenger], demoPayment: true }),
  (error) => error.code === 'DEMO_PAYMENT_DISABLED' && error.status === 404,
);
assert.equal(blockedDemoPayment.state.bookingWrites, 0);
const selectedDemoPayment = fixture({ demoPaymentAllowed: true });
const demoHold = await selectedDemoPayment.service.create({ userId: userA, scheduleId, seats: [passenger], demoPayment: true });
assert.equal(demoHold.booking.bookingMode, 'DEMO_PAYMENT');
assert.equal(demoHold.booking.status, 'PENDING');
console.log('PASS demo-payment booking origin is server-gated and distinct from ordinary online-payment holds');

assert.equal(isRazorpayTestConfigured({}), false);
assert.equal(isRazorpayTestConfigured({ LOCAL_DEMO_BOOKINGS_ENABLED: 'true' }), false);
console.log('PASS local-demo mode does not enable Razorpay when sandbox credentials are missing');

const successful = fixture();
const saved = await successful.service.create({ userId: userA, scheduleId, seats: [passenger], localDemo: true, requestId });
assert.equal(saved.booking.bookingMode, 'LOCAL_DEMO');
assert.equal(saved.booking.status, 'PENDING');
assert.equal(saved.booking.totalAmount, 125);
assert.equal(saved.booking.holdExpiresAt.getTime(), fixedTime.getTime() + 15 * 60_000);
assert.equal(saved.passengers.length, 1);
assert.equal(saved.seatRows[0].status, 'HELD');
assert.equal(successful.state.bookingWrites, 1);
console.log('PASS local-demo booking and selected-seat/passenger data persist with server-priced fare');

assert.equal(saved.booking.status, 'PENDING');
assert.equal(successful.state.paymentWrites, 0);
assert.equal(successful.state.ticketWrites, 0);
console.log('PASS booking remains unpaid and no payment or ticket write occurs');

const unavailable = fixture({ occupied: ['1A'] });
await assert.rejects(unavailable.service.create({ userId: userA, scheduleId, seats: [passenger], localDemo: true, requestId }), (error) => error.code === 'SEAT_UNAVAILABLE' && error.status === 409);
assert.equal(unavailable.state.bookingWrites, 0);
console.log('PASS unavailable seat is rejected before booking persistence');

const duplicate = fixture();
const [firstClick, secondClick] = await Promise.all([
  duplicate.service.create({ userId: userA, scheduleId, seats: [passenger], localDemo: true, requestId }),
  duplicate.service.create({ userId: userA, scheduleId, seats: [passenger], localDemo: true, requestId }),
]);
assert.equal(duplicate.state.bookingWrites, 1);
assert.equal(duplicate.bookings.size, 1);
assert.equal(firstClick.booking.pnr, secondClick.booking.pnr);
console.log('PASS concurrent duplicate requests return one idempotent booking');

const competing = fixture();
const competingResults = await Promise.allSettled([
  competing.service.create({ userId: userA, scheduleId, seats: [passenger], localDemo: true, requestId: 'req-local-demo-00000002' }),
  competing.service.create({ userId: userB, scheduleId, seats: [passenger], localDemo: true, requestId: 'req-local-demo-00000003' }),
]);
assert.equal(competingResults.filter((result) => result.status === 'fulfilled').length, 1);
assert.equal(competingResults.filter((result) => result.status === 'rejected' && result.reason.code === 'SEAT_UNAVAILABLE').length, 1);
assert.equal(competing.bookings.size, 1);
console.log('PASS competing passengers cannot persist duplicate bookings for the same seat');

await assert.rejects(duplicate.service.create({ userId: userA, scheduleId, seats: [{ ...passenger, fullName: 'Changed Passenger' }], localDemo: true, requestId }), (error) => error.code === 'IDEMPOTENCY_KEY_REUSED');
const otherPassenger = await duplicate.service.create({ userId: userB, scheduleId, seats: [{ ...passenger, seatNumber: '1B' }], localDemo: true, requestId });
assert.notEqual(otherPassenger.booking.pnr, firstClick.booking.pnr);
assert.equal(await duplicate.store.getBookingByPnr(firstClick.booking.pnr, userB), null);
console.log('PASS idempotency keys are passenger-scoped and cannot retrieve another passenger booking');

const expired = fixture();
const expiredInitial = await expired.service.create({ userId: userA, scheduleId, seats: [passenger], localDemo: true, requestId });
expired.setNow(new Date(fixedTime.getTime() + 16 * 60_000));
expired.seats.splice(0, expired.seats.length); // Simulate MongoDB TTL removal of the expired BookingSeat row.
await assert.rejects(expired.service.create({ userId: userA, scheduleId, seats: [passenger], localDemo: true, requestId }), (error) => error.code === 'BOOKING_HOLD_EXPIRED' && error.status === 409);
assert.equal(expiredInitial.booking.status, 'EXPIRED');
assert.equal(expired.state.bookingWrites, 1);
console.log('PASS expired idempotent retry returns expired status even after TTL removed its seat row');

console.log('\n12/12 local-demo booking checks passed (isolated in-memory store; no MongoDB records, Razorpay, or payment/ticket writes).');
