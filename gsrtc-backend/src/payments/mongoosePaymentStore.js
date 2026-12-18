import { Booking, BookingSeat, Bus, PassengerProfile, Payment, PaymentAttempt, PaymentWebhookEvent, Schedule, Ticket, User } from '../models/index.js';

export const createTicketForBooking = async (booking, { BusModel = Bus, TicketModel = Ticket } = {}) => {
  const bus = await BusModel.findById(booking.busId).select('busCategory').lean();
  const ticketCategory = bus?.busCategory;
  if (!['LOCAL', 'INTERCITY'].includes(ticketCategory)) {
    throw new Error('TICKET_CATEGORY_UNAVAILABLE');
  }

  const ticketNumber = `T-${booking.pnr}`;
  if (booking?._id) {
    const existingForBooking = await TicketModel.findOne({ bookingId: booking._id }).lean();
    if (existingForBooking && existingForBooking.ticketNumber !== ticketNumber) {
      throw new Error('TICKET_REFERENCE_CONFLICT');
    }
  }
  let ticket;
  try {
    ticket = await TicketModel.findOneAndUpdate(
      { ticketNumber },
      {
        $set: { ticketCategory },
        $setOnInsert: { ticketNumber, bookingId: booking._id, userId: booking.userId, busId: booking.busId, routeId: booking.routeId, fromStop: booking.boardingPoint, toStop: booking.destination, fare: booking.totalAmount, status: 'ISSUED' },
      },
      { new: true, upsert: true, runValidators: true },
    ).lean();
  } catch (error) {
    if (error?.code !== 11000) throw error;
    ticket = await TicketModel.findOne({ ticketNumber }).lean();
    if (!ticket) throw error;
  }
  if (String(ticket.bookingId) !== String(booking._id)) throw new Error('TICKET_REFERENCE_CONFLICT');
  return ticket;
};

export const mongoosePaymentStore = {
  getBooking: (bookingId, userId) => Booking.findOne({ _id: bookingId, userId }).lean(),
  getBookingById: (bookingId) => Booking.findById(bookingId).lean(),
  getSchedule: (scheduleId) => Schedule.findById(scheduleId).select('baseFare').lean(),
  getAttemptByBooking: (bookingId) => PaymentAttempt.findOne({ bookingId }).lean(),
  getDemoPayment: (bookingId) => Payment.findOne({ bookingId, paymentMethod: 'DEMO_PAYMENT' }).lean(),
  getPaymentForBooking: (bookingId) => Payment.findOne({ bookingId }).lean(),
  getAttemptByOrder: (providerOrderId) => PaymentAttempt.findOne({ providerOrderId }).lean(),
  getAttemptById: (id) => PaymentAttempt.findById(id).lean(),
  createAttempt: (data) => PaymentAttempt.create(data),
  updateAttempt: (id, filter, changes) => PaymentAttempt.findOneAndUpdate({ _id: id, ...filter }, { $set: changes }, { new: true, runValidators: true }).lean(),
  expireBooking: async (bookingId) => {
    await Booking.updateOne({ _id: bookingId, status: 'PENDING', holdExpiresAt: { $lte: new Date() } }, { $set: { status: 'EXPIRED' } });
    await PaymentAttempt.updateOne({ bookingId, status: 'PENDING' }, { $set: { status: 'EXPIRED', outcome: 'EXPIRED' } });
    await PaymentAttempt.updateOne({ bookingId, status: 'CREATING' }, { $set: { status: 'REVIEW', safeErrorCode: 'ORDER_RESULT_UNKNOWN' } });
  },
  expireElapsedPaymentHolds: async (now = new Date()) => {
    const expired = await Booking.find({ $or: [{ status: 'EXPIRED' }, { status: 'PENDING', holdExpiresAt: { $lte: now } }] }).select('_id').lean();
    if (!expired.length) return 0;
    const ids = expired.map((row) => row._id);
    await Booking.updateMany({ _id: { $in: ids }, status: 'PENDING' }, { $set: { status: 'EXPIRED' } });
    await PaymentAttempt.updateMany({ bookingId: { $in: ids }, status: 'PENDING' }, { $set: { status: 'EXPIRED', outcome: 'EXPIRED' } });
    await PaymentAttempt.updateMany({ bookingId: { $in: ids }, status: 'CREATING' }, { $set: { status: 'REVIEW', safeErrorCode: 'ORDER_RESULT_UNKNOWN' } });
    return ids.length;
  },
  getSeats: (bookingId) => BookingSeat.find({ bookingId }).lean(),
  allSeatsClaimed: async (booking) => {
    const labels = (booking.seats || []).map((seat) => String(seat).toUpperCase());
    const seats = await BookingSeat.find({ bookingId: booking._id, status: 'BOOKED' }).select('seatNumber').lean();
    return labels.length > 0 && labels.every((label) => seats.some((row) => row.seatNumber === label));
  },
  claimSeats: async (booking, now) => {
    const labels = (booking.seats || []).map((seat) => String(seat).toUpperCase());
    const alreadyClaimed = await BookingSeat.find({ bookingId: booking._id, status: 'BOOKED' }).select('seatNumber').lean();
    if (labels.length && labels.every((label) => alreadyClaimed.some((row) => row.seatNumber === label))) return true;
    await BookingSeat.updateMany(
      { bookingId: booking._id, status: 'HELD', holdExpiresAt: { $gt: now } },
      { $set: { status: 'BOOKED', holdExpiresAt: null } },
    );
    const seats = await BookingSeat.find({ bookingId: booking._id }).select('seatNumber status').lean();
    return labels.length > 0 && labels.every((label) => seats.some((row) => row.seatNumber === label && row.status === 'BOOKED'));
  },
  confirmBooking: (bookingId, now) => Booking.findOneAndUpdate(
    { _id: bookingId, status: 'PENDING', holdExpiresAt: { $gt: now } },
    { $set: { status: 'CONFIRMED', holdExpiresAt: null } },
    { new: true },
  ).lean(),
  confirmClaimedBooking: (bookingId) => Booking.findOneAndUpdate(
    { _id: bookingId, status: 'PENDING' },
    { $set: { status: 'CONFIRMED', holdExpiresAt: null } },
    { new: true },
  ).lean(),
  getConfirmedBooking: (bookingId) => Booking.findOne({ _id: bookingId, status: 'CONFIRMED' }).lean(),
  getTicket: (bookingId) => Ticket.findOne({ bookingId }).lean(),
  createTicket: (booking) => createTicketForBooking(booking),
  saveCapturedPayment: async (attempt, payment) => {
    const transactionId = `RAZORPAY_${payment.id}`;
    try {
      return await Payment.findOneAndUpdate(
        { transactionId },
        { $setOnInsert: { bookingId: attempt.bookingId, userId: attempt.userId, transactionId, paymentMethod: 'RAZORPAY', amount: attempt.amountMinor / 100, status: 'PAID', paidAt: payment.created_at ? new Date(payment.created_at * 1000) : new Date() } },
        { new: true, upsert: true, runValidators: true },
      ).lean();
    } catch (error) {
      if (error?.code !== 11000) throw error;
      const existing = await Payment.findOne({ transactionId }).lean();
      if (!existing || String(existing.bookingId) !== String(attempt.bookingId)) throw error;
      return existing;
    }
  },
  saveDemoPayment: async (data) => {
    try {
      return await Payment.findOneAndUpdate(
        { transactionId: data.transactionId },
        { $setOnInsert: data },
        { new: true, upsert: true, runValidators: true },
      ).lean();
    } catch (error) {
      if (error?.code !== 11000) throw error;
      const existing = await Payment.findOne({ transactionId: data.transactionId }).lean();
      if (!existing || String(existing.bookingId) !== String(data.bookingId) || existing.paymentMethod !== 'DEMO_PAYMENT') throw error;
      return existing;
    }
  },
  createWebhookEvent: (data) => PaymentWebhookEvent.create(data),
  getWebhookEvent: (eventId) => PaymentWebhookEvent.findOne({ provider: 'RAZORPAY', eventId }).lean(),
  claimWebhookEvent: (id, { token, now, staleBefore }) => PaymentWebhookEvent.findOneAndUpdate(
    {
      _id: id,
      $or: [
        { state: { $in: ['RECEIVED', 'RETRY'] } },
        { state: 'PROCESSING', processingStartedAt: { $lte: staleBefore } },
      ],
    },
    { $set: { state: 'PROCESSING', processingToken: token, processingStartedAt: now }, $inc: { processingAttempts: 1 } },
    { new: true, runValidators: true },
  ).lean(),
  updateWebhookEvent: (id, changes, token) => PaymentWebhookEvent.findOneAndUpdate(
    { _id: id, ...(token ? { processingToken: token, state: 'PROCESSING' } : {}) },
    { $set: changes, $unset: { processingToken: 1, processingStartedAt: 1 } },
    { new: true, runValidators: true },
  ).lean(),
  getAttemptForBookingOwner: (bookingId, userId) => PaymentAttempt.findOne({ bookingId, userId }).lean(),
  getTicketForBooking: (bookingId) => Ticket.findOne({ bookingId }).select('ticketNumber status issuedAt').lean(),
  getWalletBalance: async (userId) => {
    const user = await User.findById(userId).select('walletBalance').lean();
    return Number(user?.walletBalance ?? 0);
  },
  debitWallet: (userId, amount) => User.findOneAndUpdate(
    { _id: userId, walletBalance: { $gte: amount } },
    { $inc: { walletBalance: -amount } },
    { new: true },
  ).select('walletBalance').lean(),
  creditWallet: (userId, amount) => User.updateOne(
    { _id: userId },
    { $inc: { walletBalance: amount } },
  ),
  saveWalletPayment: async (data) => {
    try {
      return await Payment.findOneAndUpdate(
        { transactionId: data.transactionId },
        { $setOnInsert: data },
        { new: true, upsert: true, runValidators: true },
      ).lean();
    } catch (error) {
      if (error?.code !== 11000) throw error;
      const existing = await Payment.findOne({ transactionId: data.transactionId }).lean();
      if (!existing || String(existing.bookingId) !== String(data.bookingId) || existing.paymentMethod !== 'WALLET') throw error;
      return existing;
    }
  },
  recordSpend: (userId, amount) => PassengerProfile.updateOne(
    { userId },
    { $inc: { bookingCount: 1, totalSpent: amount } },
  ),
};
