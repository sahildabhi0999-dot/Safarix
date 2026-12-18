import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { createUserNotification } from './featureController.js';
import { Booking, BookingPassenger, BookingSeat, Bus, Conductor, Driver, GroupBookingRequest, MaintenanceRecord, Payment, PaymentAttempt, PassengerProfile, Route, Schedule, Ticket, User } from '../models/index.js';
import { confirmedTicketReference } from '../utils/bookingVisibility.js';
import { sendInternalServerError } from '../middleware/httpSecurity.js';
import { isValidRegistrationPassword } from '../utils/registrationPasswordPolicy.js';

const fail = (res, status, message) => res.status(status).json({ success: false, message });
const objectId = (value) => mongoose.Types.ObjectId.isValid(value);
const pageOptions = (query) => ({ page: Math.max(1, Number.parseInt(query.page, 10) || 1), limit: Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 100)) });
const queryText = (query) => typeof query.search === 'string' ? query.search.trim().slice(0, 100) : '';
const paged = async (model, filter, req, populate = []) => {
  const { page, limit } = pageOptions(req.query);
  let query = model.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean();
  populate.forEach((path) => { query = query.populate(path); });
  const [data, total] = await Promise.all([query, model.countDocuments(filter)]);
  return { success: true, data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
};
const escaped = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const activeFilter = (req, base = {}) => {
  const search = queryText(req.query);
  return search ? { ...base, $or: ['email', 'mobile'].map((field) => ({ [field]: { $regex: escaped(search), $options: 'i' } })) } : base;
};

export const listAdminUsers = async (req, res) => {
  try {
    const search = queryText(req.query);
    const matchingProfileIds = search ? await PassengerProfile.find({ fullName: { $regex: escaped(search), $options: 'i' } }).distinct('userId') : [];
    const filter = search
      ? { role: 'USER', $or: [{ email: { $regex: escaped(search), $options: 'i' } }, { mobile: { $regex: escaped(search), $options: 'i' } }, { _id: { $in: matchingProfileIds } }] }
      : { role: 'USER' };
    const { page, limit } = pageOptions(req.query);
    const [records, total] = await Promise.all([
      User.find(filter).select('email mobile status createdAt').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      User.countDocuments(filter),
    ]);
    const ids = records.map((row) => row._id);
    const profiles = await PassengerProfile.find({ userId: { $in: ids } }).select('userId fullName bookingCount totalSpent').lean();
    const byUser = new Map(profiles.map((p) => [String(p.userId), p]));
    const data = records.map((row) => ({ ...row, profile: byUser.get(String(row._id)) || null }));
    return res.json({ success: true, data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { return sendInternalServerError(req, res, error, 'admin.users.list'); }
};

export const updateAdminUserStatus = async (req, res) => {
  if (!objectId(req.params.id) || !['ACTIVE', 'INACTIVE'].includes(req.body.status)) return fail(res, 400, 'A valid user ID and ACTIVE or INACTIVE status are required.');
  try {
    const user = await User.findOneAndUpdate({ _id: req.params.id, role: 'USER' }, { $set: { status: req.body.status } }, { new: true, runValidators: true }).select('email mobile status createdAt').lean();
    if (!user) return fail(res, 404, 'Passenger account not found.');
    return res.json({ success: true, data: user });
  } catch (error) { return sendInternalServerError(req, res, error, 'admin.users.status'); }
};

export const listAdminDrivers = async (req, res) => {
  try {
    const search = queryText(req.query);
    const clauses = [];
    if (search) {
      clauses.push({ $or: ['employeeId', 'fullName', 'phone', 'licenseNumber'].map((key) => ({ [key]: { $regex: escaped(search), $options: 'i' } })) });
    }
    const assigned = String(req.query.assigned || '').trim().toLowerCase();
    if (req.query.unassigned === 'true' || assigned === 'unassigned') {
      clauses.push({ assignedBusId: null });
    } else if (assigned === 'assigned') {
      clauses.push({ assignedBusId: { $ne: null } });
    }
    const filter = clauses.length > 1 ? { $and: clauses } : clauses[0] || {};
    return res.json(await paged(Driver, filter, req, ['assignedBusId']));
  }
  catch (error) { return sendInternalServerError(req, res, error, 'admin.drivers.list'); }
};
export const saveAdminDriver = async (req, res) => {
  try {
    const body = req.body || {};
    const allowed = ['employeeId', 'fullName', 'phone', 'licenseNumber', 'licenseExpiry', 'experienceYears', 'assignedBusId', 'status'];
    const values = Object.fromEntries(allowed.filter((key) => body[key] !== undefined).map((key) => [key, body[key]]));
    if (values.experienceYears !== undefined && (!Number.isFinite(Number(values.experienceYears)) || Number(values.experienceYears) < 0)) return fail(res, 400, 'Experience must be a non-negative number.');
    if (values.status && !['ACTIVE', 'INACTIVE'].includes(values.status)) return fail(res, 400, 'Invalid driver status.');
    if (Object.hasOwn(values, 'assignedBusId')) {
      if (!values.assignedBusId) {
        values.assignedBusId = null;
      } else {
        if (!objectId(values.assignedBusId)) return fail(res, 400, 'Invalid assigned bus ID.');
        if (!(await Bus.exists({ _id: values.assignedBusId }))) return fail(res, 400, 'Assigned bus does not exist.');
      }
    }
    if (!req.params.id && (!values.employeeId || !values.fullName || !values.phone || !values.licenseNumber)) return fail(res, 400, 'Employee ID, name, phone and license number are required.');
    const row = req.params.id
      ? (objectId(req.params.id) && await Driver.findByIdAndUpdate(req.params.id, { $set: values }, { new: true, runValidators: true }).populate('assignedBusId').lean())
      : await Driver.create(values).then((created) => Driver.findById(created._id).populate('assignedBusId').lean());
    if (!row) return fail(res, 404, 'Driver not found.');
    if (Object.hasOwn(values, 'assignedBusId')) {
      if (values.assignedBusId) {
        await Bus.updateMany({ assignedDriverId: row._id, _id: { $ne: values.assignedBusId } }, { $set: { assignedDriverId: null } });
        await Bus.updateOne({ _id: values.assignedBusId }, { $set: { assignedDriverId: row._id } });
      } else {
        await Bus.updateMany({ assignedDriverId: row._id }, { $set: { assignedDriverId: null } });
      }
    }
    return res.status(req.params.id ? 200 : 201).json({ success: true, data: row });
  } catch (error) {
    if (error.name === 'ValidationError' || error.name === 'CastError') return fail(res, 400, 'Driver details are invalid.');
    if (error.code === 11000) return fail(res, 400, 'Employee ID or license number already exists.');
    return sendInternalServerError(req, res, error, 'admin.drivers.save');
  }
};
export const listAdminConductors = async (req, res) => {
  try {
    const search = queryText(req.query);
    const clauses = [];
    if (search) {
      clauses.push({ $or: ['employeeId', 'fullName', 'phone', 'conductorType'].map((key) => ({ [key]: { $regex: escaped(search), $options: 'i' } })) });
    }
    const assigned = String(req.query.assigned || '').trim().toLowerCase();
    if (req.query.unassigned === 'true' || assigned === 'unassigned') {
      clauses.push({ assignedBusId: null });
    } else if (assigned === 'assigned') {
      clauses.push({ assignedBusId: { $ne: null } });
    }
    const filter = clauses.length > 1 ? { $and: clauses } : clauses[0] || {};
    return res.json(await paged(Conductor, filter, req, ['assignedBusId']));
  }
  catch (error) { return sendInternalServerError(req, res, error, 'admin.conductors.list'); }
};
const normalizeConductorEmail = (value) => String(value || '').trim().toLowerCase();
const normalizeConductorMobile = (value) => String(value || '').replace(/\D/g, '').slice(-10);

export const createAdminConductor = async (req, res) => {
  const body = req.body || {};
  const employeeId = String(body.employeeId || '').trim().toUpperCase();
  const fullName = String(body.fullName || '').trim();
  const mobile = normalizeConductorMobile(body.mobile || body.phone);
  const email = normalizeConductorEmail(body.email);
  const password = body.password;
  const conductorType = body.conductorType;
  const assignedBusId = body.assignedBusId || null;

  const errors = {};
  if (!/^[A-Z0-9_-]{2,40}$/.test(employeeId)) errors.employeeId = 'Enter a valid employee ID.';
  if (!fullName || fullName.length > 120) errors.fullName = 'Enter a name up to 120 characters.';
  if (!/^\d{10}$/.test(mobile)) errors.mobile = 'Enter a valid 10-digit mobile number.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Enter a valid email address.';
  if (!isValidRegistrationPassword(password)) errors.password = 'Password must be at least 8 characters long.';
  if (!['LOCAL', 'INTERCITY'].includes(conductorType)) errors.conductorType = 'Conductor type must be LOCAL or INTERCITY.';
  if (assignedBusId && !objectId(assignedBusId)) errors.assignedBusId = 'Assigned bus ID is invalid.';
  if (Object.keys(errors).length) return res.status(400).json({ success: false, message: 'Check the conductor details.', errors });

  let createdUserId = null;
  try {
    if (await Conductor.exists({ employeeId })) {
      return res.status(409).json({ success: false, field: 'employeeId', message: 'A conductor with this employee ID already exists.' });
    }
    const duplicateAccount = await User.findOne({ $or: [{ email }, { mobile }] }).select('email mobile').lean();
    if (duplicateAccount?.email === email) return res.status(409).json({ success: false, field: 'email', message: 'An account with this email already exists.' });
    if (duplicateAccount?.mobile === mobile) return res.status(409).json({ success: false, field: 'mobile', message: 'An account with this mobile number already exists.' });
    if (assignedBusId && !(await Bus.exists({ _id: assignedBusId }))) {
      return res.status(400).json({ success: false, field: 'assignedBusId', message: 'Assigned bus does not exist.' });
    }

    const passwordHash = await bcrypt.hash(password, await bcrypt.genSalt(10));
    const user = await User.create({ email, mobile, passwordHash, role: 'CONDUCTOR', status: 'ACTIVE' });
    createdUserId = user._id;
    const conductor = await Conductor.create({
      userId: user._id,
      employeeId,
      fullName,
      phone: mobile,
      conductorType,
      assignedBusId,
      status: 'ACTIVE',
    });
    const data = {
      _id: conductor._id,
      userId: conductor.userId,
      employeeId: conductor.employeeId,
      fullName: conductor.fullName,
      phone: conductor.phone,
      conductorType: conductor.conductorType,
      assignedBusId: conductor.assignedBusId,
      status: conductor.status,
      createdAt: conductor.createdAt,
      updatedAt: conductor.updatedAt,
    };
    return res.status(201).json({ success: true, data });
  } catch (error) {
    if (createdUserId) {
      let rollbackError = null;
      try { await Conductor.deleteOne({ userId: createdUserId }); }
      catch (error) { rollbackError = error; }
      try { await User.deleteOne({ _id: createdUserId }); }
      catch (error) { rollbackError ||= error; }
      if (rollbackError) return sendInternalServerError(req, res, rollbackError, 'admin.conductors.rollback');
    }
    if (error.code === 11000) {
      const duplicateField = error.keyPattern?.employeeId ? 'employeeId' : error.keyPattern?.email ? 'email' : error.keyPattern?.mobile ? 'mobile' : 'employeeId';
      const messages = { employeeId: 'A conductor with this employee ID already exists.', email: 'An account with this email already exists.', mobile: 'An account with this mobile number already exists.' };
      return res.status(409).json({ success: false, field: duplicateField, message: messages[duplicateField] });
    }
    if (error.name === 'ValidationError' || error.name === 'CastError') return res.status(400).json({ success: false, message: 'Conductor details are invalid.' });
    return sendInternalServerError(req, res, error, 'admin.conductors.create');
  }
};
export const updateAdminConductor = async (req, res) => {
  if (!objectId(req.params.id)) return fail(res, 400, 'Invalid conductor ID.');
  const allowed = ['fullName', 'phone', 'conductorType', 'assignedBusId', 'status'];
  const values = Object.fromEntries(allowed.filter((key) => req.body[key] !== undefined).map((key) => [key, req.body[key]]));
  if (values.status && !['ACTIVE', 'INACTIVE'].includes(values.status)) return fail(res, 400, 'Invalid conductor status.');
  if (values.conductorType && !['LOCAL', 'INTERCITY'].includes(values.conductorType)) return fail(res, 400, 'Invalid conductor type.');
  if (values.assignedBusId && !objectId(values.assignedBusId)) return fail(res, 400, 'Invalid assigned bus ID.');
  try {
    if (values.assignedBusId && !(await Bus.exists({ _id: values.assignedBusId }))) return fail(res, 400, 'Assigned bus does not exist.');
    const row = await Conductor.findByIdAndUpdate(req.params.id, { $set: values }, { new: true, runValidators: true }).populate('assignedBusId').lean();
    if (!row) return fail(res, 404, 'Conductor not found.');
    return res.json({ success: true, data: row });
  } catch (error) {
    if (error.name === 'ValidationError' || error.name === 'CastError') return fail(res, 400, 'Conductor details are invalid.');
    return sendInternalServerError(req, res, error, 'admin.conductors.update');
  }
};

export const listAdminMaintenance = async (req, res) => {
  try {
    const search = queryText(req.query);
    const filter = search ? { $or: ['workType', 'description', 'status'].map((key) => ({ [key]: { $regex: escaped(search), $options: 'i' } })) } : {};
    return res.json(await paged(MaintenanceRecord, filter, req, ['busId']));
  }
  catch (error) { return sendInternalServerError(req, res, error, 'admin.maintenance.list'); }
};
export const saveAdminMaintenance = async (req, res) => {
  const allowed = ['busId', 'workType', 'startDate', 'completionDate', 'cost', 'description', 'status'];
  const values = Object.fromEntries(allowed.filter((key) => req.body[key] !== undefined).map((key) => [key, req.body[key]]));
  if (values.busId && !objectId(values.busId)) return fail(res, 400, 'Invalid bus ID.');
  if (values.cost !== undefined && (!Number.isFinite(Number(values.cost)) || Number(values.cost) < 0)) return fail(res, 400, 'Cost must be a non-negative number.');
  if (values.busId && !(await Bus.exists({ _id: values.busId }))) return fail(res, 400, 'Bus does not exist.');
  if (values.status === 'COMPLETED' && !values.completionDate) values.completionDate = new Date();
  if (values.status && values.status !== 'COMPLETED' && values.completionDate === undefined) values.completionDate = null;
  if (!req.params.id && (!values.busId || !values.startDate)) return fail(res, 400, 'Bus and start date are required.');
  try {
    const row = req.params.id
      ? (objectId(req.params.id) && await MaintenanceRecord.findByIdAndUpdate(req.params.id, { $set: values }, { new: true, runValidators: true }).populate('busId').lean())
      : await MaintenanceRecord.create(values);
    if (!row) return fail(res, 404, 'Maintenance record not found.');
    return res.status(req.params.id ? 200 : 201).json({ success: true, data: row });
  } catch (error) {
    if (error.name === 'ValidationError' || error.name === 'CastError') return fail(res, 400, 'Maintenance record details are invalid.');
    return sendInternalServerError(req, res, error, 'admin.maintenance.save');
  }
};

export const listAdminBookings = async (req, res) => {
  try {
      const expiredIds = await Booking.find({ $or: [{ status: 'EXPIRED' }, { status: 'PENDING', holdExpiresAt: { $lte: new Date() } }] }).distinct('_id');
      if (expiredIds.length) {
        await Booking.updateMany({ _id: { $in: expiredIds }, status: 'PENDING' }, { $set: { status: 'EXPIRED' } });
        await PaymentAttempt.updateMany({ bookingId: { $in: expiredIds }, status: 'PENDING' }, { $set: { status: 'EXPIRED', outcome: 'EXPIRED' } });
        await PaymentAttempt.updateMany({ bookingId: { $in: expiredIds }, status: 'CREATING' }, { $set: { status: 'REVIEW', safeErrorCode: 'ORDER_RESULT_UNKNOWN' } });
      }
    const result = await paged(Booking, queryText(req.query) ? { $or: [{ pnr: { $regex: escaped(queryText(req.query)), $options: 'i' } }] } : {}, req, [{ path: 'userId', select: 'email mobile' }, 'busId', 'routeId', 'scheduleId']);
    const bookingIds = result.data.map((row) => row._id);
    if (!bookingIds.length) return res.json(result);
    const [passengers, seats, payments, attempts, profiles, tickets] = await Promise.all([
      BookingPassenger.find({ bookingId: { $in: bookingIds } }).select('bookingId fullName').lean(),
      BookingSeat.find({ bookingId: { $in: bookingIds }, $or: [{ status: 'BOOKED' }, { status: 'HELD', $or: [{ holdExpiresAt: null }, { holdExpiresAt: { $gt: new Date() } }] }] }).select('bookingId seatNumber').lean(),
      Payment.find({ bookingId: { $in: bookingIds } }).select('bookingId status paymentMethod').lean(),
      PaymentAttempt.find({ bookingId: { $in: bookingIds } }).select('bookingId status outcome').lean(),
      PassengerProfile.find({ userId: { $in: result.data.map((row) => row.userId?._id).filter(Boolean) } }).select('userId fullName').lean(),
      Ticket.find({ bookingId: { $in: bookingIds } }).select('bookingId ticketNumber').lean(),
    ]);
    const names = new Map(); passengers.forEach((row) => { const key = String(row.bookingId); names.set(key, [...(names.get(key) || []), row.fullName]); });
    const seatNumbers = new Map(); seats.forEach((row) => { const key = String(row.bookingId); seatNumbers.set(key, [...(seatNumbers.get(key) || []), row.seatNumber]); });
    const paymentStatus = new Map(); payments.forEach((row) => paymentStatus.set(String(row.bookingId), row.paymentMethod === 'DEMO_PAYMENT' ? 'DEMO' : row.status));
    attempts.forEach((row) => paymentStatus.set(String(row.bookingId), row.status === 'CONFIRMED' || row.status === 'CAPTURED' ? 'PAID' : row.status === 'FAILED' ? 'FAILED' : row.status));
    const profileNames = new Map(profiles.map((row) => [String(row.userId), row.fullName]));
    const ticketReferences = new Map(tickets.map((row) => [String(row.bookingId), row.ticketNumber]));
      result.data = result.data.map((row) => ({ ...row, passengerNames: names.get(String(row._id)) || [], seatNumbers: seatNumbers.get(String(row._id)) || row.seats || [], paymentStatus: paymentStatus.get(String(row._id)) || (['PENDING', 'EXPIRED'].includes(row.status) ? 'UNPAID' : 'UNKNOWN'), passengerName: profileNames.get(String(row.userId?._id)) || '', ticketReference: confirmedTicketReference(row, { ticketNumber: ticketReferences.get(String(row._id)) }) }));
    return res.json(result);
  }
  catch (error) { return sendInternalServerError(req, res, error, 'admin.bookings.list'); }
};
export const listAdminPayments = async (req, res) => {
  try {
    const search = queryText(req.query);
    const pattern = search ? new RegExp(escaped(search), 'i') : null;
    const paymentFilter = pattern ? { transactionId: pattern } : {};
    const attemptFilter = {
      status: { $nin: ['CONFIRMED', 'CAPTURED'] },
      ...(pattern ? { $or: [{ providerOrderId: pattern }, { providerPaymentId: pattern }, { idempotencyKey: pattern }] } : {}),
    };
    const { page, limit } = pageOptions(req.query);
    const offset = (page - 1) * limit;
    const [legacyRows, attempts, legacyTotal, attemptTotal] = await Promise.all([
      Payment.find(paymentFilter).sort({ createdAt: -1 }).skip(offset).limit(limit).populate({ path: 'userId', select: 'email mobile' }).populate('bookingId').lean(),
      PaymentAttempt.find(attemptFilter).sort({ updatedAt: -1 }).skip(offset).limit(limit).populate({ path: 'userId', select: 'email mobile' }).populate('bookingId').lean(),
      Payment.countDocuments(paymentFilter), PaymentAttempt.countDocuments(attemptFilter),
    ]);
    const attemptRows = attempts.map((row) => ({
      ...row, transactionId: row.providerPaymentId || row.providerOrderId || `ATTEMPT_${row._id}`,
      paymentMethod: 'RAZORPAY', amount: Number(row.amountMinor) / 100,
      status: ['CONFIRMED', 'CAPTURED'].includes(row.status) ? 'PAID' : row.status === 'FAILED' ? 'FAILED' : row.status === 'REVIEW' ? 'REVIEW' : row.status === 'EXPIRED' ? 'EXPIRED' : 'PENDING',
      paidAt: row.capturedAt || null, attemptStatus: row.status, recordType: 'PAYMENT_ATTEMPT',
    }));
    const data = [...legacyRows.map((row) => ({ ...row, recordType: row.paymentMethod === 'DEMO_PAYMENT' ? 'DEMO_PAYMENT' : 'PAYMENT' })), ...attemptRows]
      .sort((left, right) => new Date(right.paidAt || right.updatedAt || right.createdAt || 0) - new Date(left.paidAt || left.updatedAt || left.createdAt || 0))
      .slice(0, limit);
    const total = legacyTotal + attemptTotal;
    return res.json({ success: true, data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  }
  catch (error) { return sendInternalServerError(req, res, error, 'admin.payments.list'); }
};
export const listAdminGroups = async (req, res) => {
  try {
    const search = queryText(req.query);
    const filter = search ? { $or: ['organization', 'contactPerson', 'phone', 'email', 'status'].map((key) => ({ [key]: { $regex: escaped(search), $options: 'i' } })) } : {};
    return res.json(await paged(GroupBookingRequest, filter, req, ['routeId']));
  }
  catch (error) { return sendInternalServerError(req, res, error, 'admin.groups.list'); }
};
export const updateAdminGroup = async (req, res) => {
  if (!objectId(req.params.id) || !['APPROVED', 'REJECTED'].includes(req.body.status)) return fail(res, 400, 'Only approval or rejection of a pending request is supported.');
  try {
    const row = await GroupBookingRequest.findOneAndUpdate({ _id: req.params.id, status: 'PENDING' }, { $set: { status: req.body.status, ...(typeof req.body.adminNotes === 'string' ? { adminNotes: req.body.adminNotes.trim().slice(0, 1000) } : {}) } }, { new: true, runValidators: true }).populate('routeId').lean();
    if (!row) return fail(res, 409, 'Request not found or no longer pending.');
    if (row.userId) await createUserNotification(row.userId, { type: 'SYSTEM', title: `Group request ${row.status.toLowerCase()}`, message: row.status === 'APPROVED' ? `Your group request for ${row.travelDate} was approved. The depot will contact you about bus allocation.` : `Your group request for ${row.travelDate} was not approved.${row.adminNotes ? ` Note: ${row.adminNotes}` : ''}`, actionUrl: '/notifications' });
    return res.json({ success: true, data: row });
  } catch (error) {
    if (error.name === 'ValidationError' || error.name === 'CastError') return fail(res, 400, 'Group reservation update is invalid.');
    return sendInternalServerError(req, res, error, 'admin.groups.update');
  }
};

export const getAdminReports = async (req, res) => {
  const { from, to } = req.query;
  const isoDate = (value) => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  };
  if (!isoDate(from) || !isoDate(to) || from > to) return fail(res, 400, 'Provide a valid from and to date in YYYY-MM-DD format.');
  const start = new Date(`${from}T00:00:00.000Z`);
  const end = new Date(`${to}T00:00:00.000Z`); end.setUTCDate(end.getUTCDate() + 1);
  if ((end - start) / 86400000 > 366) return fail(res, 400, 'Date range cannot exceed 366 days.');
  try {
    const [bookingDaily, paymentDaily, routes, totalBookings, totalRevenue] = await Promise.all([
      Booking.aggregate([{ $match: { bookedAt: { $gte: start, $lt: end }, status: { $ne: 'CANCELLED' } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$bookedAt', timezone: 'UTC' } }, bookings: { $sum: 1 }, routeId: { $first: '$routeId' } } }, { $sort: { _id: 1 } }]),
      Payment.aggregate([{ $match: { paidAt: { $gte: start, $lt: end }, status: 'PAID' } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$paidAt', timezone: 'UTC' } }, revenue: { $sum: '$amount' } } }, { $sort: { _id: 1 } }]),
      Route.find().select('routeCode routeName source destination').lean(),
      Booking.countDocuments({ bookedAt: { $gte: start, $lt: end }, status: { $ne: 'CANCELLED' } }),
      Payment.aggregate([{ $match: { paidAt: { $gte: start, $lt: end }, status: 'PAID' } }, { $group: { _id: null, revenue: { $sum: '$amount' } } }]),
    ]);
    const byDay = new Map();
    bookingDaily.forEach((row) => byDay.set(row._id, { date: row._id, bookings: row.bookings, revenue: 0 }));
    paymentDaily.forEach((row) => byDay.set(row._id, { ...(byDay.get(row._id) || { date: row._id, bookings: 0 }), revenue: row.revenue }));
    const demand = new Map();
    const bookings = await Booking.find({ bookedAt: { $gte: start, $lt: end }, status: { $ne: 'CANCELLED' } }).select('routeId').lean();
    bookings.forEach((row) => demand.set(String(row.routeId), (demand.get(String(row.routeId)) || 0) + 1));
    return res.json({ success: true, data: { from, to, totalBookings, totalRevenue: totalRevenue[0]?.revenue || 0, daily: [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)), routeDemand: routes.map((route) => ({ routeId: route._id, code: route.routeCode, name: route.routeName || `${route.source} → ${route.destination}`, bookings: demand.get(String(route._id)) || 0 })).sort((a, b) => b.bookings - a.bookings), fleetUtilization: null } });
  } catch (error) { return sendInternalServerError(req, res, error, 'admin.reports'); }
};
