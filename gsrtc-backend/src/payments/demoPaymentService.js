import { calculateBookingPrice } from '../bookings/bookingPricing.js';
import { MongoConfigurationError, resolveDemoPaymentStartupConfig } from '../config/dbConfig.js';

const asId = (value) => String(value?._id || value);
const PAYMENT_OPTIONS = new Set(['UPI', 'CARD', 'NETBANKING']);

export class DemoPaymentError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

export function isDemoPaymentEnabled(env = process.env, connection = {}) {
  let config;
  try {
    config = resolveDemoPaymentStartupConfig(env);
  } catch (error) {
    if (error instanceof MongoConfigurationError) return false;
    throw error;
  }
  const host = String(connection?.host || '').toLowerCase();
  return Boolean(config)
    && connection?.readyState === 1
    && config.mode === 'ATLAS'
    && host.length > 0
    && host !== 'localhost'
    && !host.endsWith('.localhost')
    && host !== '::1'
    && !/^127(?:\.\d{1,3}){3}$/.test(host)
    && connection.name === config.databaseName
    && ['development', 'test'].includes(String(env.NODE_ENV || '').toLowerCase());
}

export function createDemoPaymentService({ store, clock = () => new Date() }) {
  if (!store) throw new TypeError('A demo payment store is required.');

  async function pay({ bookingId, userId, currency, amount, paymentOption }) {
    const booking = await store.getBooking(bookingId, userId);
    if (!booking) throw new DemoPaymentError(404, 'BOOKING_NOT_FOUND');
    if (booking.bookingMode !== 'DEMO_PAYMENT') throw new DemoPaymentError(409, 'DEMO_PAYMENT_NOT_AVAILABLE');
    const schedule = await store.getSchedule(booking.scheduleId);
    const seats = Array.isArray(booking.seats) ? booking.seats : [];
    const price = calculateBookingPrice(schedule?.baseFare, seats.length);
    if (!price || Math.round(Number(booking.totalAmount) * 100) !== price.amountMinor
      || (amount !== undefined && (!Number.isFinite(Number(amount)) || Math.round(Number(amount) * 100) !== price.amountMinor))) {
      throw new DemoPaymentError(409, 'BOOKING_FARE_MISMATCH');
    }
    if (currency !== 'INR' || price.currency !== 'INR') throw new DemoPaymentError(400, 'INVALID_PAYMENT_CURRENCY');
    if (!PAYMENT_OPTIONS.has(paymentOption)) throw new DemoPaymentError(400, 'INVALID_DEMO_PAYMENT_OPTION');

    const transactionId = `DEMO_PAYMENT_${asId(booking._id)}`;
    const existing = await store.getDemoPayment(booking._id);
    if (existing) {
      if (booking.status !== 'CONFIRMED') throw new DemoPaymentError(409, 'DEMO_PAYMENT_RECORD_MISMATCH');
      if (existing.transactionId !== transactionId || existing.amount !== price.totalAmount || existing.currency !== 'INR') {
        throw new DemoPaymentError(409, 'DEMO_PAYMENT_RECORD_MISMATCH');
      }
      const ticket = await store.createTicket(await store.getBookingById(booking._id));
      return { status: 'CONFIRMED', paymentStatus: 'DEMO', paymentMethod: 'DEMO_PAYMENT', paymentOption: existing.paymentOption || paymentOption, ticketReference: ticket.ticketNumber, demo: true };
    }

    if (await store.getAttemptByBooking(booking._id)) throw new DemoPaymentError(409, 'DEMO_PAYMENT_NOT_AVAILABLE');
    const otherPayment = await store.getPaymentForBooking(booking._id);
    if (otherPayment) throw new DemoPaymentError(409, 'DEMO_PAYMENT_NOT_AVAILABLE');
    const persistAndIssue = async (confirmedBooking) => {
      const payment = await store.saveDemoPayment({
        bookingId: booking._id, userId, transactionId, paymentMethod: 'DEMO_PAYMENT', paymentOption,
        amount: price.totalAmount, currency: price.currency, status: 'DEMO', paidAt: now,
      });
      const ticket = await store.createTicket(confirmedBooking);
      return { status: 'CONFIRMED', paymentStatus: payment.status, paymentMethod: payment.paymentMethod, paymentOption: payment.paymentOption, ticketReference: ticket.ticketNumber, demo: true };
    };
    const now = clock();
    if (booking.status === 'CONFIRMED') {
      if (await store.allSeatsClaimed(booking)) return persistAndIssue(booking);
      throw new DemoPaymentError(409, 'BOOKING_NOT_PAYABLE');
    }
    if (booking.status !== 'PENDING' || !booking.holdExpiresAt || new Date(booking.holdExpiresAt) <= now) {
      const holdExpired = booking.status === 'PENDING';
      if (holdExpired) await store.expireBooking(booking._id, now);
      throw new DemoPaymentError(409, holdExpired ? 'BOOKING_HOLD_EXPIRED' : 'BOOKING_NOT_PAYABLE');
    }
    const held = await store.getSeats(booking._id);
    if (!seats.length || !seats.every((label) => held.some((row) => row.seatNumber.toUpperCase() === label.toUpperCase() && row.status === 'HELD' && row.holdExpiresAt && new Date(row.holdExpiresAt) > now))) {
      const latest = await store.getBookingById(booking._id);
      if (latest?.status === 'CONFIRMED' && await store.allSeatsClaimed(latest)) return persistAndIssue(latest);
      throw new DemoPaymentError(409, 'BOOKING_SEATS_NOT_HELD');
    }

    if (!await store.claimSeats(booking, now)) throw new DemoPaymentError(409, 'BOOKING_SEATS_NOT_HELD');
    const confirmed = await store.confirmBooking(booking._id, now);
    const confirmedBooking = confirmed || await store.getBookingById(booking._id);
    if (!confirmedBooking || confirmedBooking.status !== 'CONFIRMED') throw new DemoPaymentError(409, 'BOOKING_CONFIRMATION_FAILED');
    return persistAndIssue(confirmedBooking);
  }

  return { pay };
}
