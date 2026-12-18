import mongoose from 'mongoose';
import { Schedule, Bus, Route, Driver, Conductor, Booking, BookingSeat, Seat, TrackingSession } from '../models/index.js';
import { sendInternalServerError } from '../middleware/httpSecurity.js';
import { resolveScheduleUpdatePlan } from '../utils/scheduleReschedule.js';

const toTitleCase = (str) => {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
};

const validDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const validTime = (value) => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const validFare = (value) => Number.isFinite(Number(value)) && Number(value) > 0;
const parseFare = (value) => {
  if (typeof value === 'number') return value;
  const text = String(value ?? '').trim();
  if (!/^(?:₹\s*)?\d+(?:\.\d{1,2})?$/.test(text)) return Number.NaN;
  return Number(text.replace(/^₹\s*/, ''));
};
const departureIsFuture = (date, time) => new Date(`${date}T${time}:00+05:30`) > new Date();

const liveAvailableSeats = async (schedule) => {
  const busTypeId = schedule.busId?.busTypeId?._id || schedule.busId?.busTypeId;
  if (!busTypeId) return 0;
  const layoutCount = await Seat.countDocuments({ busTypeId });
  if (!layoutCount) return 0;
  const activeCount = await BookingSeat.countDocuments({ scheduleId: schedule._id, $or: [{ status: 'BOOKED' }, { status: 'HELD', $or: [{ holdExpiresAt: null }, { holdExpiresAt: { $gt: new Date() } }] }] });
  return Math.max(0, layoutCount - activeCount);
};

const adaptScheduleForSafarix = (schedule, currentAvailable = schedule.availableSeats) => {
  const bus = schedule.busId;
  const route = schedule.routeId;

  return {
    id: schedule._id.toString(),
    _id: schedule._id.toString(),
    busId: bus?._id?.toString?.() || schedule.busId?.toString?.(),
    routeId: route?._id?.toString?.() || schedule.routeId?.toString?.(),
    driverId: schedule.driverId?._id?.toString?.() || schedule.driverId?.toString?.() || null,
    conductorId: schedule.conductorId?._id?.toString?.() || schedule.conductorId?.toString?.() || null,
    bus: bus?.busNumber || 'Unassigned',
    route: route?.routeName || (route ? `${route.source} → ${route.destination}` : 'Corridor'),
    date: schedule.travelDate,
    departure: schedule.departureTime,
    arrival: schedule.arrivalTime,
    driver: schedule.driverId?.fullName || 'Driver Assigned',
    conductor: schedule.conductorId?.fullName || 'Conductor Assigned',
    fare: `₹${schedule.baseFare}`,
    baseFare: schedule.baseFare,
    bookedSeats: Math.max(0, schedule.totalSeats - currentAvailable),
    availableSeats: currentAvailable,
    totalSeats: bus?.busTypeId?.totalSeats || schedule.totalSeats,
    status: toTitleCase(schedule.status),
  };
};

const escapedRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const resolveStaffId = async (Model, id, name, label) => {
  if (id) {
    if (!mongoose.Types.ObjectId.isValid(id) || !(await Model.exists({ _id: id }))) throw Object.assign(new Error(`Selected ${label} was not found.`), { status: 400 });
    return id;
  }
  const clean = String(name ?? '').trim();
  if (!clean || /^(driver|conductor) assigned$/i.test(clean)) return null;
  const codePrefix = clean.includes('—') ? clean.split('—')[0].trim() : clean.includes('·') ? clean.split('·')[0].trim() : clean;
  const nameSuffix = clean.includes('—') ? clean.split('—').slice(1).join('—').trim() : clean.includes('·') ? clean.split('·').slice(1).join('·').trim() : clean;
  const member = await Model.findOne({
    $or: [
      { employeeId: codePrefix.toUpperCase() },
      { fullName: new RegExp(`^${escapedRegex(nameSuffix)}$`, 'i') },
      { fullName: new RegExp(`^${escapedRegex(clean)}$`, 'i') },
    ],
  }).select('_id');
  if (!member) throw Object.assign(new Error(`Selected ${label} was not found.`), { status: 400 });
  return member._id;
};

export const listSchedules = async (req, res) => {
  try {
    const schedules = await Schedule.find()
      .populate('busId')
      .populate('routeId')
      .populate('driverId')
      .populate('conductorId')
      .sort({ travelDate: 1, departureTime: 1 });

    const adapted = await Promise.all(schedules.map(async (schedule) => adaptScheduleForSafarix(schedule, await liveAvailableSeats(schedule))));

    return res.status(200).json({
      success: true,
      count: adapted.length,
      data: adapted,
      results: adapted,
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'schedules.list');
  }
};

export const getScheduleById = async (req, res) => {
  try {
    const { id } = req.params;
    const schedule = await Schedule.findById(id)
      .populate('busId')
      .populate('routeId')
      .populate('driverId')
      .populate('conductorId');

    if (!schedule) {
      return res.status(404).json({
        success: false,
        message: 'Schedule not found.',
      });
    }

    return res.status(200).json({
      success: true,
      data: adaptScheduleForSafarix(schedule, await liveAvailableSeats(schedule)),
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'schedules.get');
  }
};

export const createSchedule = async (req, res) => {
  try {
    const body = req.body;
    let busId = body.busId;
    let routeId = body.routeId;

    // Resolve bus by number if string provided
    if (!busId && body.bus) {
      const bus = await Bus.findOne({ busNumber: body.bus.trim().toUpperCase() });
      if (bus) busId = bus._id;
    }

    // Resolve route by code or name if string provided
    if (!routeId && body.route) {
      const route = await Route.findOne({
        $or: [
          { routeName: body.route.trim() },
          { routeCode: body.route.trim().toUpperCase() },
        ],
      });
      if (route) routeId = route._id;
    }

    if (!mongoose.Types.ObjectId.isValid(busId || '') || !mongoose.Types.ObjectId.isValid(routeId || '')) {
      return res.status(400).json({
        success: false,
        message: 'Valid Bus and Route are required to create a schedule.',
      });
    }
    const [busRecord, routeRecord] = await Promise.all([Bus.findById(busId).populate('busTypeId'), Route.findById(routeId)]);
    if (!busRecord || !routeRecord) return res.status(400).json({ success: false, message: 'Selected bus and route must exist.' });
    const travelDate = body.date || body.travelDate;
    const departureTime = body.departure || body.departureTime;
    const arrivalTime = body.arrival || body.arrivalTime;
    const fareNumber = parseFare(body.fare ?? body.baseFare);
    if (!validDate(travelDate) || travelDate < new Date().toISOString().slice(0, 10)) return res.status(400).json({ success: false, message: 'Travel date must be a valid date today or later.' });
    if (!validTime(departureTime) || !validTime(arrivalTime) || departureTime === arrivalTime) return res.status(400).json({ success: false, message: 'Departure and arrival times must be valid and different.' });
    if (!departureIsFuture(travelDate, departureTime)) return res.status(400).json({ success: false, message: 'Departure must be in the future in local India time.' });
    if (!validFare(fareNumber)) return res.status(400).json({ success: false, message: 'A positive base fare is required.' });
    if (busRecord.status !== 'ACTIVE' || routeRecord.status !== 'ACTIVE') return res.status(409).json({ success: false, message: 'Select an active bus and route.' });
    const totalSeats = await Seat.countDocuments({ busTypeId: busRecord.busTypeId._id });
    if (!totalSeats || totalSeats !== Number(busRecord.busTypeId.totalSeats)) return res.status(409).json({ success: false, message: 'Configure a complete seat layout for this bus type before creating a schedule.' });
    const availableSeats = totalSeats;
    const status = (body.status || 'SCHEDULED').toUpperCase();
    let driverId;
    let conductorId;
    try {
      driverId = await resolveStaffId(Driver, body.driverId, body.driver, 'driver');
      conductorId = await resolveStaffId(Conductor, body.conductorId, body.conductor, 'conductor');
    } catch (error) {
      if (error.status === 400) return res.status(400).json({ success: false, message: error.message });
      throw error;
    }

    const schedule = await Schedule.create({
      busId,
      routeId,
      driverId,
      conductorId,
      travelDate,
      departureTime,
      arrivalTime,
      baseFare: fareNumber,
      totalSeats,
      availableSeats,
      status: ['SCHEDULED', 'RUNNING', 'COMPLETED', 'CANCELLED', 'DELAYED'].includes(status) ? status : 'SCHEDULED',
    });

    const populated = await Schedule.findById(schedule._id)
      .populate({ path: 'busId', populate: { path: 'busTypeId' } })
      .populate('routeId')
      .populate('driverId')
      .populate('conductorId');

    return res.status(201).json({
      success: true,
      data: adaptScheduleForSafarix(populated),
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'schedules.create');
  }
};

export const updateSchedule = async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const schedule = await Schedule.findById(id);
    if (!schedule) {
      return res.status(404).json({
        success: false,
        message: 'Schedule not found.',
      });
    }

    const priorBusId = String(schedule.busId);
    const priorRouteId = String(schedule.routeId);

    let busId = body.busId;
    let routeId = body.routeId;
    if (!busId && body.bus) {
      const bus = await Bus.findOne({ busNumber: String(body.bus).trim().toUpperCase() });
      if (!bus) return res.status(400).json({ success: false, message: 'Selected bus was not found.' });
      busId = bus._id;
    }
    if (!routeId && body.route) {
      const route = await Route.findOne({ $or: [
        { routeName: String(body.route).trim() },
        { routeCode: String(body.route).trim().toUpperCase() },
      ] });
      if (!route) return res.status(400).json({ success: false, message: 'Selected route was not found.' });
      routeId = route._id;
    }
    if (busId && !mongoose.Types.ObjectId.isValid(busId) || routeId && !mongoose.Types.ObjectId.isValid(routeId)) return res.status(400).json({ success: false, message: 'Valid bus and route IDs are required.' });

    const targetBusId = busId || schedule.busId;
    const targetRouteId = routeId || schedule.routeId;
    const travelDate = body.date || body.travelDate || schedule.travelDate;
    const departureTime = body.departure || body.departureTime || schedule.departureTime;
    const arrivalTime = body.arrival || body.arrivalTime || schedule.arrivalTime;
    const rawFare = body.fare !== undefined || body.baseFare !== undefined ? body.fare ?? body.baseFare : schedule.baseFare;
    const fare = parseFare(rawFare);

    const assignmentChanged = String(targetBusId) !== priorBusId || String(targetRouteId) !== priorRouteId;
    const timingChanged = travelDate !== schedule.travelDate
      || departureTime !== schedule.departureTime
      || arrivalTime !== schedule.arrivalTime;
    const hasBookings = Boolean(await Booking.exists({ scheduleId: schedule._id }));
    const plan = resolveScheduleUpdatePlan({
      priorStatus: schedule.status,
      requestedStatus: body.status ? String(body.status).trim().toUpperCase() : undefined,
      hasBookings,
      assignmentChanged,
      timingChanged,
    });
    if (plan.mode === 'REJECT') {
      return res.status(plan.status).json({ success: false, message: plan.message });
    }

    let nextDriverId = schedule.driverId;
    let nextConductorId = schedule.conductorId;
    try {
      if (body.driver !== undefined || body.driverId !== undefined) {
        nextDriverId = await resolveStaffId(Driver, body.driverId, body.driver, 'driver');
      }
      if (body.conductor !== undefined || body.conductorId !== undefined) {
        nextConductorId = await resolveStaffId(Conductor, body.conductorId, body.conductor, 'conductor');
      }
    } catch (error) {
      if (error.status === 400) return res.status(400).json({ success: false, message: error.message });
      throw error;
    }

    if (!validDate(travelDate) || travelDate < new Date().toISOString().slice(0, 10)) return res.status(400).json({ success: false, message: 'Travel date must be a valid date today or later.' });
    if (!validTime(departureTime) || !validTime(arrivalTime) || departureTime === arrivalTime) return res.status(400).json({ success: false, message: 'Departure and arrival times must be valid and different.' });
    if (!departureIsFuture(travelDate, departureTime)) return res.status(400).json({ success: false, message: 'Departure must be in the future in local India time.' });
    if (!validFare(fare)) return res.status(400).json({ success: false, message: 'A positive base fare is required.' });
    const [busRecord, routeRecord] = await Promise.all([Bus.findById(targetBusId).populate('busTypeId'), Route.findById(targetRouteId)]);
    if (!busRecord || !routeRecord) return res.status(400).json({ success: false, message: 'Selected bus and route must exist.' });
    if (plan.mode === 'RESCHEDULE_NEW' && (busRecord.status !== 'ACTIVE' || routeRecord.status !== 'ACTIVE')) {
      return res.status(409).json({ success: false, message: 'Select an active bus and route.' });
    }
    const layoutCount = await Seat.countDocuments({ busTypeId: busRecord.busTypeId._id });
    if (layoutCount !== Number(busRecord.busTypeId.totalSeats)) return res.status(409).json({ success: false, message: 'The selected bus type has no complete configured seat layout.' });

    if (plan.mode === 'RESCHEDULE_NEW') {
      const rescheduled = await Schedule.create({
        busId: targetBusId,
        routeId: targetRouteId,
        driverId: nextDriverId,
        conductorId: nextConductorId,
        travelDate,
        departureTime,
        arrivalTime,
        baseFare: fare,
        totalSeats: layoutCount,
        availableSeats: layoutCount,
        status: plan.nextStatus,
      });
      const populated = await Schedule.findById(rescheduled._id)
        .populate({ path: 'busId', populate: { path: 'busTypeId' } })
        .populate('routeId')
        .populate('driverId')
        .populate('conductorId');
      return res.status(200).json({
        success: true,
        rescheduled: true,
        previousScheduleId: String(schedule._id),
        data: adaptScheduleForSafarix(populated, layoutCount),
      });
    }

    schedule.busId = targetBusId;
    schedule.routeId = targetRouteId;
    schedule.driverId = nextDriverId;
    schedule.conductorId = nextConductorId;
    schedule.travelDate = travelDate;
    schedule.departureTime = departureTime;
    schedule.arrivalTime = arrivalTime;
    schedule.baseFare = fare;
    schedule.totalSeats = layoutCount;
    const activeReservations = await BookingSeat.countDocuments({ scheduleId: schedule._id, $or: [{ status: 'BOOKED' }, { status: 'HELD', $or: [{ holdExpiresAt: null }, { holdExpiresAt: { $gt: new Date() } }] }] });
    schedule.availableSeats = Math.max(0, layoutCount - activeReservations);
    schedule.status = plan.nextStatus;

    await schedule.save();
    if (schedule.status !== 'RUNNING') {
      await TrackingSession.updateMany(
        { scheduleId: schedule._id, status: 'ACTIVE' },
        { $set: { status: 'COMPLETED', endTime: new Date() } },
      );
    }

    const updated = await Schedule.findById(schedule._id)
      .populate({ path: 'busId', populate: { path: 'busTypeId' } })
      .populate('routeId')
      .populate('driverId')
      .populate('conductorId');

    return res.status(200).json({
      success: true,
      data: adaptScheduleForSafarix(updated),
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'schedules.update');
  }
};

export const deleteSchedule = async (req, res) => {
  try {
    const { id } = req.params;
    const hasBookings = await Booking.exists({ scheduleId: id });
    if (hasBookings) {
      return res.status(409).json({ success: false, message: 'Schedule has bookings and cannot be deleted.' });
    }
    const deleted = await Schedule.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: 'Schedule not found.',
      });
    }
    await TrackingSession.updateMany(
      { scheduleId: deleted._id, status: 'ACTIVE' },
      { $set: { status: 'COMPLETED', endTime: new Date() } },
    );

    return res.status(200).json({
      success: true,
      message: 'Schedule deleted successfully.',
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'schedules.delete');
  }
};
