import { calculateBookingPrice } from '../bookings/bookingPricing.js';

export class WalletPaymentError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export function createWalletPaymentService({ store, clock = () => new Date() }) {
  if (!store) throw new TypeError('A wallet payment store is required.');

  async function pay({ bookingId, userId, amount }) {
    const booking = await store.getBooking(bookingId, userId);
    if (!booking) throw new WalletPaymentError(404, 'BOOKING_NOT_FOUND');
    if (booking.bookingMode === 'LOCAL_DEMO' || booking.bookingMode === 'DEMO_PAYMENT') {
      throw new WalletPaymentError(409, 'WALLET_PAYMENT_NOT_AVAILABLE');
    }

    const schedule = await store.getSchedule(booking.scheduleId);
    const seats = Array.isArray(booking.seats) ? booking.seats : [];
    const price = calculateBookingPrice(schedule?.baseFare, seats.length);
    if (
      !price ||
      Math.round(Number(booking.totalAmount) * 100) !== price.amountMinor ||
      (amount !== undefined &&
        (!Number.isFinite(Number(amount)) || Math.round(Number(amount) * 100) !== price.amountMinor))
    ) {
      throw new WalletPaymentError(409, 'BOOKING_FARE_MISMATCH');
    }

    const transactionId = `WALLET_${String(booking._id)}`;
    const existingPayment = await store.getPaymentForBooking(booking._id);
    if (existingPayment) {
      if (
        existingPayment.paymentMethod === 'WALLET' &&
        existingPayment.status === 'PAID' &&
        booking.status === 'CONFIRMED'
      ) {
        const ticket = await store.createTicket(await store.getBookingById(booking._id));
        const walletBalance = await store.getWalletBalance(userId);
        return {
          status: 'CONFIRMED',
          paymentStatus: 'PAID',
          paymentMethod: 'WALLET',
          ticketReference: ticket.ticketNumber,
          walletBalance,
        };
      }
      throw new WalletPaymentError(409, 'WALLET_PAYMENT_NOT_AVAILABLE');
    }

    if (await store.getAttemptByBooking(booking._id)) {
      throw new WalletPaymentError(409, 'WALLET_PAYMENT_NOT_AVAILABLE');
    }

    const now = clock();
    if (booking.status !== 'PENDING' || !booking.holdExpiresAt || new Date(booking.holdExpiresAt) <= now) {
      if (booking.status === 'PENDING') await store.expireBooking(booking._id, now);
      throw new WalletPaymentError(409, booking.status === 'PENDING' ? 'BOOKING_HOLD_EXPIRED' : 'BOOKING_NOT_PAYABLE');
    }

    const held = await store.getSeats(booking._id);
    if (
      !seats.length ||
      !seats.every((label) =>
        held.some(
          (row) =>
            row.seatNumber.toUpperCase() === label.toUpperCase() &&
            row.status === 'HELD' &&
            row.holdExpiresAt &&
            new Date(row.holdExpiresAt) > now
        )
      )
    ) {
      throw new WalletPaymentError(409, 'BOOKING_SEATS_NOT_HELD');
    }

    const debitedUser = await store.debitWallet(userId, price.totalAmount);
    if (!debitedUser) {
      throw new WalletPaymentError(409, 'INSUFFICIENT_WALLET_BALANCE');
    }

    try {
      if (!(await store.claimSeats(booking, now))) {
        throw new WalletPaymentError(409, 'BOOKING_SEATS_NOT_HELD');
      }
      const confirmed = await store.confirmBooking(booking._id, now);
      const confirmedBooking = confirmed || (await store.getBookingById(booking._id));
      if (!confirmedBooking || confirmedBooking.status !== 'CONFIRMED') {
        throw new WalletPaymentError(409, 'BOOKING_CONFIRMATION_FAILED');
      }

      const payment = await store.saveWalletPayment({
        bookingId: booking._id,
        userId,
        transactionId,
        paymentMethod: 'WALLET',
        amount: price.totalAmount,
        currency: price.currency,
        status: 'PAID',
        paidAt: now,
      });
      const ticket = await store.createTicket(confirmedBooking);
      await store.recordSpend?.(userId, price.totalAmount).catch(() => null);

      return {
        status: 'CONFIRMED',
        paymentStatus: payment.status,
        paymentMethod: payment.paymentMethod,
        ticketReference: ticket.ticketNumber,
        walletBalance: Number(debitedUser.walletBalance ?? 0),
      };
    } catch (error) {
      await store.creditWallet(userId, price.totalAmount).catch(() => null);
      throw error;
    }
  }

  return { pay };
}
