import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { createPaymentLifecycleService, PaymentLifecycleError } from '../payments/paymentLifecycleService.js';
import { isRazorpayTestConfigured } from '../payments/razorpayScaffold.js';
import { confirmedTicketReference, isManifestEligibleSeat } from '../utils/bookingVisibility.js';

const syntheticSecret = 'phase9-mock-only-secret';
const sign = (message, secret = syntheticSecret) => createHmac('sha256', secret).update(message).digest('hex');
const fixedNow = new Date('2026-10-10T05:00:00.000Z');
const ok = [];
const check = (label, fn) => { fn(); ok.push(label); console.log(`PASS ${label}`); };
const rejectsCode = async (promise, code) => {
  await assert.rejects(promise, (error) => error instanceof PaymentLifecycleError && error.code === code);
};

function fixture({ holdMinutes = 15, fare = 125, seats = ['1A'] } = {}) {
  let clockNow = new Date(fixedNow);
  const totalAmount = Math.round(fare * seats.length * 100) / 100;
  const booking = { _id: 'booking_a1', userId: 'user_a1', scheduleId: 'schedule_a1', busId: 'bus_a1', routeId: 'route_a1', pnr: 'GS9TEST0001', boardingPoint: 'A', destination: 'B', journeyDate: '2026-10-11', departureTime: '10:00', totalAmount, seats, status: 'PENDING', holdExpiresAt: new Date(clockNow.getTime() + holdMinutes * 60000) };
  const seatRows = seats.map((seatNumber, index) => ({ _id: `seat_a${index + 1}`, bookingId: booking._id, seatNumber, status: 'HELD', holdExpiresAt: booking.holdExpiresAt }));
  const seat = seatRows[0];
  const state = { booking, seat, seatRows, attempt: null, ticket: null, payment: null, paymentRecords: new Map(), events: new Map(), eventCreateCalls: 0, providerOrders: 0, providerFetches: 0, ticketCreates: 0, paymentWrites: 0, expiredWrites: 0 };
  const providerPayment = { id: 'pay_test_a1', order_id: 'order_test_a1', amount: Math.round(totalAmount * 100), currency: 'INR', status: 'captured', created_at: Math.floor(clockNow.getTime() / 1000) };
  const store = {
    async getBooking(id, userId) { return id === booking._id && userId === booking.userId ? booking : null; },
    async getBookingById(id) { return id === booking._id ? booking : null; },
    async getSchedule() { return { baseFare: fare }; },
    async getAttemptByBooking() { return state.attempt; },
    async getAttemptByOrder(orderId) { return state.attempt?.providerOrderId === orderId ? state.attempt : null; },
    async getAttemptForBookingOwner(id, userId) { return id === booking._id && userId === booking.userId ? state.attempt : null; },
    async createAttempt(data) {
      if (state.attempt) { const error = new Error('duplicate'); error.code = 11000; throw error; }
      state.attempt = { ...data, _id: 'attempt_a1', providerOrderId: null, providerPaymentId: null };
      return state.attempt;
    },
    async updateAttempt(id, filter, changes) {
      if (!state.attempt || id !== state.attempt._id) return null;
      if (filter.status && Array.isArray(filter.status.$in) && !filter.status.$in.includes(state.attempt.status)) return null;
      if (filter.status?.$nin && filter.status.$nin.includes(state.attempt.status)) return null;
      if (filter.status && typeof filter.status === 'string' && filter.status !== state.attempt.status) return null;
      if (filter.providerOrderId && filter.providerOrderId !== state.attempt.providerOrderId) return null;
      if (filter.providerPaymentId !== undefined && filter.providerPaymentId !== state.attempt.providerPaymentId) return null;
      if (filter.$or && !filter.$or.some((row) => Object.entries(row).every(([key, value]) => state.attempt[key] === value))) return null;
      Object.assign(state.attempt, changes);
      return state.attempt;
    },
    async expireBooking() { booking.status = 'EXPIRED'; state.expiredWrites += 1; },
    async getSeats() { return seatRows; },
    async allSeatsClaimed(current) { return current.seats.length > 0 && current.seats.every((label) => seatRows.some((row) => row.seatNumber === label && row.status === 'BOOKED')); },
    async claimSeats(current, now) {
      for (const label of current.seats) {
        const row = seatRows.find((item) => item.seatNumber === label);
        if (!row || (row.status !== 'BOOKED' && (row.status !== 'HELD' || row.holdExpiresAt <= now))) return false;
      }
      for (const row of seatRows) { row.status = 'BOOKED'; row.holdExpiresAt = null; }
      return true;
    },
    async confirmBooking(id, now) {
      if (id !== booking._id || booking.status !== 'PENDING' || booking.holdExpiresAt <= now) return null;
      booking.status = 'CONFIRMED'; booking.holdExpiresAt = null; return booking;
    },
    async getConfirmedBooking(id) { return id === booking._id && booking.status === 'CONFIRMED' ? booking : null; },
    async createTicket(current) {
      if (!state.ticket) { state.ticket = { bookingId: current._id, ticketNumber: `T-${current.pnr}`, status: 'ISSUED' }; state.ticketCreates += 1; }
      return state.ticket;
    },
    async getTicketForBooking() { return state.ticket; },
    async saveCapturedPayment(attempt, payment) {
      if (!state.paymentRecords.has(payment.id)) { state.paymentWrites += 1; state.paymentRecords.set(payment.id, { id: payment.id, bookingId: attempt.bookingId, status: 'PAID' }); }
      state.payment = state.paymentRecords.get(payment.id); return state.payment;
    },
    async createWebhookEvent(data) {
      state.eventCreateCalls += 1;
      if (state.events.has(data.eventId)) { const error = new Error('duplicate'); error.code = 11000; throw error; }
      const event = { ...data, _id: data.eventId }; state.events.set(data.eventId, event); return event;
    },
    async getWebhookEvent(id) { return state.events.get(id); },
    async claimWebhookEvent(id, { token, now, staleBefore }) {
      const event = [...state.events.values()].find((row) => row._id === id);
      if (!event || !['RECEIVED', 'RETRY'].includes(event.state) && !(event.state === 'PROCESSING' && event.processingStartedAt <= staleBefore)) return null;
      Object.assign(event, { state: 'PROCESSING', processingToken: token, processingStartedAt: now, processingAttempts: (event.processingAttempts || 0) + 1 });
      return event;
    },
    async updateWebhookEvent(id, changes, token) {
      const event = [...state.events.values()].find((row) => row._id === id);
      if (!event || (token && (event.processingToken !== token || event.state !== 'PROCESSING'))) return null;
      Object.assign(event, changes); delete event.processingToken; delete event.processingStartedAt; return event;
    },
  };
  const provider = {
    configured: () => true,
    keyId: () => 'rzp_test_mock',
    webhookSecret: () => syntheticSecret,
    async createOrder(order) { state.providerOrders += 1; return { id: 'order_test_a1', amount: order.amount, currency: order.currency }; },
    async fetchPayment(id = providerPayment.id) { state.providerFetches += 1; return { ...(state.paymentLookup?.get(id) || providerPayment), id }; },
  };
  const service = createPaymentLifecycleService({ store, provider, env: { RAZORPAY_KEY_SECRET: syntheticSecret }, clock: () => new Date(clockNow) });
  return { service, store, state, booking, seat, providerPayment, provider, setNow(value) { clockNow = new Date(value); }, sign };
}

const started = fixture();
const order = await started.service.start({ bookingId: started.booking._id, userId: started.booking.userId });
check('payment order is server-priced in INR minor units and owned by passenger', () => {
  assert.equal(order.amount, 12500); assert.equal(order.currency, 'INR'); assert.equal(order.orderId, 'order_test_a1');
  assert.equal(started.booking.status, 'PENDING'); assert.equal(started.state.ticket, null);
});
const multipleSeatBooking = fixture({ fare: 80, seats: ['1A', '1B', '1C'] });
const multipleSeatOrder = await multipleSeatBooking.service.start({ bookingId: multipleSeatBooking.booking._id, userId: multipleSeatBooking.booking.userId });
check('multiple-seat payment order matches the server booking total in INR minor units', () => {
  assert.equal(multipleSeatBooking.booking.totalAmount, 240);
  assert.equal(multipleSeatOrder.amount, 24000);
  assert.equal(multipleSeatOrder.currency, 'INR');
});
const repeatedOrder = await started.service.start({ bookingId: started.booking._id, userId: started.booking.userId });
check('repeated start request returns the same provider order', () => { assert.equal(repeatedOrder.orderId, order.orderId); assert.equal(started.state.providerOrders, 1); });
await rejectsCode(started.service.start({ bookingId: started.booking._id, userId: 'another_user' }), 'BOOKING_NOT_FOUND');
check('booking ownership is enforced on payment initiation', () => assert.equal(started.state.providerOrders, 1));

const retryFixture = fixture();
const firstTry = await retryFixture.service.start({ bookingId: retryFixture.booking._id, userId: retryFixture.booking.userId });
retryFixture.state.attempt.status = 'FAILED';
retryFixture.state.attempt.outcome = 'FAILED';
retryFixture.state.attempt.safeErrorCode = 'PROVIDER_PAYMENT_FAILED';
const retriedOrder = await retryFixture.service.retry({ bookingId: retryFixture.booking._id, userId: retryFixture.booking.userId });
check('failed payment retry reactivates the same owned booking and reuses its provider order', () => {
  assert.equal(retriedOrder.orderId, firstTry.orderId);
  assert.equal(retriedOrder.amount, 12500);
  assert.equal(retriedOrder.currency, 'INR');
  assert.equal(retryFixture.state.providerOrders, 1);
  assert.equal(retryFixture.state.attempt.status, 'PENDING');
  assert.equal(retryFixture.state.attempt.outcome, 'PENDING');
});
const repeatedRetries = await Promise.all([
  retryFixture.service.retry({ bookingId: retryFixture.booking._id, userId: retryFixture.booking.userId }),
  retryFixture.service.retry({ bookingId: retryFixture.booking._id, userId: retryFixture.booking.userId }),
]);
check('repeated concurrent retry requests return one existing active order', () => {
  assert.equal(repeatedRetries[0].orderId, firstTry.orderId);
  assert.equal(repeatedRetries[1].orderId, firstTry.orderId);
  assert.equal(retryFixture.state.providerOrders, 1);
});
await rejectsCode(retryFixture.service.retry({ bookingId: retryFixture.booking._id, userId: 'another_user' }), 'BOOKING_NOT_FOUND');
check('payment retry is owner-scoped', () => assert.equal(retryFixture.state.providerOrders, 1));

const expiredRetry = fixture({ holdMinutes: 1 });
await expiredRetry.service.start({ bookingId: expiredRetry.booking._id, userId: expiredRetry.booking.userId });
expiredRetry.state.attempt.status = 'FAILED';
expiredRetry.state.attempt.outcome = 'FAILED';
expiredRetry.setNow(new Date(fixedNow.getTime() + 2 * 60000));
await rejectsCode(expiredRetry.service.retry({ bookingId: expiredRetry.booking._id, userId: expiredRetry.booking.userId }), 'BOOKING_HOLD_EXPIRED');
check('payment retry refuses expired holds and does not create another order', () => {
  assert.equal(expiredRetry.booking.status, 'EXPIRED');
  assert.equal(expiredRetry.state.providerOrders, 1);
  assert.equal(expiredRetry.state.ticket, null);
});

const alteredRetryAmount = fixture();
await alteredRetryAmount.service.start({ bookingId: alteredRetryAmount.booking._id, userId: alteredRetryAmount.booking.userId });
alteredRetryAmount.state.attempt.status = 'FAILED';
alteredRetryAmount.state.attempt.amountMinor += 1;
await rejectsCode(alteredRetryAmount.service.retry({ bookingId: alteredRetryAmount.booking._id, userId: alteredRetryAmount.booking.userId }), 'PAYMENT_ATTEMPT_AMOUNT_MISMATCH');
check('retry rejects an existing attempt whose amount differs from server fare', () => assert.equal(alteredRetryAmount.state.providerOrders, 1));

const lateCaptureRetry = fixture();
await lateCaptureRetry.service.start({ bookingId: lateCaptureRetry.booking._id, userId: lateCaptureRetry.booking.userId });
lateCaptureRetry.state.attempt.status = 'FAILED';
lateCaptureRetry.state.attempt.outcome = 'FAILED';
await lateCaptureRetry.service.retry({ bookingId: lateCaptureRetry.booking._id, userId: lateCaptureRetry.booking.userId });
const lateCaptureResult = await lateCaptureRetry.service.processCapturedPayment(lateCaptureRetry.state.attempt, lateCaptureRetry.providerPayment);
check('late capture from the reused order confirms once and issues one ticket', () => {
  assert.equal(lateCaptureResult.status, 'CONFIRMED');
  assert.equal(lateCaptureRetry.booking.status, 'CONFIRMED');
  assert.equal(lateCaptureRetry.state.ticketCreates, 1);
});
const secondDirectCapture = await lateCaptureRetry.service.processCapturedPayment(lateCaptureRetry.state.attempt, { ...lateCaptureRetry.providerPayment, id: 'pay_test_second_capture' });
check('a second distinct capture is recorded for reconciliation without changing confirmation or duplicating its ticket', () => {
  assert.equal(secondDirectCapture.status, 'REVIEW'); assert.equal(secondDirectCapture.reconciliationRequired, true);
  assert.equal(lateCaptureRetry.booking.status, 'CONFIRMED');
  assert.equal(lateCaptureRetry.state.ticketCreates, 1); assert.equal(lateCaptureRetry.state.paymentRecords.size, 2);
});
await rejectsCode(started.service.verifyCheckout({ bookingId: started.booking._id, userId: started.booking.userId, paymentId: 'pay_test_a1', signature: 'invalid' }), 'INVALID_CHECKOUT_SIGNATURE');
check('invalid checkout signature cannot confirm or issue a ticket', () => { assert.equal(started.booking.status, 'PENDING'); assert.equal(started.state.ticket, null); });

const mismatch = fixture();
await mismatch.service.start({ bookingId: mismatch.booking._id, userId: mismatch.booking.userId });
mismatch.providerPayment.amount += 1;
await rejectsCode(mismatch.service.verifyCheckout({ bookingId: mismatch.booking._id, userId: mismatch.booking.userId, paymentId: mismatch.providerPayment.id, signature: sign('order_test_a1|pay_test_a1') }), 'CAPTURED_PAYMENT_MISMATCH');
check('provider amount mismatch remains under review with no ticket', () => { assert.equal(mismatch.state.attempt.status, 'REVIEW'); assert.equal(mismatch.booking.status, 'PENDING'); assert.equal(mismatch.state.ticket, null); });

for (const [field, value] of [['currency', 'USD'], ['order_id', 'order_other']]) {
  const invalid = fixture();
  await invalid.service.start({ bookingId: invalid.booking._id, userId: invalid.booking.userId });
  invalid.providerPayment[field] = value;
  await rejectsCode(invalid.service.verifyCheckout({ bookingId: invalid.booking._id, userId: invalid.booking.userId, paymentId: invalid.providerPayment.id, signature: sign('order_test_a1|pay_test_a1') }), 'CAPTURED_PAYMENT_MISMATCH');
}
check('provider currency and order mismatches are rejected', () => assert.ok(true));

const expired = fixture({ holdMinutes: 1 });
await expired.service.start({ bookingId: expired.booking._id, userId: expired.booking.userId });
expired.setNow(new Date(fixedNow.getTime() + 2 * 60000));
const expiredResult = await expired.service.processCapturedPayment(expired.state.attempt, expired.providerPayment);
check('captured payment after hold expiry is recorded for review but never confirms a ticket', () => {
  assert.equal(expiredResult.status, 'REVIEW'); assert.equal(expired.booking.status, 'EXPIRED'); assert.equal(expired.state.ticket, null);
});

const webhookFixture = fixture();
await webhookFixture.service.start({ bookingId: webhookFixture.booking._id, userId: webhookFixture.booking.userId });
const webhookBody = { event: 'payment.captured', payload: { payment: { entity: { id: 'pay_test_a1', order_id: 'order_test_a1', amount: 12500, currency: 'INR', status: 'captured' } } } };
const rawWebhook = Buffer.from(JSON.stringify(webhookBody));
const webhookSignature = sign(rawWebhook.toString());
const webhookFirst = await webhookFixture.service.handleWebhook({ rawBody: rawWebhook, signature: webhookSignature, eventId: 'evt_test_a1', body: webhookBody });
check('signed captured webhook fetches provider payment then confirms and issues one stable ticket', () => {
  assert.equal(webhookFirst.status, 'CONFIRMED'); assert.equal(webhookFixture.booking.status, 'CONFIRMED');
  assert.equal(webhookFixture.state.ticket.ticketNumber, `T-${webhookFixture.booking.pnr}`); assert.equal(webhookFixture.state.paymentWrites, 1);
  assert.equal(webhookFixture.state.eventCreateCalls, 1);
});
const repeatedCapture = await webhookFixture.service.processCapturedPayment(webhookFixture.state.attempt, webhookFixture.providerPayment);
check('repeated captured-payment verification preserves the same ticket reference', () => {
  assert.equal(repeatedCapture.ticketReference, `T-${webhookFixture.booking.pnr}`);
  assert.equal(webhookFixture.state.ticketCreates, 1);
  assert.equal(webhookFixture.seat.status, 'BOOKED');
});
check('Admin ticket references and Conductor manifest seats require confirmed booking state', () => {
  assert.equal(confirmedTicketReference({ status: 'PENDING' }, webhookFixture.state.ticket), null);
  assert.equal(confirmedTicketReference(webhookFixture.booking, webhookFixture.state.ticket), `T-${webhookFixture.booking.pnr}`);
  assert.equal(isManifestEligibleSeat({ status: 'BOOKED', bookingId: { status: 'PENDING' } }), false);
  assert.equal(isManifestEligibleSeat({ status: 'HELD', bookingId: { status: 'CONFIRMED' } }), false);
  assert.equal(isManifestEligibleSeat({ status: 'BOOKED', bookingId: { status: 'CONFIRMED' } }), true);
});
const webhookReplay = await webhookFixture.service.handleWebhook({ rawBody: rawWebhook, signature: webhookSignature, eventId: 'evt_test_a1', body: webhookBody });
check('duplicate webhook delivery is idempotent and does not issue a second ticket', () => {
  assert.equal(webhookReplay.duplicate, true); assert.equal(webhookFixture.state.ticketCreates, 1); assert.equal(webhookFixture.state.paymentWrites, 1);
  assert.equal(webhookFixture.state.eventCreateCalls, 2);
});
check('successfully processed webhook is durably terminal and increments only one event claim', () => {
  const event = webhookFixture.state.events.get('evt_test_a1');
  assert.equal(event.state, 'PROCESSED'); assert.equal(event.processingAttempts, 1); assert.equal(event.processingToken, undefined);
});
await rejectsCode(webhookFixture.service.handleWebhook({ rawBody: rawWebhook, signature: 'bad', eventId: 'evt_bad', body: webhookBody }), 'INVALID_WEBHOOK_SIGNATURE');
check('failed webhook signature is rejected before event persistence', () => assert.equal(webhookFixture.state.events.has('evt_bad'), false));

const bookingAmountMismatch = fixture();
await bookingAmountMismatch.service.start({ bookingId: bookingAmountMismatch.booking._id, userId: bookingAmountMismatch.booking.userId });
bookingAmountMismatch.booking.totalAmount = 130;
const mismatchWebhookEvent = Buffer.from(JSON.stringify(webhookBody));
const mismatchWebhookResult = await bookingAmountMismatch.service.handleWebhook({
  rawBody: mismatchWebhookEvent,
  signature: sign(mismatchWebhookEvent.toString()),
  eventId: 'evt_booking_amount_mismatch',
  body: webhookBody,
});
check('captured payment with booking total different from attempt is quarantined without confirmation or ticket', () => {
  assert.equal(mismatchWebhookResult.status, 'REVIEW');
  assert.equal(bookingAmountMismatch.booking.totalAmount, 130);
  assert.equal(bookingAmountMismatch.booking.status, 'PENDING');
  assert.equal(bookingAmountMismatch.state.attempt.status, 'REVIEW');
  assert.equal(bookingAmountMismatch.state.attempt.safeErrorCode, 'BOOKING_PAYMENT_AMOUNT_MISMATCH');
  assert.equal(bookingAmountMismatch.state.paymentWrites, 1);
  assert.equal(bookingAmountMismatch.state.ticket, null);
  assert.equal(bookingAmountMismatch.state.seat.status, 'HELD');
});

const transientWebhook = fixture();
await transientWebhook.service.start({ bookingId: transientWebhook.booking._id, userId: transientWebhook.booking.userId });
let failFetchOnce = true;
transientWebhook.provider.fetchPayment = async (id = transientWebhook.providerPayment.id) => {
  transientWebhook.state.providerFetches += 1;
  if (failFetchOnce) { failFetchOnce = false; throw new Error('mock transient provider failure'); }
  return { ...transientWebhook.providerPayment, id };
};
await assert.rejects(transientWebhook.service.handleWebhook({ rawBody: rawWebhook, signature: webhookSignature, eventId: 'evt_retry', body: webhookBody }), (error) => error.code === 'PAYMENT_PROVIDER_UNAVAILABLE' && error.status === 502);
const transientRetry = await transientWebhook.service.handleWebhook({ rawBody: rawWebhook, signature: webhookSignature, eventId: 'evt_retry', body: webhookBody });
check('transient provider failure records RETRY and the same event can be reclaimed successfully', () => {
  assert.equal(transientRetry.status, 'CONFIRMED'); assert.equal(transientWebhook.state.events.get('evt_retry').state, 'PROCESSED');
  assert.equal(transientWebhook.state.providerFetches, 2); assert.equal(transientWebhook.state.ticketCreates, 1);
});

const staleWebhook = fixture();
await staleWebhook.service.start({ bookingId: staleWebhook.booking._id, userId: staleWebhook.booking.userId });
await staleWebhook.store.createWebhookEvent({ provider: 'RAZORPAY', eventId: 'evt_stale', payloadHash: createHash('sha256').update(rawWebhook).digest('hex'), state: 'RECEIVED' });
const staleEvent = staleWebhook.state.events.get('evt_stale');
Object.assign(staleEvent, { state: 'PROCESSING', processingToken: 'previous-process', processingStartedAt: new Date(fixedNow.getTime() - 6 * 60 * 1000), processingAttempts: 1 });
const staleResult = await staleWebhook.service.handleWebhook({ rawBody: rawWebhook, signature: webhookSignature, eventId: 'evt_stale', body: webhookBody });
check('a processing lease left by a stopped process can be reclaimed after its timeout', () => {
  assert.equal(staleResult.status, 'CONFIRMED'); assert.equal(staleEvent.processingAttempts, 2);
  assert.equal(staleEvent.state, 'PROCESSED'); assert.equal(staleWebhook.state.ticketCreates, 1);
});

const concurrentWebhook = fixture();
await concurrentWebhook.service.start({ bookingId: concurrentWebhook.booking._id, userId: concurrentWebhook.booking.userId });
let releaseProvider;
let providerEntered;
const enteredProvider = new Promise((resolve) => { providerEntered = resolve; });
const providerRelease = new Promise((resolve) => { releaseProvider = resolve; });
concurrentWebhook.provider.fetchPayment = async (id = concurrentWebhook.providerPayment.id) => {
  concurrentWebhook.state.providerFetches += 1; providerEntered(); await providerRelease;
  return { ...concurrentWebhook.providerPayment, id };
};
const concurrentDelivery = concurrentWebhook.service.handleWebhook({ rawBody: rawWebhook, signature: webhookSignature, eventId: 'evt_concurrent', body: webhookBody });
await enteredProvider;
await rejectsCode(concurrentWebhook.service.handleWebhook({ rawBody: rawWebhook, signature: webhookSignature, eventId: 'evt_concurrent', body: webhookBody }), 'WEBHOOK_PROCESSING');
releaseProvider();
const concurrentResult = await concurrentDelivery;
check('simultaneous identical webhook delivery gets one active worker and one capture effect', () => {
  assert.equal(concurrentResult.status, 'CONFIRMED'); assert.equal(concurrentWebhook.state.providerFetches, 1);
  assert.equal(concurrentWebhook.state.paymentWrites, 1); assert.equal(concurrentWebhook.state.ticketCreates, 1);
});

const captureConflict = fixture();
await captureConflict.service.start({ bookingId: captureConflict.booking._id, userId: captureConflict.booking.userId });
await captureConflict.service.handleWebhook({ rawBody: rawWebhook, signature: webhookSignature, eventId: 'evt_capture_first', body: webhookBody });
const secondCapture = { ...captureConflict.providerPayment, id: 'pay_test_second' };
captureConflict.state.paymentLookup = new Map([[secondCapture.id, secondCapture]]);
const secondCaptureBody = { event: 'payment.captured', payload: { payment: { entity: { id: secondCapture.id, order_id: secondCapture.order_id, amount: secondCapture.amount, currency: secondCapture.currency, status: 'captured' } } } };
const secondCaptureRaw = Buffer.from(JSON.stringify(secondCaptureBody));
const secondCaptureResult = await captureConflict.service.handleWebhook({ rawBody: secondCaptureRaw, signature: sign(secondCaptureRaw.toString()), eventId: 'evt_capture_second', body: secondCaptureBody });
check('distinct captured payment IDs are recorded for reconciliation without replacing confirmation or issuing another ticket', () => {
  assert.equal(secondCaptureResult.status, 'REVIEW'); assert.equal(secondCaptureResult.reconciliationRequired, true);
  assert.equal(captureConflict.state.attempt.status, 'REVIEW');
  assert.equal(captureConflict.state.attempt.safeErrorCode, 'MULTIPLE_CAPTURED_PAYMENTS_REQUIRES_RECONCILIATION');
  assert.equal(captureConflict.state.paymentRecords.size, 2); assert.equal(captureConflict.booking.status, 'CONFIRMED');
  assert.equal(captureConflict.state.ticketCreates, 1);
});

const concurrent = fixture();
const concurrentOrders = await Promise.allSettled([
  concurrent.service.start({ bookingId: concurrent.booking._id, userId: concurrent.booking.userId }),
  concurrent.service.start({ bookingId: concurrent.booking._id, userId: concurrent.booking.userId }),
]);
check('concurrent payment starts create at most one provider order', () => {
  assert.equal(concurrentOrders.filter((row) => row.status === 'fulfilled').length, 2);
  assert.equal(concurrentOrders[0].value.orderId, concurrentOrders[1].value.orderId);
  assert.equal(concurrent.state.providerOrders, 1);
});

const providerFailure = fixture();
providerFailure.service = createPaymentLifecycleService({ store: providerFailure.store, provider: { ...providerFailure.providerPayment, configured: () => true, keyId: () => 'rzp_test_mock', async createOrder() { throw new Error('redacted provider error'); }, webhookSecret: () => syntheticSecret }, env: { RAZORPAY_KEY_SECRET: syntheticSecret }, clock: () => new Date(fixedNow) });
await assert.rejects(providerFailure.service.start({ bookingId: providerFailure.booking._id, userId: providerFailure.booking.userId }), /PAYMENT_PROVIDER_UNAVAILABLE/);
check('provider failure creates no successful payment or ticket and records review-needed attempt', () => {
  assert.equal(providerFailure.state.attempt.status, 'REVIEW'); assert.equal(providerFailure.state.payment, null); assert.equal(providerFailure.state.ticket, null);
});

// Exercise mounted Express authorization without connecting to MongoDB.
process.env.NODE_ENV = 'test';
const previousJwtSecret = process.env.JWT_SECRET;
process.env.JWT_SECRET = 'phase9-mock-jwt-secret-39f7c1a2e85b4d06';
const [{ default: app }, { generateToken }] = await Promise.all([
  import('../server.js'), import('../middleware/auth.js'),
]);
const { User } = await import('../models/User.js');
const originalFindById = User.findById;
// The mounted-route check uses a mocked active Admin record; it does not need MongoDB.
User.findById = (id) => ({
  select() {
    return {
      lean: async () => String(id) === '000000000000000000000001'
        ? { status: 'ACTIVE', role: 'ADMIN' }
        : null,
    };
  },
});
const server = app.listen(0, '127.0.0.1');
await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
try {
  const url = `http://127.0.0.1:${server.address().port}/api/v1/payments/bookings/000000000000000000000001`;
  const anonymous = await fetch(url);
  check('payment status endpoint rejects unauthenticated callers', () => assert.equal(anonymous.status, 401));
  const adminToken = generateToken({ id: '000000000000000000000001', role: 'ADMIN' });
  const admin = await fetch(`${url}/order`, { method: 'POST', headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' }, body: '{}' });
  check('payment order endpoint rejects non-passenger roles', () => assert.equal(admin.status, 403));
  const adminRetry = await fetch(`${url}/retry`, { method: 'POST', headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' }, body: '{}' });
  check('payment retry endpoint rejects non-passenger roles', () => assert.equal(adminRetry.status, 403));
  const config = await fetch('http://127.0.0.1:' + server.address().port + '/api/v1/payments/config').then((response) => response.json());
  check('public provider config reflects only explicit backend test-mode readiness', () => {
    assert.equal(config.data.enabled, isRazorpayTestConfigured(process.env));
    assert.equal(config.data.mode, config.data.enabled ? 'test' : 'disabled');
  });
} finally {
  await new Promise((resolve) => server.close(resolve));
  User.findById = originalFindById;
  if (previousJwtSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = previousJwtSecret;
}

console.log(`\n${ok.length}/${ok.length} Phase 9 checks passed. Lifecycle checks use an injected mock provider and in-memory store; mounted Express auth uses a mocked User lookup. No MongoDB, Razorpay sandbox, or real charge was used.`);
