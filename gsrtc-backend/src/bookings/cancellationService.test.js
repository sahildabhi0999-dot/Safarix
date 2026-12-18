import assert from 'node:assert/strict';
import { calculateRefund, createCancellationService } from './cancellationService.js';

const NOW = new Date('2026-10-10T09:00:00');
const hoursFromNow = (h) => {
  const d = new Date(NOW.getTime() + h * 36e5);
  const pad = (n) => String(n).padStart(2, '0');
  return { journeyDate: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, departureTime: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
};
const booking = (h, extra = {}) => ({ _id: 'b1', userId: 'u1', status: 'CONFIRMED', totalAmount: 500, ...hoursFromNow(h), ...extra });
const paid = (extra = {}) => ({ status: 'PAID', amount: 500, paymentMethod: 'RAZORPAY', ...extra });

let passed = 0;
const check = async (name, fn) => { await fn(); passed += 1; console.log(`ok - ${name}`); };

const makeStore = (b, payment) => {
  const state = { booking: { ...b }, payment, cancellation: null, seatsReleased: false, ticketCancelled: false, refunded: false, attemptsClosed: false };
  return {
    state,
    getBooking: async (id, userId) => (id === state.booking._id && userId === state.booking.userId ? { ...state.booking } : null),
    getPayment: async () => state.payment,
    getCancellation: async () => state.cancellation,
    markCancelled: async (id, from, at) => {
      if (!from.includes(state.booking.status)) return null;
      state.booking = { ...state.booking, status: 'CANCELLED', cancelledAt: at };
      return { ...state.booking };
    },
    releaseSeats: async () => { state.seatsReleased = true; },
    cancelOpenPaymentAttempts: async () => { state.attemptsClosed = true; },
    cancelTicket: async () => { state.ticketCancelled = true; },
    createCancellation: async (data) => { state.cancellation = { ...data }; return state.cancellation; },
    markPaymentRefunded: async () => { state.refunded = true; },
  };
};

await check('refund tiers: 90% over 24h, 50% for 6-24h, 0% under 6h', () => {
  assert.equal(calculateRefund(booking(48), paid(), NOW).refundAmount, 450);
  assert.equal(calculateRefund(booking(10), paid(), NOW).refundAmount, 250);
  assert.equal(calculateRefund(booking(2), paid(), NOW).refundAmount, 0);
});

await check('departed journeys are not cancellable', () => {
  assert.equal(calculateRefund(booking(-1), paid(), NOW).cancellable, false);
});

await check('pending booking without payment refunds nothing but can be cancelled', () => {
  const result = calculateRefund(booking(48, { status: 'PENDING' }), null, NOW);
  assert.equal(result.cancellable, true);
  assert.equal(result.refundAmount, 0);
});

await check('demo payment refund is simulated as processed and marks payment refunded', async () => {
  const store = makeStore(booking(48), paid({ status: 'DEMO', paymentMethod: 'DEMO_PAYMENT' }));
  const result = await createCancellationService(store, { now: () => NOW }).cancel({ bookingId: 'b1', userId: 'u1', reason: 'Plans changed' });
  assert.equal(result.cancellation.refundAmount, 450);
  assert.equal(result.cancellation.refundStatus, 'PROCESSED');
  assert.equal(store.state.refunded, true);
  assert.equal(store.state.seatsReleased, true);
  assert.equal(store.state.ticketCancelled, true);
  assert.equal(store.state.attemptsClosed, true);
  assert.equal(store.state.booking.status, 'CANCELLED');
});

await check('provider payment refund stays PENDING (no automated provider refund yet)', async () => {
  const store = makeStore(booking(48), paid());
  const result = await createCancellationService(store, { now: () => NOW }).cancel({ bookingId: 'b1', userId: 'u1' });
  assert.equal(result.cancellation.refundStatus, 'PENDING');
  assert.equal(store.state.refunded, false);
});

await check('cancelling twice is replay-safe', async () => {
  const store = makeStore(booking(48), paid());
  const service = createCancellationService(store, { now: () => NOW });
  await service.cancel({ bookingId: 'b1', userId: 'u1' });
  const again = await service.cancel({ bookingId: 'b1', userId: 'u1' });
  assert.equal(again.replayed, true);
});

await check("another user's booking is not found", async () => {
  const store = makeStore(booking(48), paid());
  await assert.rejects(createCancellationService(store, { now: () => NOW }).cancel({ bookingId: 'b1', userId: 'someone-else' }), { status: 404 });
});

await check('expired bookings and departed journeys are rejected with 409', async () => {
  const expired = makeStore(booking(48, { status: 'EXPIRED' }), null);
  await assert.rejects(createCancellationService(expired, { now: () => NOW }).cancel({ bookingId: 'b1', userId: 'u1' }), { status: 409 });
  const departed = makeStore(booking(-2), paid());
  await assert.rejects(createCancellationService(departed, { now: () => NOW }).cancel({ bookingId: 'b1', userId: 'u1' }), { status: 409 });
});

await check('lost race on status change returns 409 and releases nothing', async () => {
  const store = makeStore(booking(48), paid());
  store.markCancelled = async () => null;
  await assert.rejects(createCancellationService(store, { now: () => NOW }).cancel({ bookingId: 'b1', userId: 'u1' }), { status: 409 });
  assert.equal(store.state.seatsReleased, false);
});

await check('bookings with missing journey fields are rejected, not mis-parsed', async () => {
  assert.throws(() => calculateRefund({ _id: 'b1', status: 'CONFIRMED' }, paid(), NOW), { status: 409 });
});

console.log(`${passed}/10 passed`);
