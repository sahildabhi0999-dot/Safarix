// Passenger booking cancellation: refund policy + cancellation workflow.
// The workflow talks to an injected store so it can be unit-tested without MongoDB.

export const REFUND_POLICY = Object.freeze([
  { minHoursBeforeDeparture: 24, refundPercent: 90, label: 'More than 24 hours before departure' },
  { minHoursBeforeDeparture: 6, refundPercent: 50, label: '6 to 24 hours before departure' },
  { minHoursBeforeDeparture: 0, refundPercent: 0, label: 'Less than 6 hours before departure' },
]);

const CANCELLABLE_STATUSES = ['CONFIRMED', 'PENDING'];

const httpError = (status, message) => Object.assign(new Error(message), { status });

export const departureDate = (booking) => {
  // Strict format check: V8 parses odd strings (e.g. "undefinedTundefined:00") into valid dates.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(booking?.journeyDate || '') || !/^\d{2}:\d{2}$/.test(booking?.departureTime || '')) return new Date(NaN);
  return new Date(`${booking.journeyDate}T${booking.departureTime}:00`);
};

export const calculateRefund = (booking, payment, now = new Date()) => {
  const departure = departureDate(booking);
  if (Number.isNaN(departure.getTime())) throw httpError(409, 'Booking departure time is invalid.');
  const hoursLeft = (departure.getTime() - now.getTime()) / 36e5;
  const paid = booking.status === 'CONFIRMED' && Boolean(payment) && ['PAID', 'DEMO'].includes(payment.status);
  const tier = REFUND_POLICY.find((item) => hoursLeft >= item.minHoursBeforeDeparture) || REFUND_POLICY.at(-1);
  const refundPercent = paid ? tier.refundPercent : 0;
  const paidAmount = paid ? Number(payment.amount ?? booking.totalAmount) : 0;
  const refundAmount = Math.round(paidAmount * refundPercent) / 100;
  return {
    cancellable: hoursLeft > 0 && CANCELLABLE_STATUSES.includes(booking.status),
    hoursBeforeDeparture: Math.max(0, Math.floor(hoursLeft * 10) / 10),
    refundPercent,
    refundAmount,
    paidAmount,
    policy: paid ? tier.label : 'No payment was captured, so no refund applies',
    paymentMethod: payment?.paymentMethod || null,
    // Demo and wallet payments settle without an external payment gateway.
    // Provider (Razorpay) refunds are not automated yet and stay PENDING for manual action.
    refundStatus: refundAmount === 0 ? 'PROCESSED' : ['DEMO_PAYMENT', 'WALLET'].includes(payment?.paymentMethod) ? 'PROCESSED' : 'PENDING',
  };
};

export const createCancellationService = (store, { now = () => new Date() } = {}) => {
  const load = async (bookingId, userId) => {
    const booking = await store.getBooking(bookingId, userId);
    if (!booking) throw httpError(404, 'Booking not found.');
    return booking;
  };

  const quote = async ({ bookingId, userId }) => {
    const booking = await load(bookingId, userId);
    if (booking.status === 'CANCELLED') throw httpError(409, 'Booking is already cancelled.');
    if (!CANCELLABLE_STATUSES.includes(booking.status)) throw httpError(409, `A ${booking.status.toLowerCase()} booking cannot be cancelled.`);
    const payment = await store.getPayment(booking._id);
    return { booking, ...calculateRefund(booking, payment, now()) };
  };

  const cancel = async ({ bookingId, userId, reason }) => {
    const booking = await load(bookingId, userId);
    if (booking.status === 'CANCELLED') {
      // Replay-safe: report the original cancellation instead of failing.
      const existing = await store.getCancellation(booking._id);
      return { replayed: true, booking, cancellation: existing };
    }
    const details = await quote({ bookingId, userId });
    if (!details.cancellable) throw httpError(409, 'This journey has already departed and cannot be cancelled.');

    const cancelledAt = now();
    const updated = await store.markCancelled(booking._id, CANCELLABLE_STATUSES, cancelledAt);
    if (!updated) throw httpError(409, 'Booking changed while cancelling. Please refresh and try again.');

    await store.releaseSeats(booking._id);
    await store.cancelOpenPaymentAttempts(booking._id);
    await store.cancelTicket(booking._id);
    const cancellation = await store.createCancellation({
      bookingId: booking._id,
      userId,
      cancelledAt,
      reason: String(reason || '').trim().slice(0, 200) || 'Passenger requested cancellation',
      refundAmount: details.refundAmount,
      refundStatus: details.refundStatus,
    });
    if (details.refundAmount > 0 && details.refundStatus === 'PROCESSED') {
      await store.markPaymentRefunded(booking._id);
      if (details.paymentMethod === 'WALLET') await store.creditWallet?.(userId, details.refundAmount);
    }
    return { replayed: false, booking: updated, cancellation, refund: details };
  };

  return { quote, cancel };
};
