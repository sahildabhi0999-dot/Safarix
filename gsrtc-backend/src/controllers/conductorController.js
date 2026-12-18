import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import {
  BookingSeat,
  Conductor,
  RouteStop,
  Schedule,
  Seat,
  Ticket,
  TrackingSession,
  User,
} from '../models/index.js';
import { isManifestEligibleSeat } from '../utils/bookingVisibility.js';
import { sendInternalServerError } from '../middleware/httpSecurity.js';
import { isValidRegistrationPassword } from '../utils/registrationPasswordPolicy.js';
import { hasConductorUserRole } from '../utils/roleGuards.js';

const localDateISO = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

export async function getAuthenticatedConductor(req) {
  if (!req.user?.conductorId || !mongoose.Types.ObjectId.isValid(req.user.conductorId)) return null;
  return Conductor.findOne({ _id: req.user.conductorId, userId: req.user.id, status: 'ACTIVE' });
}

function assignmentFilter(conductor) {
  const assignments = [{ conductorId: conductor._id }];
  if (conductor.assignedBusId) assignments.push({ conductorId: null, busId: conductor.assignedBusId });
  return { $or: assignments };
}

export async function getAssignedSchedule(conductor, scheduleId) {
  if (!mongoose.Types.ObjectId.isValid(scheduleId)) return null;
  const schedule = await Schedule.findOne({ _id: scheduleId, ...assignmentFilter(conductor) })
    .populate({ path: 'busId', populate: { path: 'busTypeId' } })
    .populate('routeId');
  if (!schedule || !schedule.busId) return null;
  const requiredCategory = conductor.conductorType === 'LOCAL' ? 'LOCAL' : 'INTERCITY';
  if (schedule.busId.busCategory !== requiredCategory) return null;
  return schedule;
}

const tripPayload = async (schedule, conductor) => {
  const stops = schedule.routeId
    ? await RouteStop.find({ routeId: schedule.routeId._id }).sort({ stopOrder: 1 }).lean()
    : [];
  const session = ['RUNNING', 'COMPLETED'].includes(schedule.status)
    ? await TrackingSession.findOne({ scheduleId: schedule._id })
      .sort({ createdAt: -1 }).lean()
    : null;
  const busTypeId = schedule.busId?.busTypeId?._id || schedule.busId?.busTypeId;
  const layoutCount = busTypeId ? await Seat.countDocuments({ busTypeId }) : 0;
  const activeSeatCount = await BookingSeat.countDocuments({ scheduleId: schedule._id, $or: [{ status: 'BOOKED' }, { status: 'HELD', $or: [{ holdExpiresAt: null }, { holdExpiresAt: { $gt: new Date() } }] }] });
  const availableSeats = layoutCount ? Math.max(0, layoutCount - activeSeatCount) : 0;
  return {
    id: String(schedule._id),
    scheduleId: String(schedule._id),
    travelDate: schedule.travelDate,
    status: schedule.status,
    departureTime: schedule.departureTime,
    arrivalTime: schedule.arrivalTime,
    fare: schedule.baseFare,
    availableSeats,
    totalSeats: schedule.totalSeats,
    bus: schedule.busId ? {
      id: String(schedule.busId._id),
      busNumber: schedule.busId.busNumber,
      busName: schedule.busId.busName,
      busType: schedule.busId.busTypeId?.typeName || '',
      totalSeats: schedule.busId.busTypeId?.totalSeats || schedule.totalSeats,
      busTypeId: schedule.busId.busTypeId ? String(schedule.busId.busTypeId._id) : null,
    } : null,
    route: schedule.routeId ? {
      id: String(schedule.routeId._id),
      name: schedule.routeId.routeName,
      from: schedule.routeId.source,
      to: schedule.routeId.destination,
      durationMinutes: schedule.routeId.durationMinutes,
      stops: stops.map((stop) => ({
        id: String(stop._id),
        name: stop.stopName,
        order: stop.stopOrder,
        fareFromSource: stop.fareFromSource,
      })),
    } : null,
    tracking: session ? {
      status: session.status,
      startTime: session.startTime,
      endTime: session.endTime,
      earlyEndReason: session.earlyEndReason,
    } : null,
  };
};

export const listAssignedTrips = async (req, res) => {
  try {
    const conductor = await getAuthenticatedConductor(req);
    if (!conductor) return res.status(403).json({ success: false, message: 'Active conductor session required.' });
    const date = req.query.date || localDateISO();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ success: false, message: 'Date must use YYYY-MM-DD.' });

    const schedules = await Schedule.find({
      ...assignmentFilter(conductor),
      travelDate: date,
      status: { $in: ['SCHEDULED', 'DELAYED', 'RUNNING', 'COMPLETED'] },
    })
      .populate({ path: 'busId', populate: { path: 'busTypeId' } })
      .populate('routeId')
      .sort({ departureTime: 1 });
    const expectedCategory = conductor.conductorType === 'LOCAL' ? 'LOCAL' : 'INTERCITY';
    const assignedSchedules = schedules.filter((schedule) => schedule.busId?.busCategory === expectedCategory);
    const data = await Promise.all(assignedSchedules.map((schedule) => tripPayload(schedule, conductor)));
    return res.status(200).json({ success: true, count: data.length, data });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'conductor.trips');
  }
};

export const updateAssignedTripStatus = async (req, res) => {
  try {
    const conductor = await getAuthenticatedConductor(req);
    if (!conductor) return res.status(403).json({ success: false, message: 'Active conductor session required.' });
    const { status, earlyEndReason = '' } = req.body;
    if (!['RUNNING', 'COMPLETED'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Status must be RUNNING or COMPLETED.' });
    }
    if (earlyEndReason && (conductor.conductorType !== 'LOCAL' || typeof earlyEndReason !== 'string' || earlyEndReason.trim().length > 300)) {
      return res.status(400).json({ success: false, message: 'Early end reason is invalid for this trip.' });
    }

    const schedule = await getAssignedSchedule(conductor, req.params.id);
    if (!schedule || !schedule.busId) return res.status(404).json({ success: false, message: 'Assigned trip not found.' });
    if (status === 'RUNNING') {
      if (!['SCHEDULED', 'DELAYED'].includes(schedule.status)) {
        return res.status(409).json({ success: false, message: 'Only a scheduled trip can be started.' });
      }
      const activeSessions = await TrackingSession.find({ busId: schedule.busId._id, status: 'ACTIVE' }).lean();
      if (activeSessions.length) {
        const runningSchedules = await Schedule.find({
          _id: { $in: activeSessions.map((row) => row.scheduleId) },
          status: 'RUNNING',
        }).select('_id').lean();
        const runningSet = new Set(runningSchedules.map((row) => String(row._id)));
        const staleIds = activeSessions.filter((row) => !runningSet.has(String(row.scheduleId))).map((row) => row._id);
        if (staleIds.length) {
          await TrackingSession.updateMany({ _id: { $in: staleIds }, status: 'ACTIVE' }, { $set: { status: 'COMPLETED', endTime: new Date() } });
        }
        if (activeSessions.some((row) => runningSet.has(String(row.scheduleId)))) {
          return res.status(409).json({ success: false, message: 'This bus already has an active tracking session.' });
        }
      }
      const started = await Schedule.findOneAndUpdate(
        { _id: schedule._id, ...assignmentFilter(conductor), status: { $in: ['SCHEDULED', 'DELAYED'] } },
        { $set: { status: 'RUNNING' } },
        { new: true }
      ).populate({ path: 'busId', populate: { path: 'busTypeId' } }).populate('routeId');
      if (!started) return res.status(409).json({ success: false, message: 'Trip status changed; reload and try again.' });
      try {
        await TrackingSession.create({ busId: started.busId._id, scheduleId: started._id, conductorId: conductor._id, status: 'ACTIVE' });
      } catch (error) {
        await Schedule.updateOne({ _id: started._id, status: 'RUNNING' }, { $set: { status: schedule.status } });
        throw error;
      }
      return res.status(200).json({ success: true, data: await tripPayload(started, conductor) });
    }

    if (schedule.status !== 'RUNNING') return res.status(409).json({ success: false, message: 'Only an active trip can be completed.' });
    const completed = await Schedule.findOneAndUpdate(
      { _id: schedule._id, ...assignmentFilter(conductor), status: 'RUNNING' },
      { $set: { status: 'COMPLETED' } },
      { new: true }
    ).populate({ path: 'busId', populate: { path: 'busTypeId' } }).populate('routeId');
    if (!completed) return res.status(409).json({ success: false, message: 'Trip status changed; reload and try again.' });
    await TrackingSession.findOneAndUpdate(
      { scheduleId: completed._id, status: 'ACTIVE' },
      { $set: { status: earlyEndReason ? 'TERMINATED_EARLY' : 'COMPLETED', endTime: new Date(), earlyEndReason: earlyEndReason ? earlyEndReason.trim() : null } },
      { sort: { createdAt: -1 } }
    );
    return res.status(200).json({ success: true, data: await tripPayload(completed, conductor) });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'conductor.trip-update');
  }
};

export const getAssignedTripPassengers = async (req, res) => {
  try {
    const conductor = await getAuthenticatedConductor(req);
    if (!conductor) return res.status(403).json({ success: false, message: 'Active conductor session required.' });
    if (conductor.conductorType !== 'INTERCITY') return res.status(403).json({ success: false, message: 'Passenger seat manifest is only available for intercity trips.' });
    const schedule = await getAssignedSchedule(conductor, req.params.id);
    if (!schedule || !schedule.busId) return res.status(404).json({ success: false, message: 'Assigned trip not found.' });

    const seats = await BookingSeat.find({ scheduleId: schedule._id, $or: [{ status: 'BOOKED' }, { status: 'HELD', $or: [{ holdExpiresAt: null }, { holdExpiresAt: { $gt: new Date() } }] }] })
      .populate('bookingId')
      .populate('passengerId')
      .sort({ seatNumber: 1 })
      .lean();
    const validSeats = seats.filter(isManifestEligibleSeat);
    const heldSeats = seats.filter((seat) => seat.status === 'HELD' && seat.bookingId?.status === 'PENDING' && (!seat.holdExpiresAt || seat.holdExpiresAt > new Date()));
    const seatLayout = await Seat.find({ busTypeId: schedule.busId.busTypeId?._id }).sort({ rowIndex: 1, columnIndex: 1 }).lean();
    const total = seatLayout.length || schedule.totalSeats || 0;
    const bookedByNumber = new Map(validSeats.map((seat) => [seat.seatNumber, seat]));
    const heldByNumber = new Map(heldSeats.map((seat) => [seat.seatNumber, seat]));
    const labels = seatLayout.length ? seatLayout.map((seat) => seat.seatNumber) : Array.from({ length: total }, (_, i) => String(i + 1));
    const data = labels.map((seatNumber) => {
      const seat = bookedByNumber.get(seatNumber);
      const held = heldByNumber.has(seatNumber);
      return {
        seatNumber,
        booked: Boolean(seat),
        held: !seat && held,
        available: !seat && !held,
        passenger: seat ? {
          name: seat.passengerId?.fullName || '',
          pnr: seat.bookingId.pnr,
          boardingPoint: seat.bookingId.boardingPoint,
          destination: seat.bookingId.destination,
          status: seat.bookingId.status,
          checkedIn: Boolean(seat.passengerId?.isCheckedIn),
        } : null,
      };
    });
    return res.status(200).json({ success: true, total, booked: validSeats.length, held: heldByNumber.size, available: Math.max(0, total - validSeats.length - heldByNumber.size), data });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'conductor.passenger-manifest');
  }
};

export const listLocalTickets = async (req, res) => {
  try {
    const conductor = await getAuthenticatedConductor(req);
    if (!conductor) return res.status(403).json({ success: false, message: 'Active conductor session required.' });
    if (conductor.conductorType !== 'LOCAL') return res.status(403).json({ success: false, message: 'Local tickets are only available to local conductors.' });
    const date = req.query.date || localDateISO();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ success: false, message: 'Date must use YYYY-MM-DD.' });
    const start = new Date(`${date}T00:00:00`);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    const tickets = await Ticket.find({ conductorId: conductor._id, ticketCategory: 'LOCAL' })
      .where('issuedAt').gte(start).lt(end)
      .populate('busId')
      .populate('routeId')
      .sort({ issuedAt: -1 })
      .lean();
    const data = tickets.map((ticket) => ({
      ticketId: ticket.ticketNumber,
      busId: String(ticket.busId?._id || ticket.busId),
      busNumber: ticket.busId?.busNumber || '',
      routeId: String(ticket.routeId?._id || ticket.routeId),
      routeName: ticket.routeId?.routeName || '',
      from: ticket.fromStop,
      to: ticket.toStop,
      fare: ticket.fare,
      issuedAt: ticket.issuedAt,
      conductorId: conductor.employeeId,
      userId: ticket.userId ? String(ticket.userId) : null,
      status: ticket.status,
    }));
    return res.status(200).json({ success: true, count: data.length, data });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'conductor.local-tickets.list');
  }
};

export const issueLocalTicket = async (req, res) => {
  try {
    const conductor = await getAuthenticatedConductor(req);
    if (!conductor) return res.status(403).json({ success: false, message: 'Active conductor session required.' });
    if (conductor.conductorType !== 'LOCAL') return res.status(403).json({ success: false, message: 'Local tickets are only available to local conductors.' });
    const { scheduleId, from, to, passengerIdentifier = '' } = req.body;
    const schedule = await getAssignedSchedule(conductor, scheduleId);
    if (!schedule || schedule.status !== 'RUNNING' || !schedule.busId || !schedule.routeId) {
      return res.status(409).json({ success: false, message: 'An active assigned local trip is required to issue a ticket.' });
    }
    if (schedule.busId.busCategory !== 'LOCAL' || schedule.routeId.routeCategory !== 'LOCAL') {
      return res.status(400).json({ success: false, message: 'Ticket issuance requires a local bus and local route.' });
    }
    const stops = await RouteStop.find({ routeId: schedule.routeId._id }).sort({ stopOrder: 1 }).lean();
    const fromIndex = stops.findIndex((stop) => stop.stopName === from);
    const toIndex = stops.findIndex((stop) => stop.stopName === to);
    if (fromIndex < 0 || toIndex <= fromIndex) return res.status(400).json({ success: false, message: 'Choose a destination stop after the boarding stop.' });
    const fare = Number(stops[toIndex].fareFromSource) - Number(stops[fromIndex].fareFromSource);
    if (!Number.isFinite(fare) || fare <= 0) return res.status(409).json({ success: false, message: 'Fare data is not configured for these route stops.' });

    let userId = null;
    if (String(passengerIdentifier).trim()) {
      const identifier = String(passengerIdentifier).trim();
      const user = await User.findOne(identifier.includes('@')
        ? { email: identifier.toLowerCase(), role: 'USER', status: 'ACTIVE' }
        : { mobile: identifier.replace(/\D/g, '').slice(-10), role: 'USER', status: 'ACTIVE' });
      if (!user) return res.status(400).json({ success: false, field: 'passengerIdentifier', message: 'No active passenger account found for that email or mobile.' });
      userId = user._id;
    }

    const ticket = await Ticket.create({
      ticketNumber: `LT-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`,
      ticketCategory: 'LOCAL',
      userId,
      busId: schedule.busId._id,
      routeId: schedule.routeId._id,
      fromStop: from,
      toStop: to,
      fare,
      conductorId: conductor._id,
      qrCodeData: '',
      status: 'ISSUED',
    });
    return res.status(201).json({ success: true, data: {
      ticketId: ticket.ticketNumber,
      busId: String(schedule.busId._id),
      busNumber: schedule.busId.busNumber,
      routeId: String(schedule.routeId._id),
      routeName: schedule.routeId.routeName,
      from: ticket.fromStop,
      to: ticket.toStop,
      fare: ticket.fare,
      issuedAt: ticket.issuedAt,
      conductorId: conductor.employeeId,
      userId: ticket.userId ? String(ticket.userId) : null,
      status: ticket.status,
    } });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'conductor.local-tickets.create');
  }
};

export const changeConductorPassword = async (req, res) => {
  try {
    const conductor = await getAuthenticatedConductor(req);
    if (!conductor) return res.status(403).json({ success: false, message: 'Active conductor session required.' });
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || !currentPassword) {
      return res.status(400).json({ success: false, field: 'currentPassword', message: 'Current password is required.' });
    }
    if (!isValidRegistrationPassword(newPassword)) {
      return res.status(400).json({ success: false, field: 'newPassword', message: 'New password must be at least 8 characters long.' });
    }
    const user = await User.findById(conductor.userId);
    if (!user || user.status !== 'ACTIVE' || !hasConductorUserRole(user)) {
      return res.status(403).json({ success: false, message: 'Active conductor account not found.' });
    }
    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      return res.status(401).json({ success: false, field: 'currentPassword', message: 'Current password is incorrect.' });
    }
    if (newPassword === currentPassword) {
      return res.status(400).json({ success: false, field: 'newPassword', message: 'Choose a new password different from your current password.' });
    }
    const passwordHash = await bcrypt.hash(newPassword, 10);
    await User.updateOne(
      { _id: user._id },
      { $set: { passwordHash, passwordResetTokenHash: null, passwordResetExpiresAt: null } },
    );
    return res.status(200).json({ success: true, message: 'Password updated successfully.' });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'conductor.change-password');
  }
};
