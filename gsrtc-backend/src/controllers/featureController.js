import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { Booking, BusLocation, Bus, Cancellation, Conductor, CrowdUpdate, GroupBookingRequest, Notification, Payment, Schedule, SosAlert, User } from '../models/index.js';
import { sendInternalServerError } from '../middleware/httpSecurity.js';
import { getAssignedSchedule, getAuthenticatedConductor } from './conductorController.js';
import { createRefundService } from '../payments/refundService.js';
import { createRazorpayTestAdapter } from '../payments/razorpayScaffold.js';
import { buildPasswordResetEmail, mailer } from '../utils/mailer.js';
import { locationFreshness } from '../utils/liveStatus.js';
import { buildCrowdReading } from '../utils/crowdLevel.js';
import { validateGroupRequest } from '../utils/groupRequestValidation.js';
import { createPasswordResetService } from '../utils/passwordResetService.js';

const fail = (res, status, message) => res.status(status).json({ success: false, message });
const isId = (value) => mongoose.Types.ObjectId.isValid(value);
const clientError = (error) => Number.isInteger(error?.status) && error.status >= 400 && error.status < 500;

// ---- Password reset ------------------------------------------------------
const resetService = createPasswordResetService({
  findActiveUserByEmail: (email) => User.findOne({ email, role: 'USER', status: 'ACTIVE' }).select('_id email').lean(),
  saveResetToken: (id, hash, expires) => User.updateOne({ _id: id }, { $set: { passwordResetTokenHash: hash, passwordResetExpiresAt: expires } }),
  findUserByResetHash: (hash, now) => User.findOne({ passwordResetTokenHash: hash, passwordResetExpiresAt: { $gt: now }, status: 'ACTIVE' }).select('_id').lean(),
  setPassword: (id, passwordHash) => User.updateOne({ _id: id }, { $set: { passwordHash, passwordResetTokenHash: null, passwordResetExpiresAt: null } }),
}, { hashPassword: (password) => bcrypt.hash(password, 10) });

export const forgotPassword = async (req, res) => {
  try {
    const { token, email } = await resetService.requestReset(req.body?.email);
    if (token) {
      const base = (process.env.FRONTEND_URL || String(process.env.CORS_ALLOWED_ORIGINS || '').split(',')[0] || 'http://localhost:5173').trim().replace(/\/+$/, '');
      await mailer.send({ to: email, ...buildPasswordResetEmail({ resetUrl: `${base}/forgot-password?token=${token}` }) });
    }
    const body = { success: true, message: 'If an account exists for that email, a password reset link has been sent.' };
    // No email provider is configured yet: outside production the token is returned so the flow can be tested end to end.
    if (token && process.env.NODE_ENV !== 'production' && !mailer.configured()) body.devResetToken = token;
    return res.json(body);
  } catch (error) {
    if (clientError(error)) return fail(res, error.status, error.message);
    return sendInternalServerError(req, res, error, 'auth.forgotPassword');
  }
};

export const resetPassword = async (req, res) => {
  try {
    await resetService.resetPassword(req.body?.token, req.body?.password);
    return res.json({ success: true, message: 'Password updated. You can now sign in.' });
  } catch (error) {
    if (clientError(error)) return fail(res, error.status, error.message);
    return sendInternalServerError(req, res, error, 'auth.resetPassword');
  }
};

// ---- Group booking requests (passenger) -----------------------------------
export const submitGroupRequest = async (req, res) => {
  const { data, error } = validateGroupRequest(req.body);
  if (error) return fail(res, 400, error);
  if (data.routeId && !isId(data.routeId)) return fail(res, 400, 'Invalid route.');
  try {
    const row = await GroupBookingRequest.create({ ...data, userId: req.user.id, routeId: data.routeId || null });
    return res.status(201).json({ success: true, message: 'Group request submitted. The depot will review it shortly.', data: { id: String(row._id), status: row.status } });
  } catch (err) { return sendInternalServerError(req, res, err, 'groupRequest.submit'); }
};

// ---- SOS ------------------------------------------------------------------
export const submitSos = async (req, res) => {
  const { latitude, longitude, bookingId } = req.body || {};
  const lat = latitude === undefined || latitude === null || latitude === '' ? null : Number(latitude);
  const lng = longitude === undefined || longitude === null || longitude === '' ? null : Number(longitude);
  if ((lat !== null && !(lat >= -90 && lat <= 90)) || (lng !== null && !(lng >= -180 && lng <= 180))) return fail(res, 400, 'Invalid location.');
  if (bookingId && !isId(bookingId)) return fail(res, 400, 'Invalid booking.');
  try {
    const booking = bookingId ? await Booking.findOne({ _id: bookingId, userId: req.user.id }).select('busId').lean() : null;
    if (bookingId && !booking) return fail(res, 404, 'Booking not found.');
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 500) : '';
    const row = await SosAlert.create({ userId: req.user.id, bookingId: booking?._id || null, busId: booking?.busId || null, latitude: lat, longitude: lng, message });
    return res.status(201).json({ success: true, message: 'SOS sent. Help has been alerted. If this is life-threatening, also call 112.', data: { id: String(row._id), status: row.status } });
  } catch (err) { return sendInternalServerError(req, res, err, 'sos.submit'); }
};

export const listAdminSos = async (req, res) => {
  try {
    const filter = ['OPEN', 'ACKNOWLEDGED', 'RESOLVED'].includes(req.query.status) ? { status: req.query.status } : {};
    const rows = await SosAlert.find(filter).sort({ createdAt: -1 }).limit(200)
      .populate({ path: 'userId', select: 'email mobile' }).populate({ path: 'busId', select: 'busNumber busName' }).populate({ path: 'bookingId', select: 'pnr' }).lean();
    const open = await SosAlert.countDocuments({ status: 'OPEN' });
    return res.json({ success: true, data: rows, openCount: open });
  } catch (err) { return sendInternalServerError(req, res, err, 'admin.sos.list'); }
};

export const updateAdminSos = async (req, res) => {
  if (!isId(req.params.id) || !['ACKNOWLEDGED', 'RESOLVED'].includes(req.body?.status)) return fail(res, 400, 'Invalid alert or status.');
  try {
    const changes = { status: req.body.status };
    if (typeof req.body.adminNote === 'string') changes.adminNote = req.body.adminNote.trim().slice(0, 500);
    const row = await SosAlert.findByIdAndUpdate(req.params.id, { $set: changes }, { new: true }).lean();
    if (!row) return fail(res, 404, 'Alert not found.');
    await createUserNotification(row.userId, { type: 'SYSTEM', title: row.status === 'RESOLVED' ? 'SOS resolved' : 'SOS acknowledged', message: row.status === 'RESOLVED' ? 'The depot has marked your SOS alert as resolved.' : 'The depot has received your SOS alert and is responding.', actionUrl: '/profile/bookings' });
    return res.json({ success: true, data: row });
  } catch (err) { return sendInternalServerError(req, res, err, 'admin.sos.update'); }
};

// ---- Crowd ----------------------------------------------------------------
export const reportTripCrowd = async (req, res) => {
  try {
    const conductor = await getAuthenticatedConductor(req);
    if (!conductor) return fail(res, 403, 'Conductor account is not active.');
    const schedule = await getAssignedSchedule(conductor, req.params.id);
    if (!schedule) return fail(res, 404, 'Trip not found.');
    const reading = buildCrowdReading(req.body?.passengerCount, schedule.busId.totalSeats);
    if (reading.error) return fail(res, 400, reading.error);
    const update = await CrowdUpdate.create({ busId: schedule.busId._id, scheduleId: schedule._id, reportedByConductorId: conductor._id, ...reading });
    await Bus.updateOne({ _id: schedule.busId._id }, { $set: { currentCrowdStatus: reading.crowdLevel } });
    return res.status(201).json({ success: true, data: { ...reading, timestamp: update.timestamp } });
  } catch (err) { return sendInternalServerError(req, res, err, 'conductor.crowd'); }
};

export const listAdminCrowd = async (req, res) => {
  try {
    const latest = await CrowdUpdate.aggregate([
      { $sort: { timestamp: -1 } },
      { $group: { _id: '$busId', doc: { $first: '$$ROOT' } } },
      { $replaceRoot: { newRoot: '$doc' } },
      { $limit: 200 },
    ]);
    const buses = await Bus.find({ _id: { $in: latest.map((row) => row.busId) } }).select('busNumber busName totalSeats').lean();
    const byId = new Map(buses.map((bus) => [String(bus._id), bus]));
    const data = latest.map((row) => ({ ...row, bus: byId.get(String(row.busId)) || null }));
    return res.json({ success: true, data });
  } catch (err) { return sendInternalServerError(req, res, err, 'admin.crowd.list'); }
};

// ---- Admin: reset a conductor's password (conductors have no self-service reset) ----
export const resetConductorPassword = async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, 'Invalid conductor ID.');
  const { password } = req.body || {};
  if (typeof password !== 'string' || Array.from(password).length < 8) return fail(res, 400, 'Password must be at least 8 characters long.');
  try {
    const conductor = await Conductor.findById(req.params.id).select('userId').lean();
    if (!conductor?.userId) return fail(res, 404, 'Conductor not found.');
    await User.updateOne({ _id: conductor.userId }, { $set: { passwordHash: await bcrypt.hash(password, 10), passwordResetTokenHash: null, passwordResetExpiresAt: null } });
    return res.json({ success: true, message: 'Conductor password updated.' });
  } catch (err) { return sendInternalServerError(req, res, err, 'admin.conductors.resetPassword'); }
};

// ---- Passenger: live status of a bus they hold a confirmed booking on -----------
export const getBusLiveStatus = async (req, res) => {
  if (!isId(req.params.busId)) return fail(res, 400, 'Invalid bus ID.');
  try {
    const hasBooking = await Booking.exists({ userId: req.user.id, busId: req.params.busId, status: 'CONFIRMED' });
    if (!hasBooking) return fail(res, 404, 'No confirmed booking found for this bus.');
    const schedule = await Schedule.findOne({ busId: req.params.busId, status: 'RUNNING' }).populate('busId', 'busNumber busName').populate('routeId', 'routeName source destination').lean();
    if (!schedule) return res.json({ success: true, data: { tripStatus: 'NOT_RUNNING', locationStatus: 'UNAVAILABLE', location: null } });
    const last = await BusLocation.findOne({ busId: req.params.busId, scheduleId: schedule._id }).sort({ timestamp: -1 }).lean();
    return res.json({ success: true, data: {
      tripStatus: 'RUNNING',
      busNumber: schedule.busId?.busNumber || '', busName: schedule.busId?.busName || '',
      from: schedule.routeId?.source || '', to: schedule.routeId?.destination || '',
      departureTime: schedule.departureTime, arrivalTime: schedule.arrivalTime,
      locationStatus: locationFreshness(last?.timestamp),
      location: last ? { latitude: last.latitude, longitude: last.longitude, speedKmh: last.speedKmh, timestamp: last.timestamp } : null,
    } });
  } catch (err) { return sendInternalServerError(req, res, err, 'tracking.busStatus'); }
};

// ---- Passenger notifications (stored server-side) --------------------------------
export const createUserNotification = (userId, { type = 'SYSTEM', title, message, actionUrl = '' }) =>
  Notification.create({ userId, type, title, message, actionUrl }).catch(() => null);

export const listMyNotifications = async (req, res) => {
  try {
    const rows = await Notification.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(100).lean();
    const unread = rows.filter((row) => !row.isRead).length;
    return res.json({ success: true, data: rows.map((row) => ({ id: String(row._id), type: row.type, title: row.title, message: row.message, isRead: row.isRead, actionUrl: row.actionUrl, createdAt: row.createdAt })), unread });
  } catch (err) { return sendInternalServerError(req, res, err, 'notifications.list'); }
};

export const markMyNotificationRead = async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, 'Invalid notification ID.');
  try {
    const row = await Notification.findOneAndUpdate({ _id: req.params.id, userId: req.user.id }, { $set: { isRead: true } }, { new: true }).lean();
    if (!row) return fail(res, 404, 'Notification not found.');
    return res.json({ success: true });
  } catch (err) { return sendInternalServerError(req, res, err, 'notifications.read'); }
};

export const markAllMyNotificationsRead = async (req, res) => {
  try {
    await Notification.updateMany({ userId: req.user.id, isRead: false }, { $set: { isRead: true } });
    return res.json({ success: true });
  } catch (err) { return sendInternalServerError(req, res, err, 'notifications.readAll'); }
};

// ---- Refund settlement -------------------------------------------------------------
const refundService = createRefundService({
  provider: createRazorpayTestAdapter(),
  store: {
    getCancellation: (id) => Cancellation.findById(id).lean(),
    getPayment: (bookingId) => Payment.findOne({ bookingId }).lean(),
    saveRefund: (id, changes) => Cancellation.findByIdAndUpdate(id, { $set: changes }, { new: true }).lean(),
    markPaymentRefunded: (bookingId) => Payment.updateOne({ bookingId, status: { $in: ['PAID', 'DEMO'] } }, { $set: { status: 'REFUNDED' } }),
  },
});

// Best effort right after a cancellation: failures stay PENDING/FAILED for an admin to retry.
export const tryAutoRefund = async (cancellation) => {
  if (!cancellation || cancellation.refundStatus !== 'PENDING') return cancellation;
  try { return (await refundService.process(cancellation._id)).cancellation; } catch { return cancellation; }
};

export const listAdminRefunds = async (req, res) => {
  try {
    const status = ['PENDING', 'FAILED', 'PROCESSED'].includes(req.query.status) ? req.query.status : null;
    const rows = await Cancellation.find(status ? { refundStatus: status } : { refundStatus: { $in: ['PENDING', 'FAILED'] } })
      .sort({ createdAt: -1 }).limit(200).populate({ path: 'bookingId', select: 'pnr totalAmount' }).populate({ path: 'userId', select: 'email mobile' }).lean();
    return res.json({ success: true, data: rows });
  } catch (err) { return sendInternalServerError(req, res, err, 'admin.refunds.list'); }
};

export const processAdminRefund = async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, 'Invalid cancellation ID.');
  try {
    const result = await refundService.process(req.params.id);
    if (!result.alreadyProcessed) {
      const c = result.cancellation;
      await createUserNotification(c.userId, { type: 'PAYMENT', title: 'Refund processed', message: `Your refund of ₹${c.refundAmount} has been sent to your original payment method.`, actionUrl: '/profile/bookings' });
    }
    return res.json({ success: true, data: result.cancellation });
  } catch (error) {
    if (clientError(error) || error.status === 502 || error.status === 503) return fail(res, error.status, error.message);
    return sendInternalServerError(req, res, error, 'admin.refunds.process');
  }
};

// Marks a pending refund as settled outside the provider (e.g. cash / bank transfer by the depot).
export const markAdminRefundSettledManually = async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, 'Invalid cancellation ID.');
  try {
    const row = await Cancellation.findOneAndUpdate({ _id: req.params.id, refundStatus: { $in: ['PENDING', 'FAILED'] } },
      { $set: { refundStatus: 'PROCESSED', refundProcessedAt: new Date(), providerRefundId: 'MANUAL' } }, { new: true }).lean();
    if (!row) return fail(res, 404, 'No pending refund found.');
    await Payment.updateOne({ bookingId: row.bookingId, status: { $in: ['PAID', 'DEMO'] } }, { $set: { status: 'REFUNDED' } });
    await createUserNotification(row.userId, { type: 'PAYMENT', title: 'Refund settled', message: `Your refund of ₹${row.refundAmount} has been settled by the depot.`, actionUrl: '/profile/bookings' });
    return res.json({ success: true, data: row });
  } catch (err) { return sendInternalServerError(req, res, err, 'admin.refunds.manual'); }
};
