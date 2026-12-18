import assert from 'node:assert/strict';
import test from 'node:test';
import { createDemoPaymentService, DemoPaymentError, isDemoPaymentEnabled } from './demoPaymentService.js';

const now = new Date('2026-10-13T10:00:00.000Z');
const owner = 'owner-1';
const bookingId = 'booking-1';

function fixture({ holdExpiresAt = new Date(now.getTime() + 60_000), baseFare = 125, totalAmount = 125 } = {}) {
  const state = {
    booking: { _id: bookingId, userId: owner, scheduleId: 'schedule-1', pnr: 'GSDEMO1', status: 'PENDING', bookingMode: 'DEMO_PAYMENT', holdExpiresAt, seats: ['1A'], totalAmount, busId: 'bus-1', routeId: 'route-1', boardingPoint: 'Start', destination: 'End' },
    seats: [{ seatNumber: '1A', status: 'HELD', holdExpiresAt }],
    schedule: { baseFare }, payment: null, ticket: null, attempts: 0,
  };
  const store = {
    getBooking: async (id, userId) => id === bookingId && userId === owner ? state.booking : null,
    getBookingById: async () => state.booking,
    getSchedule: async () => state.schedule,
    getDemoPayment: async () => state.payment,
    getPaymentForBooking: async () => state.payment,
    allSeatsClaimed: async () => state.seats.length > 0 && state.seats.every((row) => row.status === 'BOOKED'),
    getAttemptByBooking: async () => null,
    expireBooking: async () => { state.booking.status = 'EXPIRED'; },
    getSeats: async () => state.seats,
    claimSeats: async (booking) => {
      const labels = booking.seats.map((label) => label.toUpperCase());
      if (labels.every((label) => state.seats.some((row) => row.seatNumber === label && row.status === 'BOOKED'))) return true;
      for (const seat of state.seats) if (seat.status === 'HELD' && seat.holdExpiresAt > now) seat.status = 'BOOKED';
      return labels.every((label) => state.seats.some((row) => row.seatNumber === label && row.status === 'BOOKED'));
    },
    confirmBooking: async () => {
      if (state.booking.status !== 'PENDING' || state.booking.holdExpiresAt <= now) return null;
      state.booking.status = 'CONFIRMED'; state.booking.holdExpiresAt = null; return state.booking;
    },
    saveDemoPayment: async (record) => {
      state.payment ||= { ...record };
      return state.payment;
    },
    createTicket: async () => {
      state.ticket ||= { ticketNumber: `T-${state.booking.pnr}` };
      return state.ticket;
    },
  };
  return { state, service: createDemoPaymentService({ store, clock: () => now }) };
}

const validRequest = { bookingId, userId: owner, currency: 'INR', amount: 125, paymentOption: 'UPI' };

test('success stores a clearly marked demo payment and confirms held seats with one ticket', async () => {
  const { state, service } = fixture();
  const result = await service.pay(validRequest);
  assert.equal(result.paymentStatus, 'DEMO');
  assert.equal(result.paymentMethod, 'DEMO_PAYMENT');
  assert.equal(result.ticketReference, 'T-GSDEMO1');
  assert.equal(state.booking.status, 'CONFIRMED');
  assert.equal(state.seats[0].status, 'BOOKED');
  assert.equal(state.payment.status, 'DEMO');
  assert.equal(state.payment.amount, 125);
  assert.equal(state.payment.currency, 'INR');
});

test('wrong owner cannot find or confirm the booking', async () => {
  const { state, service } = fixture();
  await assert.rejects(service.pay({ ...validRequest, userId: 'other-user' }), (error) => error instanceof DemoPaymentError && error.code === 'BOOKING_NOT_FOUND');
  assert.equal(state.booking.status, 'PENDING');
  assert.equal(state.payment, null);
});

test('ordinary online-payment booking cannot be confirmed through the demo endpoint', async () => {
  const { state, service } = fixture();
  state.booking.bookingMode = 'ONLINE_PAYMENT';
  await assert.rejects(service.pay(validRequest), (error) => error.code === 'DEMO_PAYMENT_NOT_AVAILABLE');
  assert.equal(state.booking.status, 'PENDING');
  assert.equal(state.seats[0].status, 'HELD');
  assert.equal(state.payment, null);
});

test('expired hold is rejected and expired', async () => {
  const { state, service } = fixture({ holdExpiresAt: new Date(now.getTime() - 1) });
  await assert.rejects(service.pay(validRequest), (error) => error.code === 'BOOKING_HOLD_EXPIRED');
  assert.equal(state.booking.status, 'EXPIRED');
});

test('server fare mismatch is rejected before seat or payment writes', async () => {
  const { state, service } = fixture();
  await assert.rejects(service.pay({ ...validRequest, amount: 124 }), (error) => error.code === 'BOOKING_FARE_MISMATCH');
  assert.equal(state.booking.status, 'PENDING');
  assert.equal(state.payment, null);
  assert.equal(state.seats[0].status, 'HELD');
});

test('invalid currency is rejected', async () => {
  const { service } = fixture();
  await assert.rejects(service.pay({ ...validRequest, currency: 'USD' }), (error) => error.code === 'INVALID_PAYMENT_CURRENCY');
});

test('retries return the same demo payment and ticket', async () => {
  const { state, service } = fixture();
  const first = await service.pay(validRequest);
  const retry = await service.pay({ ...validRequest, paymentOption: 'CARD' });
  assert.equal(retry.ticketReference, first.ticketReference);
  assert.equal(state.payment.transactionId, `DEMO_PAYMENT_${bookingId}`);
  assert.equal(state.ticket.ticketNumber, first.ticketReference);
});

test('concurrent duplicate requests persist one payment and one ticket', async () => {
  const { state, service } = fixture();
  const results = await Promise.all([service.pay(validRequest), service.pay(validRequest)]);
  assert.equal(results[0].ticketReference, results[1].ticketReference);
  assert.equal(state.payment.transactionId, `DEMO_PAYMENT_${bookingId}`);
  assert.equal(state.ticket.ticketNumber, 'T-GSDEMO1');
});

test('demo payment is enabled only for explicit local development/test scratch targets', () => {
  const scratchName = `gsrtc_scratch_${'a'.repeat(32)}`;
  const env = { NODE_ENV: 'test', DEMO_PAYMENTS_ENABLED: 'true', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local', ALLOW_LOCAL_SCRATCH_DB: 'true', LOCAL_SCRATCH_DATABASE: scratchName };
  const connection = { readyState: 1, host: '127.0.0.1', port: 27017, name: scratchName, client: { options: { directConnection: true } } };
  assert.equal(isDemoPaymentEnabled(env, connection), true);
  assert.equal(isDemoPaymentEnabled({ ...env, MONGODB_TARGET: undefined }, connection), false);
  assert.equal(isDemoPaymentEnabled({ ...env, NODE_ENV: 'production' }, connection), false);
  assert.equal(isDemoPaymentEnabled({ ...env, MONGODB_TARGET: 'atlas' }, connection), false);
  assert.equal(isDemoPaymentEnabled({ ...env, MONGODB_URI: 'mongodb+srv://cluster.example.invalid/db' }, connection), false);
  assert.equal(isDemoPaymentEnabled({ ...env, LOCAL_SCRATCH_DATABASE: 'gsrtc_tracker' }, { ...connection, name: 'gsrtc_tracker' }), false);
  assert.equal(isDemoPaymentEnabled({ ...env, USE_LOCAL_DB: 'false' }, connection), false);
  assert.equal(isDemoPaymentEnabled({ ...env, DEMO_PAYMENTS_ENABLED: 'TRUE' }, connection), false);
  assert.equal(isDemoPaymentEnabled(env, { ...connection, host: 'remote.example.invalid' }), false);
});

test('main-database demo payment requires exact development-only opt-ins and connected target', () => {
  const env = {
    NODE_ENV: 'development', DEMO_PAYMENTS_ENABLED: 'true', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local',
    ALLOW_MAIN_LOCAL_DB: 'true', ALLOW_MAIN_LOCAL_DEMO_PAYMENTS: 'true', LOCAL_MONGODB_URI: 'mongodb://127.0.0.1:27017/gsrtc_tracker',
  };
  const connection = { readyState: 1, host: '127.0.0.1', port: 27017, name: 'gsrtc_tracker', client: { options: { directConnection: true } } };
  assert.equal(isDemoPaymentEnabled(env, connection), true);
  assert.equal(isDemoPaymentEnabled({ ...env, NODE_ENV: 'production' }, connection), false);
  assert.equal(isDemoPaymentEnabled({ ...env, ALLOW_MAIN_LOCAL_DEMO_PAYMENTS: 'false' }, connection), false);
  assert.equal(isDemoPaymentEnabled({ ...env, LOCAL_MONGODB_URI: 'mongodb://127.0.0.1:27018/gsrtc_tracker' }, connection), false);
  assert.equal(isDemoPaymentEnabled(env, { ...connection, name: 'gsrtc_scratch_other' }), false);
});
