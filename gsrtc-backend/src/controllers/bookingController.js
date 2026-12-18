import mongoose from 'mongoose';
import { Booking, BookingPassenger, BookingSeat, Cancellation, Payment, PaymentAttempt, Schedule, Seat, Ticket, User } from '../models/index.js';
import { createCancellationService } from '../bookings/cancellationService.js';
import { createUserNotification, tryAutoRefund } from './featureController.js';
import { buildCancellationEmail, mailer } from '../utils/mailer.js';
import { confirmedTicketReference } from '../utils/bookingVisibility.js';
import { createBookingCreationService, isLocalDemoBookingEnabled } from '../bookings/bookingCreationService.js';
import { calculateBookingPrice } from '../bookings/bookingPricing.js';
import { sendInternalServerError } from '../middleware/httpSecurity.js';
import { isDemoPaymentEnabled } from '../payments/demoPaymentService.js';

const HOLD_MINUTES = 15;
const fail = (res, status, message) => res.status(status).json({ success: false, message });
const bookingStore = {
  getSchedule: (scheduleId) => Schedule.findById(scheduleId).populate('busId').populate('routeId'),
  getAvailability: async (schedule, now) => {
    const layout = await Seat.find({ busTypeId: schedule.busId.busTypeId }).sort({ rowIndex: 1, columnIndex: 1 }).lean();
    const active = await BookingSeat.find({ scheduleId: schedule._id, $or: [{ status: 'BOOKED' }, { status: 'HELD', $or: [{ holdExpiresAt: null }, { holdExpiresAt: { $gt: now } }] }] }).select('seatNumber status holdExpiresAt').lean();
    return { layout, occupiedSeats: new Set(active.map((row) => String(row.seatNumber).toUpperCase())) };
  },
  getBookingByPnr: (pnr, userId) => Booking.findOne({ pnr, userId }).lean(),
  getBookingChildren: async (bookingId) => {
    const [passengers, seats] = await Promise.all([
      BookingPassenger.find({ bookingId }).lean(), BookingSeat.find({ bookingId }).lean(),
    ]);
    return { passengers, seats };
  },
  createBooking: (data) => Booking.create(data),
  createPassengers: (rows) => BookingPassenger.insertMany(rows, { ordered: true }),
  reserveSeat: async (seatData, now) => {
    const reclaimed = await BookingSeat.findOneAndUpdate(
      { scheduleId: seatData.scheduleId, seatNumber: seatData.seatNumber, status: 'HELD', holdExpiresAt: { $lte: now } },
      { $set: seatData }, { new: true, runValidators: true },
    );
    return reclaimed || BookingSeat.create(seatData);
  },
  expireBooking: async (bookingId, now) => {
    await Booking.updateOne({ _id: bookingId, status: 'PENDING', holdExpiresAt: { $lte: now } }, { $set: { status: 'EXPIRED' } });
    await PaymentAttempt.updateOne({ bookingId, status: 'PENDING' }, { $set: { status: 'EXPIRED', outcome: 'EXPIRED' } });
  },
  rollbackBooking: async (bookingId, userId) => {
    const rollback = await Promise.allSettled([
      BookingSeat.deleteMany({ bookingId }), BookingPassenger.deleteMany({ bookingId }),
    ]);
    if (rollback.some((result) => result.status === 'rejected')) {
      const expiredAt = new Date();
      await Promise.allSettled([
        Booking.updateOne({ _id: bookingId, userId }, { $set: { status: 'EXPIRED', holdExpiresAt: expiredAt } }),
        BookingSeat.updateMany({ bookingId, status: 'HELD' }, { $set: { holdExpiresAt: expiredAt } }),
      ]);
      console.error('[Passenger Booking Rollback] Partial reservation cleanup failed; marked the temporary hold expired for TTL and availability cleanup.');
      return;
    }
    const deleted = await Booking.deleteOne({ _id: bookingId, userId }).catch(() => null);
    if (!deleted?.deletedCount) {
      await Booking.updateOne({ _id: bookingId, userId }, { $set: { status: 'EXPIRED', holdExpiresAt: new Date() } }).catch(() => {});
      console.error('[Passenger Booking Rollback] Dependent rows were removed but the temporary booking record could not be deleted; it was marked expired.');
    }
  },
};
const bookingCreation = createBookingCreationService({
  store: bookingStore,
  demoPaymentAllowed: () => isDemoPaymentEnabled(process.env, mongoose.connection),
});
async function scheduleAvailability(schedule) {
  const layout = await Seat.find({ busTypeId: schedule.busId.busTypeId }).sort({ rowIndex: 1, columnIndex: 1 }).lean();
  const now = new Date();
  const active = await BookingSeat.find({ scheduleId: schedule._id, $or: [{ status: 'BOOKED' }, { status: 'HELD', $or: [{ holdExpiresAt: null }, { holdExpiresAt: { $gt: now } }] }] }).select('seatNumber status holdExpiresAt').lean();
  const occupied = new Set(active.map((row) => String(row.seatNumber).toUpperCase()));
  return {
    configured: layout.length > 0,
    totalSeats: layout.length || schedule.totalSeats,
    availableSeats: layout.length ? Math.max(0, layout.filter((seat) => !occupied.has(seat.seatNumber)).length) : 0,
    seats: layout.map((seat) => ({
      seatNumber: String(seat.seatNumber).toUpperCase(),
      rowIndex: seat.rowIndex,
      columnIndex: seat.columnIndex,
      deck: seat.deck,
      seatCategory: seat.seatCategory,
      available: !occupied.has(seat.seatNumber),
      heldUntil: active.find((row) => row.seatNumber === seat.seatNumber)?.holdExpiresAt || null,
    })),
  };
}

async function expirePendingBookings(scheduleId = null) {
  const filter = { ...(scheduleId ? { scheduleId } : {}), $or: [{ status: 'EXPIRED' }, { status: 'PENDING', holdExpiresAt: { $lte: new Date() } }] };
  const ids = await Booking.find(filter).distinct('_id');
  if (!ids.length) return;
  await Booking.updateMany({ _id: { $in: ids }, status: 'PENDING' }, { $set: { status: 'EXPIRED' } });
  await PaymentAttempt.updateMany({ bookingId: { $in: ids }, status: 'PENDING' }, { $set: { status: 'EXPIRED', outcome: 'EXPIRED' } });
  await PaymentAttempt.updateMany({ bookingId: { $in: ids }, status: 'CREATING' }, { $set: { status: 'REVIEW', safeErrorCode: 'ORDER_RESULT_UNKNOWN' } });
}

export const getScheduleAvailability = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.scheduleId)) return fail(res, 400, 'Invalid schedule ID.');
  try {
    const schedule = await Schedule.findById(req.params.scheduleId).populate('busId').populate('routeId');
    if (!schedule || !schedule.busId || !schedule.routeId) return fail(res, 404, 'Schedule not found.');
    if (!Number.isFinite(Number(schedule.baseFare)) || Number(schedule.baseFare) <= 0) return fail(res, 409, 'Fare is not configured for this schedule.');
    await expirePendingBookings(schedule._id);
    const availability = await scheduleAvailability(schedule);
    return res.json({ success: true, data: {
      scheduleId: String(schedule._id), busId: String(schedule.busId._id), routeId: String(schedule.routeId._id),
      from: schedule.routeId.source, to: schedule.routeId.destination, travelDate: schedule.travelDate,
      departureTime: schedule.departureTime, arrivalTime: schedule.arrivalTime, fare: schedule.baseFare,
      status: schedule.status, ...availability,
    } });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'bookings.availability');
  }
};

export const getBookingPriceQuote = async (req, res) => {
  const { scheduleId, seatCount } = req.body || {};
  if (!mongoose.Types.ObjectId.isValid(scheduleId)) return fail(res, 400, 'A valid schedule ID is required.');
  if (!Number.isInteger(seatCount) || seatCount < 1 || seatCount > 6) return fail(res, 400, 'Choose between one and six seats.');
  try {
    const schedule = await Schedule.findById(scheduleId).select('baseFare').lean();
    if (!schedule) return fail(res, 404, 'Schedule not found.');
    const price = calculateBookingPrice(schedule.baseFare, seatCount);
    if (!price) return fail(res, 409, 'Fare is not configured for this schedule.');
    return res.json({ success: true, data: { scheduleId: String(schedule._id), seatCount: price.seatCount, baseFare: price.baseFare, totalAmount: price.totalAmount, currency: price.currency } });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'bookings.price-quote');
  }
};

function adaptBooking(booking, passengers = [], seats = [], schedule = null, paymentAttempt = null, ticket = null, cancellation = null) {
  const bus = schedule?.busId || booking.busId;
  const route = schedule?.routeId || booking.routeId;
  return {
    id: String(booking._id), _id: String(booking._id), pnr: booking.pnr,
    scheduleId: String(booking.scheduleId), busId: String(bus?._id || bus), busNumber: bus?.busNumber || '', busName: bus?.busName || '',
    routeId: String(route?._id || route), from: route?.source || booking.boardingPoint, to: route?.destination || booking.destination,
    boardingPoint: booking.boardingPoint, destination: booking.destination, journeyDate: booking.journeyDate,
    departureTime: booking.departureTime, totalAmount: booking.totalAmount, currency: 'INR', status: booking.status,
    bookingMode: booking.bookingMode || 'ONLINE_PAYMENT',
    paymentStatus: paymentAttempt?.status === 'CONFIRMED' ? 'PAID' : paymentAttempt?.status || 'UNPAID',
    paymentOutcome: paymentAttempt?.outcome || (booking.status === 'EXPIRED' ? 'EXPIRED' : 'UNPAID'),
    ticketReference: confirmedTicketReference(booking, ticket),
    holdExpiresAt: booking.holdExpiresAt || null, bookedAt: booking.bookedAt,
    cancelledAt: booking.cancelledAt || cancellation?.cancelledAt || null,
    refund: cancellation ? { amount: cancellation.refundAmount, status: cancellation.refundStatus, reason: cancellation.reason } : null,
    seats: (seats.length ? seats.map((seat) => seat.seatNumber) : booking.seats || []).sort(),
    passengers: passengers.map((passenger) => ({ seatNumber: passenger.seatNumber || seats.find((seat) => String(seat.passengerId) === String(passenger._id))?.seatNumber || '', fullName: passenger.fullName, age: passenger.age, gender: passenger.gender, mobile: passenger.mobile || '', email: passenger.email || '' })),
  };
}

async function createBookingResponse(req, res, { localDemo = false, demoPayment = false } = {}) {
  if (localDemo && !isLocalDemoBookingEnabled()) return fail(res, 404, 'Local-demo bookings are not enabled.');
  if (demoPayment && !isDemoPaymentEnabled(process.env, mongoose.connection)) return fail(res, 404, 'Demo payments are not enabled.');
  if (!localDemo && req.body?.bookingMode === 'DEMO_PAYMENT' && !demoPayment) {
    if (!isDemoPaymentEnabled(process.env, mongoose.connection)) return fail(res, 404, 'Demo payments are not enabled.');
    demoPayment = true;
  }
  if (req.body?.bookingMode && !['ONLINE_PAYMENT', 'DEMO_PAYMENT'].includes(req.body.bookingMode) && !localDemo) return fail(res, 400, 'Invalid booking mode.');
  const requestId = localDemo ? req.get('Idempotency-Key') : undefined;
  try {
    const result = await bookingCreation.create({
      userId: req.user.id, scheduleId: req.body?.scheduleId, seats: req.body?.seats,
      localDemo, demoPayment, requestId,
    });
    const data = adaptBooking(result.booking, result.passengers, result.seatRows, result.schedule);
    const status = result.replayed ? 200 : 201;
    const message = localDemo
      ? 'Local demo booking saved as PENDING and UNPAID. Online payment was skipped; no ticket was issued. The seat hold expires in 15 minutes.'
      : `Seats held for ${HOLD_MINUTES} minutes. Payment is not processed.`;
    return res.status(status).json({ success: true, data, message });
  } catch (error) {
    if (Number.isInteger(error.status) && error.status >= 400 && error.status < 500) return fail(res, error.status, error.message);
    return sendInternalServerError(req, res, error, 'bookings.create');
  }
}

export const createPassengerBooking = (req, res) => createBookingResponse(req, res);
export const createLocalDemoPassengerBooking = (req, res) => createBookingResponse(req, res, { localDemo: true });
export const getBookingConfig = (req, res) => res.json({ success: true, data: { localDemoEnabled: isLocalDemoBookingEnabled(), demoPaymentEnabled: isDemoPaymentEnabled(process.env, mongoose.connection) } });

export const listPassengerBookings = async (req, res) => {
  try {
    await expirePendingBookings();
    const bookings = await Booking.find({ userId: req.user.id }).sort({ bookedAt: -1 }).lean();
    const ids = bookings.map((booking) => booking._id);
    const [passengers, seats, schedules, attempts, payments, tickets, cancellations] = await Promise.all([
      BookingPassenger.find({ bookingId: { $in: ids } }).lean(),
      BookingSeat.find({ bookingId: { $in: ids } }).lean(),
      Schedule.find({ _id: { $in: bookings.map((booking) => booking.scheduleId) } }).populate('busId').populate('routeId').lean(),
      PaymentAttempt.find({ bookingId: { $in: ids } }).lean(),
      Payment.find({ bookingId: { $in: ids }, paymentMethod: 'DEMO_PAYMENT' }).lean(),
      Ticket.find({ bookingId: { $in: ids } }).select('bookingId ticketNumber').lean(),
      Cancellation.find({ bookingId: { $in: ids } }).lean(),
    ]);
    const cancellationMap = new Map(cancellations.map((row) => [String(row.bookingId), row]));
    const passengerMap = new Map(); const seatMap = new Map(); const scheduleMap = new Map(schedules.map((row) => [String(row._id), row]));
    const attemptMap = new Map(attempts.map((row) => [String(row.bookingId), row])); const ticketMap = new Map(tickets.map((row) => [String(row.bookingId), row]));
    const demoPaymentMap = new Map(payments.map((row) => [String(row.bookingId), row]));
    passengers.forEach((row) => { const key = String(row.bookingId); passengerMap.set(key, [...(passengerMap.get(key) || []), row]); });
    seats.forEach((row) => { const key = String(row.bookingId); seatMap.set(key, [...(seatMap.get(key) || []), row]); });
    const data = bookings.map((booking) => {
      const adapted = adaptBooking(booking, passengerMap.get(String(booking._id)) || [], seatMap.get(String(booking._id)) || [], scheduleMap.get(String(booking.scheduleId)), attemptMap.get(String(booking._id)), ticketMap.get(String(booking._id)), cancellationMap.get(String(booking._id)));
      const demoPayment = demoPaymentMap.get(String(booking._id));
      return demoPayment ? { ...adapted, paymentStatus: 'DEMO', paymentMethod: 'DEMO_PAYMENT', paymentOption: demoPayment.paymentOption || null } : adapted;
    });
    return res.json({ success: true, data });
  } catch (error) { return sendInternalServerError(req, res, error, 'bookings.list'); }
};

export const getPassengerBooking = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return fail(res, 400, 'Invalid booking ID.');
  try {
    await expirePendingBookings();
    const booking = await Booking.findOne({ _id: req.params.id, userId: req.user.id }).lean();
    if (!booking) return fail(res, 404, 'Booking not found.');
    const [passengers, seats, schedule, paymentAttempt, demoPayment, ticket, cancellation] = await Promise.all([
      BookingPassenger.find({ bookingId: booking._id }).lean(), BookingSeat.find({ bookingId: booking._id }).lean(),
      Schedule.findById(booking.scheduleId).populate('busId').populate('routeId').lean(),
      PaymentAttempt.findOne({ bookingId: booking._id }).lean(),
      Payment.findOne({ bookingId: booking._id, paymentMethod: 'DEMO_PAYMENT' }).lean(),
      Ticket.findOne({ bookingId: booking._id }).select('ticketNumber').lean(),
      Cancellation.findOne({ bookingId: booking._id }).lean(),
    ]);
    const adapted = adaptBooking(booking, passengers, seats, schedule, paymentAttempt, ticket, cancellation);
    return res.json({ success: true, data: demoPayment ? { ...adapted, paymentStatus: 'DEMO', paymentMethod: 'DEMO_PAYMENT', paymentOption: demoPayment.paymentOption || null } : adapted });
  } catch (error) { return sendInternalServerError(req, res, error, 'bookings.get'); }
};

// ---- Cancellation -------------------------------------------------------
const cancellationStore = {
  getBooking: (bookingId, userId) => Booking.findOne({ _id: bookingId, userId }).lean(),
  getPayment: (bookingId) => Payment.findOne({ bookingId }).lean(),
  getCancellation: (bookingId) => Cancellation.findOne({ bookingId }).lean(),
  markCancelled: (bookingId, fromStatuses, cancelledAt) => Booking.findOneAndUpdate(
    { _id: bookingId, status: { $in: fromStatuses } },
    { $set: { status: 'CANCELLED', cancelledAt, holdExpiresAt: null } },
    { new: true },
  ).lean(),
  releaseSeats: (bookingId) => BookingSeat.deleteMany({ bookingId }),
  cancelOpenPaymentAttempts: (bookingId) => PaymentAttempt.updateMany(
    { bookingId, status: { $in: ['PENDING', 'CREATING'] } },
    { $set: { status: 'EXPIRED', outcome: 'CANCELLED' } },
  ),
  cancelTicket: (bookingId) => Ticket.updateMany({ bookingId, status: 'ISSUED' }, { $set: { status: 'CANCELLED' } }),
  createCancellation: async (data) => {
    try { return (await Cancellation.create(data)).toObject(); } catch (error) {
      if (error?.code !== 11000) throw error;
      return Cancellation.findOne({ bookingId: data.bookingId }).lean();
    }
  },
  markPaymentRefunded: (bookingId) => Payment.updateOne({ bookingId, status: { $in: ['PAID', 'DEMO'] } }, { $set: { status: 'REFUNDED' } }),
  creditWallet: (userId, amount) => User.updateOne({ _id: userId }, { $inc: { walletBalance: amount } }),
};
const cancellationService = createCancellationService(cancellationStore);

const refundView = (details) => ({
  cancellable: details.cancellable,
  hoursBeforeDeparture: details.hoursBeforeDeparture,
  paidAmount: details.paidAmount,
  refundPercent: details.refundPercent,
  refundAmount: details.refundAmount,
  refundStatus: details.refundStatus,
  policy: details.policy,
});

export const getCancellationQuote = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return fail(res, 400, 'Invalid booking ID.');
  try {
    const details = await cancellationService.quote({ bookingId: req.params.id, userId: req.user.id });
    return res.json({ success: true, data: refundView(details) });
  } catch (error) {
    if (Number.isInteger(error.status) && error.status >= 400 && error.status < 500) return fail(res, error.status, error.message);
    return sendInternalServerError(req, res, error, 'bookings.cancelQuote');
  }
};

export const cancelPassengerBooking = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return fail(res, 400, 'Invalid booking ID.');
  try {
    const result = await cancellationService.cancel({ bookingId: req.params.id, userId: req.user.id, reason: req.body?.reason });
    let cancellation = result.cancellation;
    if (!result.replayed) cancellation = await tryAutoRefund(cancellation);
    if (!result.replayed) {
      const refundText = cancellation?.refundAmount > 0 ? ` Refund of ₹${cancellation.refundAmount} is ${String(cancellation.refundStatus).toLowerCase()}.` : ' No refund applies.';
      if (req.user.email) await mailer.send({ to: req.user.email, ...buildCancellationEmail({ pnr: result.booking.pnr, refundAmount: cancellation?.refundAmount || 0, refundStatus: cancellation?.refundStatus }) });
      await createUserNotification(req.user.id, { type: 'BOOKING', title: 'Booking cancelled', message: `Booking ${result.booking.pnr} was cancelled.${refundText}`, actionUrl: `/profile/bookings/${result.booking._id}` });
    }
    return res.json({
      success: true,
      message: result.replayed ? 'Booking was already cancelled.' : 'Booking cancelled. Your seats have been released.',
      data: {
        id: String(result.booking._id),
        pnr: result.booking.pnr,
        status: 'CANCELLED',
        cancelledAt: result.booking.cancelledAt || cancellation?.cancelledAt || null,
        refund: cancellation ? { amount: cancellation.refundAmount, status: cancellation.refundStatus, reason: cancellation.reason } : null,
      },
    });
  } catch (error) {
    if (Number.isInteger(error.status) && error.status >= 400 && error.status < 500) return fail(res, error.status, error.message);
    return sendInternalServerError(req, res, error, 'bookings.cancel');
  }
};
