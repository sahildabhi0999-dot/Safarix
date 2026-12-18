import { createHash, randomUUID } from 'node:crypto';
import { verifyCheckoutSignature, verifyWebhookSignature } from './razorpayScaffold.js';
import { calculateBookingPrice } from '../bookings/bookingPricing.js';

export class PaymentLifecycleError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

const asId = (value) => String(value?._id || value);
const safeFailureCode = (value) => typeof value === 'string' && /^[A-Z0-9_]{1,80}$/i.test(value) ? value.toUpperCase() : 'PROVIDER_PAYMENT_FAILED';
const WEBHOOK_PROCESSING_LEASE_MS = 5 * 60 * 1000;

export function createPaymentLifecycleService({ store, provider, env = process.env, clock = () => new Date() }) {
  const requireProvider = () => {
    if (!provider.configured()) throw new PaymentLifecycleError(503, 'PAYMENT_PROVIDER_TEST_MODE_DISABLED');
  };

  async function createOrder(booking, userId) {
    const schedule = await store.getSchedule(booking.scheduleId);
    const seats = Array.isArray(booking.seats) ? booking.seats : [];
    const price = calculateBookingPrice(schedule?.baseFare, seats.length);
    const expectedAmount = price?.amountMinor;
    if (!price || !Number.isFinite(Number(booking.totalAmount)) || expectedAmount !== Math.round(Number(booking.totalAmount) * 100)) {
      throw new PaymentLifecycleError(409, 'BOOKING_FARE_MISMATCH');
    }
    const now = clock();
    if (!booking.holdExpiresAt || new Date(booking.holdExpiresAt) <= now) {
      await store.expireBooking(booking._id);
      throw new PaymentLifecycleError(409, 'BOOKING_HOLD_EXPIRED');
    }
    const rows = await store.getSeats(booking._id);
    if (seats.length === 0 || !seats.every((seat) => rows.some((row) => row.seatNumber === seat && row.status === 'HELD' && row.holdExpiresAt && new Date(row.holdExpiresAt) > now))) {
      throw new PaymentLifecycleError(409, 'BOOKING_SEATS_NOT_HELD');
    }

    let attempt = await store.getAttemptByBooking(booking._id);
    if (attempt) {
      if (attempt.provider !== 'RAZORPAY' || attempt.amountMinor !== expectedAmount || attempt.currency !== 'INR') {
        throw new PaymentLifecycleError(409, 'PAYMENT_ATTEMPT_AMOUNT_MISMATCH');
      }
      if (attempt.status === 'PENDING' && attempt.providerOrderId) return attempt;
      if (attempt.status === 'FAILED' && attempt.providerOrderId) {
        const retried = await store.updateAttempt(attempt._id, { status: 'FAILED', providerOrderId: attempt.providerOrderId }, {
          status: 'PENDING', outcome: 'PENDING', safeErrorCode: null,
        });
        if (retried?.status === 'PENDING' && retried.providerOrderId) return retried;
        // A concurrent retry may have already reactivated this same order.
        attempt = await store.getAttemptByBooking(booking._id);
        if (attempt?.status === 'PENDING' && attempt.providerOrderId && attempt.amountMinor === expectedAmount && attempt.currency === 'INR') return attempt;
      }
      throw new PaymentLifecycleError(409, 'PAYMENT_ATTEMPT_ALREADY_EXISTS');
    }
    try {
      attempt = await store.createAttempt({
        bookingId: booking._id, userId, provider: 'RAZORPAY', idempotencyKey: asId(booking._id),
        amountMinor: expectedAmount, currency: 'INR', status: 'CREATING', outcome: 'PENDING',
      });
    } catch (error) {
      if (error?.code !== 11000) throw error;
      attempt = await store.getAttemptByBooking(booking._id);
      if (attempt?.status === 'PENDING' && attempt.providerOrderId) return attempt;
      throw new PaymentLifecycleError(409, 'PAYMENT_ATTEMPT_ALREADY_EXISTS');
    }

    let order;
    try {
      order = await provider.createOrder({
        amount: expectedAmount,
        currency: 'INR',
        receipt: `GS${asId(booking._id)}`,
        notes: { bookingId: asId(booking._id), userId: asId(userId) },
      });
    } catch {
      await store.updateAttempt(attempt._id, {}, { status: 'REVIEW', safeErrorCode: 'PROVIDER_ORDER_RESULT_UNKNOWN' });
      throw new PaymentLifecycleError(502, 'PAYMENT_PROVIDER_UNAVAILABLE');
    }
    if (!order?.id || Number(order.amount) !== expectedAmount || order.currency !== 'INR') {
      await store.updateAttempt(attempt._id, {}, { status: 'REVIEW', safeErrorCode: 'PROVIDER_ORDER_MISMATCH' });
      throw new PaymentLifecycleError(502, 'PAYMENT_PROVIDER_ORDER_MISMATCH');
    }
    const saved = await store.updateAttempt(attempt._id, { status: 'CREATING' }, { status: 'PENDING', providerOrderId: order.id, safeErrorCode: null });
    if (!saved) throw new PaymentLifecycleError(409, 'PAYMENT_ATTEMPT_STATE_CHANGED');
    return saved;
  }

  async function start({ bookingId, userId }) {
    requireProvider();
    const booking = await store.getBooking(bookingId, userId);
    if (!booking) throw new PaymentLifecycleError(404, 'BOOKING_NOT_FOUND');
    if (booking.status !== 'PENDING') throw new PaymentLifecycleError(409, 'BOOKING_NOT_PAYABLE');
    const attempt = await createOrder(booking, userId);
    return { attemptId: asId(attempt._id), orderId: attempt.providerOrderId, amount: attempt.amountMinor, currency: attempt.currency, keyId: provider.keyId(), status: attempt.status };
  }

  async function retry({ bookingId, userId }) {
    requireProvider();
    const booking = await store.getBooking(bookingId, userId);
    if (!booking) throw new PaymentLifecycleError(404, 'BOOKING_NOT_FOUND');
    if (booking.status !== 'PENDING') throw new PaymentLifecycleError(409, 'BOOKING_NOT_PAYABLE');
    const attempt = await store.getAttemptForBookingOwner(bookingId, userId);
    if (!attempt || !attempt.providerOrderId || !['FAILED', 'PENDING'].includes(attempt.status)) {
      throw new PaymentLifecycleError(409, 'PAYMENT_RETRY_NOT_AVAILABLE');
    }
    // createOrder revalidates the live server fare, booking amount, hold expiry,
    // and held seats before it reuses/reactivates the existing provider order.
    const retried = await createOrder(booking, userId);
    return { attemptId: asId(retried._id), orderId: retried.providerOrderId, amount: retried.amountMinor, currency: retried.currency, keyId: provider.keyId(), status: retried.status };
  }

  async function paymentStatus({ bookingId, userId }) {
    let booking = await store.getBooking(bookingId, userId);
    if (!booking) throw new PaymentLifecycleError(404, 'BOOKING_NOT_FOUND');
    if (booking.status === 'EXPIRED' || (booking.status === 'PENDING' && booking.holdExpiresAt && new Date(booking.holdExpiresAt) <= clock())) {
      await store.expireBooking(booking._id);
      booking = await store.getBooking(bookingId, userId);
    }
    const attempt = await store.getAttemptForBookingOwner(bookingId, userId);
    const demoPayment = await store.getDemoPayment?.(bookingId);
    const ticket = booking.status === 'CONFIRMED' ? await store.getTicketForBooking(bookingId) : null;
    const expired = booking.status === 'EXPIRED' || (booking.status === 'PENDING' && booking.holdExpiresAt && new Date(booking.holdExpiresAt) <= clock());
    return {
      bookingStatus: booking.status,
      paymentStatus: demoPayment ? 'DEMO' : attempt?.status || (expired ? 'EXPIRED' : 'UNPAID'),
      paymentMethod: demoPayment?.paymentMethod || null,
      paymentOption: demoPayment?.paymentOption || null,
      outcome: demoPayment ? 'DEMO' : attempt?.outcome || (expired ? 'EXPIRED' : 'UNPAID'),
      ticketReference: booking.status === 'CONFIRMED' ? ticket?.ticketNumber || null : null,
      holdExpiresAt: booking.holdExpiresAt || null,
    };
  }

  async function processCapturedPayment(attempt, payment) {
    if (!payment || payment.status !== 'captured' || payment.order_id !== attempt.providerOrderId || Number(payment.amount) !== attempt.amountMinor || payment.currency !== attempt.currency || typeof payment.id !== 'string' || !payment.id) {
      await store.updateAttempt(attempt._id, {}, { status: 'REVIEW', outcome: 'PENDING', safeErrorCode: 'CAPTURED_PAYMENT_MISMATCH' });
      throw new PaymentLifecycleError(409, 'CAPTURED_PAYMENT_MISMATCH');
    }
    const recordConflictingCapture = async (currentAttempt) => {
      // This is a real second capture: persist it for reconciliation, but never
      // let it replace the booking's first capture or issue another ticket.
      await store.saveCapturedPayment(currentAttempt, payment);
      await store.updateAttempt(currentAttempt._id, {
        providerPaymentId: currentAttempt.providerPaymentId,
      }, { status: 'REVIEW', outcome: 'CAPTURED', safeErrorCode: 'MULTIPLE_CAPTURED_PAYMENTS_REQUIRES_RECONCILIATION' });
      return { status: 'REVIEW', reconciliationRequired: true, ticketReference: null };
    };
    if (attempt.safeErrorCode === 'MULTIPLE_CAPTURED_PAYMENTS_REQUIRES_RECONCILIATION') {
      return { status: 'REVIEW', reconciliationRequired: true, ticketReference: null };
    }
    if (attempt.providerPaymentId && attempt.providerPaymentId !== payment.id) return recordConflictingCapture(attempt);
    const capturedAt = payment.created_at ? new Date(payment.created_at * 1000) : clock();
    const capturedAttempt = await store.updateAttempt(attempt._id, {
      status: { $in: ['PENDING', 'FAILED', 'EXPIRED', 'CAPTURED', 'REVIEW', 'CONFIRMED'] },
      $or: [{ providerPaymentId: null }, { providerPaymentId: payment.id }],
    }, {
      status: attempt.status === 'CONFIRMED' ? 'CONFIRMED' : 'CAPTURED', outcome: 'CAPTURED', providerPaymentId: payment.id,
      capturedAt, verifiedAt: clock(), safeErrorCode: null,
    });
    if (!capturedAttempt) {
      const currentAttempt = await store.getAttemptById(attempt._id);
      if (currentAttempt?.providerPaymentId && currentAttempt.providerPaymentId !== payment.id) return recordConflictingCapture(currentAttempt);
      throw new PaymentLifecycleError(409, 'PAYMENT_ATTEMPT_STATE_CHANGED');
    }
    await store.saveCapturedPayment(capturedAttempt, payment);

    const booking = await store.getBookingById(capturedAttempt.bookingId);
    if (!booking) {
      await store.updateAttempt(capturedAttempt._id, { providerPaymentId: payment.id, status: { $in: ['CAPTURED', 'CONFIRMED'] } }, { status: 'REVIEW', safeErrorCode: 'BOOKING_MISSING_AFTER_CAPTURE' });
      return { status: 'REVIEW', ticketReference: null };
    }
    const bookingAmount = Number(booking.totalAmount);
    const bookingAmountMinor = Math.round(bookingAmount * 100);
    if (
      capturedAttempt.currency !== 'INR'
      || !Number.isFinite(bookingAmount)
      || !Number.isSafeInteger(bookingAmountMinor)
      || bookingAmountMinor !== capturedAttempt.amountMinor
    ) {
      await store.updateAttempt(capturedAttempt._id, {
        providerPaymentId: payment.id,
        status: { $in: ['CAPTURED', 'CONFIRMED'] },
      }, { status: 'REVIEW', outcome: 'CAPTURED', safeErrorCode: 'BOOKING_PAYMENT_AMOUNT_MISMATCH' });
      return { status: 'REVIEW', ticketReference: null };
    }
    if (booking.status === 'CONFIRMED') {
      const ticket = await store.createTicket(booking);
      const finished = await store.updateAttempt(capturedAttempt._id, { providerPaymentId: payment.id, status: { $in: ['CAPTURED', 'CONFIRMED'] } }, { status: 'CONFIRMED', confirmedAt: capturedAttempt.confirmedAt || clock(), safeErrorCode: null });
      if (!finished) return { status: 'REVIEW', reconciliationRequired: true, ticketReference: null };
      return { status: 'CONFIRMED', ticketReference: ticket.ticketNumber };
    }
    const now = clock();
    const holdActive = booking.status === 'PENDING' && booking.holdExpiresAt && new Date(booking.holdExpiresAt) > now;
    // On retry, all BOOKED seat rows for this same booking prove the claim step
    // completed before a prior process crashed. No other booking can own them.
    const seatsAlreadyClaimed = await store.allSeatsClaimed(booking);
    if (!holdActive && !seatsAlreadyClaimed) {
      await store.expireBooking(booking._id);
      await store.updateAttempt(capturedAttempt._id, { providerPaymentId: payment.id, status: { $in: ['CAPTURED', 'CONFIRMED'] } }, { status: 'REVIEW', safeErrorCode: 'CAPTURED_AFTER_HOLD_EXPIRY' });
      return { status: 'REVIEW', ticketReference: null };
    }
    if (!await store.claimSeats(booking, now)) {
      await store.updateAttempt(capturedAttempt._id, { providerPaymentId: payment.id, status: { $in: ['CAPTURED', 'CONFIRMED'] } }, { status: 'REVIEW', safeErrorCode: 'SEAT_CLAIM_REQUIRES_RECONCILIATION' });
      return { status: 'REVIEW', ticketReference: null };
    }
    const confirmed = (holdActive
      ? await store.confirmBooking(booking._id, now)
      : await store.confirmClaimedBooking(booking._id)) || await store.getConfirmedBooking(booking._id);
    if (!confirmed) {
      await store.updateAttempt(capturedAttempt._id, { providerPaymentId: payment.id, status: { $in: ['CAPTURED', 'CONFIRMED'] } }, { status: 'REVIEW', safeErrorCode: 'BOOKING_CONFIRMATION_REQUIRES_RECONCILIATION' });
      return { status: 'REVIEW', ticketReference: null };
    }
    const ticket = await store.createTicket(confirmed);
    const finished = await store.updateAttempt(capturedAttempt._id, { providerPaymentId: payment.id, status: { $in: ['CAPTURED', 'CONFIRMED'] } }, { status: 'CONFIRMED', confirmedAt: clock(), safeErrorCode: null });
    if (!finished) return { status: 'REVIEW', reconciliationRequired: true, ticketReference: null };
    return { status: 'CONFIRMED', ticketReference: ticket.ticketNumber };
  }

  async function verifyCheckout({ bookingId, userId, paymentId, signature }) {
    requireProvider();
    const booking = await store.getBooking(bookingId, userId);
    if (!booking) throw new PaymentLifecycleError(404, 'BOOKING_NOT_FOUND');
    const attempt = await store.getAttemptForBookingOwner(bookingId, userId);
    if (!attempt?.providerOrderId) throw new PaymentLifecycleError(409, 'PAYMENT_ORDER_NOT_FOUND');
    if (!verifyCheckoutSignature({ orderId: attempt.providerOrderId, paymentId, signature, secret: env.RAZORPAY_KEY_SECRET })) throw new PaymentLifecycleError(400, 'INVALID_CHECKOUT_SIGNATURE');
    let payment;
    try { payment = await provider.fetchPayment(paymentId); }
    catch { throw new PaymentLifecycleError(502, 'PAYMENT_PROVIDER_UNAVAILABLE'); }
    if (payment?.id !== paymentId) throw new PaymentLifecycleError(409, 'PROVIDER_PAYMENT_REFERENCE_MISMATCH');
    return processCapturedPayment(attempt, payment);
  }

  async function handleWebhook({ rawBody, signature, eventId, body }) {
    requireProvider();
    const secret = provider.webhookSecret();
    if (!verifyWebhookSignature({ rawBody, signature, secret })) throw new PaymentLifecycleError(401, 'INVALID_WEBHOOK_SIGNATURE');
    if (!eventId || typeof eventId !== 'string' || eventId.length > 200) throw new PaymentLifecycleError(400, 'INVALID_WEBHOOK_EVENT_ID');
    const payloadHash = createHash('sha256').update(rawBody).digest('hex');
    let event;
    try {
      event = await store.createWebhookEvent({ provider: 'RAZORPAY', eventId, payloadHash, state: 'RECEIVED' });
    } catch (error) {
      if (error?.code !== 11000) throw error;
      event = await store.getWebhookEvent(eventId);
      if (event?.payloadHash !== payloadHash) throw new PaymentLifecycleError(409, 'WEBHOOK_EVENT_ID_REPLAY_MISMATCH');
      if (['PROCESSED', 'IGNORED'].includes(event.state)) return { duplicate: true, state: event.state };
    }
    const claimToken = randomUUID();
    const now = clock();
    const claimed = await store.claimWebhookEvent(event._id, {
      token: claimToken,
      now,
      staleBefore: new Date(now.getTime() - WEBHOOK_PROCESSING_LEASE_MS),
    });
    if (!claimed) {
      const current = await store.getWebhookEvent(eventId);
      if (current?.payloadHash !== payloadHash) throw new PaymentLifecycleError(409, 'WEBHOOK_EVENT_ID_REPLAY_MISMATCH');
      if (['PROCESSED', 'IGNORED'].includes(current?.state)) return { duplicate: true, state: current.state };
      throw new PaymentLifecycleError(503, 'WEBHOOK_PROCESSING');
    }
    try {
      if (!['payment.captured', 'payment.failed'].includes(body?.event)) {
        const saved = await store.updateWebhookEvent(event._id, { state: 'IGNORED', processedAt: clock(), safeErrorCode: null }, claimToken);
        if (!saved) throw new PaymentLifecycleError(503, 'WEBHOOK_PROCESSING');
        return { duplicate: false, state: 'IGNORED' };
      }
      const entity = body?.payload?.payment?.entity;
      if (!entity?.order_id || !entity?.id) throw new PaymentLifecycleError(400, 'INVALID_WEBHOOK_PAYMENT');
      const attempt = await store.getAttemptByOrder(entity.order_id);
      if (!attempt) {
        const saved = await store.updateWebhookEvent(event._id, { state: 'IGNORED', processedAt: clock(), safeErrorCode: 'ORDER_NOT_FOUND' }, claimToken);
        if (!saved) throw new PaymentLifecycleError(503, 'WEBHOOK_PROCESSING');
        return { duplicate: false, state: 'IGNORED' };
      }
      let result;
      if (body.event === 'payment.failed') {
        await store.updateAttempt(attempt._id, { status: { $in: ['PENDING', 'FAILED'] } }, { status: 'FAILED', outcome: 'FAILED', safeErrorCode: safeFailureCode(entity.error_code) });
        result = { status: 'FAILED' };
      } else {
        let payment;
        try { payment = await provider.fetchPayment(entity.id); }
        catch { throw new PaymentLifecycleError(502, 'PAYMENT_PROVIDER_UNAVAILABLE'); }
        if (payment?.id !== entity.id) throw new PaymentLifecycleError(409, 'PROVIDER_PAYMENT_REFERENCE_MISMATCH');
        result = await processCapturedPayment(attempt, payment);
      }
      const saved = await store.updateWebhookEvent(event._id, { state: 'PROCESSED', processedAt: clock(), safeErrorCode: null }, claimToken);
      if (!saved) throw new PaymentLifecycleError(503, 'WEBHOOK_PROCESSING');
      return { duplicate: false, ...result };
    } catch (error) {
      await store.updateWebhookEvent(event._id, { state: 'RETRY', safeErrorCode: error.code || 'WEBHOOK_PROCESSING_FAILED' }, claimToken);
      throw error;
    }
  }

  return { start, retry, paymentStatus, verifyCheckout, handleWebhook, processCapturedPayment };
}
