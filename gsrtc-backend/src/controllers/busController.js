import mongoose from 'mongoose';
import { Bus, BusType, Route, RouteStop, Schedule, Driver, Conductor, Booking, BookingSeat, Seat } from '../models/index.js';
import { sendInternalServerError } from '../middleware/httpSecurity.js';

const parseDurationToMinutes = (duration) => {
  if (typeof duration === 'number') return duration;
  const str = String(duration || '');
  const hourMatch = str.match(/(\d+)\s*h/i);
  const minMatch = str.match(/(\d+)\s*m/i);
  const hours = hourMatch ? parseInt(hourMatch[1], 10) : 0;
  const minutes = minMatch ? parseInt(minMatch[1], 10) : 0;
  return hours * 60 + minutes || 0;
};

const formatDuration = (minutes) => {
  const m = Number(minutes) || 0;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return `${h}h ${rem < 10 ? '0' : ''}${rem}m`;
};

const toTitleCase = (str) => {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
};

const adaptBusForSafarix = (bus) => {
  return {
    id: bus._id.toString(),
    _id: bus._id.toString(),
    busNumber: bus.busNumber,
    registrationNumber: bus.registrationNumber,
    busName: bus.busName,
    busTypeId: bus.busTypeId?._id?.toString?.() || bus.busTypeId?.toString?.(),
    assignedDriverId: bus.assignedDriverId?._id?.toString?.() || bus.assignedDriverId?.toString?.() || null,
    assignedConductorId: bus.assignedConductorId?._id?.toString?.() || bus.assignedConductorId?.toString?.() || null,
    number: bus.busNumber,
    registration: bus.registrationNumber,
    name: bus.busName,
    type: bus.busTypeId?.typeName || 'AC Seater',
    seats: bus.busTypeId?.totalSeats || 40,
    status: toTitleCase(bus.status),
    crowd: toTitleCase(bus.currentCrowdStatus),
    maintenance: bus.status === 'MAINTENANCE' ? 'In Service' : 'Good',
    driver: bus.assignedDriverId?.fullName || 'Unassigned',
    conductor: bus.assignedConductorId?.fullName || 'Unassigned',
    category: bus.busCategory,
    busCategory: bus.busCategory,
  };
};

export const searchBuses = async (req, res) => {
  try {
    const { from, to, date, passengers } = req.query;

    if (!from || !to) {
      return res.status(400).json({
        success: false,
        message: 'From and To parameters are required.',
      });
    }
    if (date) {
      const dateValue = new Date(`${date}T00:00:00.000Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(dateValue.getTime()) || dateValue.toISOString().slice(0, 10) !== date) {
        return res.status(400).json({ success: false, message: 'Travel date must be a valid YYYY-MM-DD date.' });
      }
    }

    const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const fromRegex = new RegExp(`^${escapeRegex(from.trim())}$`, 'i');
    const toRegex = new RegExp(`^${escapeRegex(to.trim())}$`, 'i');

    const matchingRoutes = await Route.find({
      source: fromRegex,
      destination: toRegex,
      status: 'ACTIVE',
    });

    if (matchingRoutes.length === 0) {
      return res.status(200).json({
        success: true,
        count: 0,
        results: [],
      });
    }

    const routeIds = matchingRoutes.map((r) => r._id);
    const scheduleQuery = {
      routeId: { $in: routeIds },
      status: { $in: ['SCHEDULED', 'RUNNING', 'DELAYED'] },
    };

    if (date) {
      scheduleQuery.travelDate = date;
    }

    let schedules = await Schedule.find(scheduleQuery)
      .populate({
        path: 'busId',
        populate: { path: 'busTypeId' },
      })
      .populate('routeId');

    const results = await Promise.all(schedules
      .filter((s) => s.busId && s.routeId && s.busId.status === 'ACTIVE')
      .map(async (s) => {
        const bus = s.busId;
        const route = s.routeId;
        const busType = bus.busTypeId;
        const [layout, activeSeats, routeStops] = await Promise.all([
          Seat.find({ busTypeId: bus.busTypeId?._id }).select('seatNumber').lean(),
          BookingSeat.find({ scheduleId: s._id, $or: [{ status: 'BOOKED' }, { status: 'HELD', $or: [{ holdExpiresAt: null }, { holdExpiresAt: { $gt: new Date() } }] }] }).select('seatNumber').lean(),
          RouteStop.find({ routeId: route._id }).sort({ stopOrder: 1 }).lean(),
        ]);
        if (!layout.length || layout.length !== Number(busType?.totalSeats)) return null;
        const availableSeats = Math.max(0, layout.length - new Set(activeSeats.map((seat) => seat.seatNumber)).size);

        let statusText = 'on-time';
        if (s.status === 'DELAYED') statusText = 'delayed';
        else if (availableSeats <= 0) statusText = 'sold-out';

        const stops = routeStops.length ? routeStops : [{ stopName: route.source, stopOrder: 1 }, { stopName: route.destination, stopOrder: 2 }];
        let elapsedMinutes = 0;
        const journeyStops = stops.map((stop, index) => {
          if (index > 0) elapsedMinutes += Number(stop.minutesFromPrevStop || 0);
          const [hour, minute] = s.departureTime.split(':').map(Number);
          const total = hour * 60 + minute + elapsedMinutes;
          return { name: stop.stopName, time: index === stops.length - 1 ? s.arrivalTime : `${String(Math.floor((total % 1440) / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`, kind: index === 0 ? 'departure' : index === stops.length - 1 ? 'arrival' : 'stop' };
        });

        return {
          id: bus._id.toString(),
          busId: bus._id.toString(),
          scheduleId: s._id.toString(),
          travelDate: s.travelDate,
          busNumber: bus.busNumber,
          busName: bus.busName,
          busType: busType?.typeName || 'AC Seater',
          from: route.source,
          to: route.destination,
          departureTime: s.departureTime,
          arrivalTime: s.arrivalTime,
          duration: formatDuration(route.durationMinutes),
          fare: s.baseFare,
          availableSeats,
          totalSeats: layout.length || s.totalSeats,
          amenities: busType?.amenities?.length
            ? busType.amenities
            : ['WiFi', 'Charging Point', 'Water Bottle'],
          status: statusText,
          stops: journeyStops,
        };
      }));

    const configuredResults = results.filter(Boolean);
    return res.status(200).json({
      success: true,
      count: configuredResults.length,
      results: configuredResults,
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'buses.search');
  }
};

export const getBusById = async (req, res) => {
  try {
    const { id } = req.params;
    let query = {};
    if (mongoose.Types.ObjectId.isValid(id)) {
      query = { _id: id };
    } else {
      query = { busNumber: id.toUpperCase() };
    }

    const bus = await Bus.findOne(query)
      .populate('busTypeId')
      .populate('assignedDriverId')
      .populate('assignedConductorId');

    if (!bus) {
      return res.status(404).json({
        success: false,
        message: 'Bus not found.',
      });
    }

    return res.status(200).json({
      success: true,
      data: adaptBusForSafarix(bus),
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'buses.get');
  }
};

export const listBuses = async (req, res) => {
  try {
    const buses = await Bus.find()
      .populate('busTypeId')
      .populate('assignedDriverId')
      .populate('assignedConductorId')
      .sort({ createdAt: -1 });

    const adapted = buses.map(adaptBusForSafarix);

    return res.status(200).json({
      success: true,
      count: adapted.length,
      data: adapted,
      results: adapted,
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'buses.list');
  }
};

export const listBusTypes = async (req, res) => {
  try {
    const [types, counts] = await Promise.all([
      BusType.find().sort({ totalSeats: 1, typeName: 1 }).lean(),
      Seat.aggregate([{ $group: { _id: '$busTypeId', count: { $sum: 1 } } }]),
    ]);
    const seatCountByType = new Map(counts.map((row) => [String(row._id), row.count]));
    const data = types.map((type) => ({
      id: String(type._id),
      typeName: type.typeName,
      totalSeats: Number(type.totalSeats),
      layoutPattern: type.layoutPattern || '',
      configuredSeats: seatCountByType.get(String(type._id)) || 0,
    }));
    return res.status(200).json({ success: true, count: data.length, data });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'buses.types');
  }
};

export const getBusSeatLayout = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid bus ID.' });
  try {
    const bus = await Bus.findById(req.params.id).populate('busTypeId');
    if (!bus) return res.status(404).json({ success: false, message: 'Bus not found.' });
    const seats = await Seat.find({ busTypeId: bus.busTypeId._id }).sort({ rowIndex: 1, columnIndex: 1, seatNumber: 1 }).lean();
    return res.json({ success: true, data: { busId: String(bus._id), busTypeId: String(bus.busTypeId._id), busNumber: bus.busNumber, busType: bus.busTypeId.typeName, totalSeats: bus.busTypeId.totalSeats, seats } });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'buses.seat-layout');
  }
};

export const replaceBusSeatLayout = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid bus ID.' });
  const seats = req.body?.seats;
  if (!Array.isArray(seats) || seats.length < 1) return res.status(400).json({ success: false, message: 'Provide at least one configured seat.' });
  try {
    const bus = await Bus.findById(req.params.id).populate('busTypeId');
    if (!bus) return res.status(404).json({ success: false, message: 'Bus not found.' });
    if (seats.length !== Number(bus.busTypeId.totalSeats)) return res.status(400).json({ success: false, message: `Seat layout must contain exactly ${bus.busTypeId.totalSeats} seats for this bus type.` });
    const normalized = seats.map((seat) => ({
      seatNumber: String(seat?.seatNumber || '').trim().toUpperCase(),
      rowIndex: Number(seat?.rowIndex),
      columnIndex: Number(seat?.columnIndex),
      deck: String(seat?.deck || 'LOWER').toUpperCase(),
      seatCategory: String(seat?.seatCategory || 'SEATER').toUpperCase(),
    }));
    if (normalized.some((seat) => !/^[A-Z0-9-]{1,8}$/.test(seat.seatNumber) || !Number.isInteger(seat.rowIndex) || seat.rowIndex < 0 || !Number.isInteger(seat.columnIndex) || seat.columnIndex < 0 || !['LOWER', 'UPPER'].includes(seat.deck) || !['SEATER', 'SLEEP_SINGLE', 'SLEEP_DOUBLE'].includes(seat.seatCategory))) return res.status(400).json({ success: false, message: 'Seats need a unique valid number, non-negative row/column, supported deck and seat category.' });
    if (new Set(normalized.map((seat) => seat.seatNumber)).size !== normalized.length) return res.status(400).json({ success: false, message: 'Seat numbers must be unique.' });
    if (new Set(normalized.map((seat) => `${seat.deck}:${seat.rowIndex}:${seat.columnIndex}`)).size !== normalized.length) return res.status(400).json({ success: false, message: 'Seat positions must be unique within each deck.' });
    const busIds = await Bus.find({ busTypeId: bus.busTypeId._id }).distinct('_id');
    if (await Schedule.exists({ busId: { $in: busIds } })) return res.status(409).json({ success: false, message: 'This bus type is already used by schedules. Its seat layout cannot be changed.' });
    if (await BookingSeat.exists({ scheduleId: { $in: await Schedule.find({ busId: { $in: busIds } }).distinct('_id') } })) return res.status(409).json({ success: false, message: 'Existing seat reservations prevent changing this layout.' });
    await Seat.bulkWrite(normalized.map((seat) => ({
      updateOne: {
        filter: { busTypeId: bus.busTypeId._id, seatNumber: seat.seatNumber },
        update: { $set: seat, $setOnInsert: { busTypeId: bus.busTypeId._id } },
        upsert: true,
      },
    })), { ordered: true });
    await Seat.deleteMany({ busTypeId: bus.busTypeId._id, seatNumber: { $nin: normalized.map((seat) => seat.seatNumber) } });
    const saved = await Seat.find({ busTypeId: bus.busTypeId._id }).sort({ rowIndex: 1, columnIndex: 1, seatNumber: 1 }).lean();
    return res.status(200).json({ success: true, data: { busId: String(bus._id), busTypeId: String(bus.busTypeId._id), totalSeats: saved.length, seats: saved } });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ success: false, message: 'Seat number already exists in this bus type layout.' });
    return sendInternalServerError(req, res, error, 'buses.replace-seat-layout');
  }
};

export const createBus = async (req, res) => {
  try {
    const body = req.body;
    const busNumber = (body.busNumber || body.number || '').trim().toUpperCase();
    const registrationNumber = (body.registrationNumber || body.registration || busNumber).trim().toUpperCase();
    const busName = (body.busName || body.name || `GSRTC ${busNumber}`).trim();
    const typeName = body.busType || body.type || 'AC Seater';
    const rawTotalSeats = body.totalSeats ?? body.seats;
    if (rawTotalSeats !== undefined && (!Number.isInteger(Number(rawTotalSeats)) || Number(rawTotalSeats) < 1 || Number(rawTotalSeats) > 200)) return res.status(400).json({ success: false, message: 'Bus capacity must be a whole number between 1 and 200.' });
    const totalSeats = rawTotalSeats === undefined ? 40 : Number(rawTotalSeats);
    const category = (body.busCategory || body.category || 'INTERCITY').toUpperCase();
    const status = (body.status || 'ACTIVE').toUpperCase();
    const crowd = (body.currentCrowdStatus || body.crowd || 'LOW').toUpperCase();

    if (!busNumber) {
      return res.status(400).json({
        success: false,
        message: 'Bus number is required.',
      });
    }

    // Resolve or create BusType
    let busType = await BusType.findOne({ typeName });
    if (busType && Number(busType.totalSeats) !== totalSeats) return res.status(409).json({ success: false, message: `Bus type ${busType.typeName} already has a capacity of ${busType.totalSeats} seats.` });
    if (!busType) {
      busType = await BusType.create({
        typeName,
        totalSeats,
        layoutPattern: totalSeats > 35 ? '2+2' : '1+2',
        amenities: ['WiFi', 'Charging Point', 'Water Bottle'],
      });
    }

    const bus = await Bus.create({
      busNumber,
      registrationNumber,
      busName,
      busTypeId: busType._id,
      busCategory: ['INTERCITY', 'LOCAL'].includes(category) ? category : 'INTERCITY',
      status: ['ACTIVE', 'INACTIVE', 'MAINTENANCE', 'ON_TRIP'].includes(status) ? status : 'ACTIVE',
      currentCrowdStatus: ['LOW', 'MEDIUM', 'HIGH', 'FULL'].includes(crowd) ? crowd : 'LOW',
    });

    const populated = await Bus.findById(bus._id).populate('busTypeId');

    return res.status(201).json({
      success: true,
      data: adaptBusForSafarix(populated),
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'buses.create');
  }
};

export const updateBus = async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const bus = await Bus.findById(id);
    if (!bus) {
      return res.status(404).json({
        success: false,
        message: 'Bus not found.',
      });
    }

    if (body.number || body.busNumber) bus.busNumber = (body.number || body.busNumber).trim().toUpperCase();
    if (body.registration || body.registrationNumber) {
      bus.registrationNumber = (body.registration || body.registrationNumber).trim().toUpperCase();
    }
    if (body.name || body.busName) bus.busName = (body.name || body.busName).trim();
    if (body.status) {
      const s = body.status.toUpperCase();
      bus.status = ['ACTIVE', 'INACTIVE', 'MAINTENANCE', 'ON_TRIP'].includes(s) ? s : 'ACTIVE';
    }
    if (body.crowd || body.currentCrowdStatus) {
      const c = (body.crowd || body.currentCrowdStatus).toUpperCase();
      bus.currentCrowdStatus = ['LOW', 'MEDIUM', 'HIGH', 'FULL'].includes(c) ? c : 'LOW';
    }

    if (body.category || body.busCategory) {
      const category = String(body.category || body.busCategory).toUpperCase();
      if (!['INTERCITY', 'LOCAL'].includes(category)) {
        return res.status(400).json({ success: false, message: 'Bus category must be INTERCITY or LOCAL.' });
      }
      bus.busCategory = category;
    }
    if (body.assignedDriverId !== undefined) bus.assignedDriverId = body.assignedDriverId || null;
    if (body.assignedConductorId !== undefined) bus.assignedConductorId = body.assignedConductorId || null;

    if (body.type || body.busType) {
      const typeName = body.type || body.busType;
      let busType = await BusType.findOne({ typeName });
      if (busType && busType._id.toString() !== bus.busTypeId.toString() && await Schedule.exists({ busId: bus._id })) return res.status(409).json({ success: false, message: 'Bus type cannot change after schedules have been assigned.' });
      if (!busType) {
        const rawSeats = body.totalSeats ?? body.seats;
        if (rawSeats !== undefined && (!Number.isInteger(Number(rawSeats)) || Number(rawSeats) < 1 || Number(rawSeats) > 200)) return res.status(400).json({ success: false, message: 'Bus capacity must be a whole number between 1 and 200.' });
        const totalSeats = rawSeats === undefined ? 40 : Number(rawSeats);
        busType = await BusType.create({
          typeName,
          totalSeats,
        });
      }
      bus.busTypeId = busType._id;
    }

    await bus.save();
    const updated = await Bus.findById(bus._id).populate('busTypeId');

    return res.status(200).json({
      success: true,
      data: adaptBusForSafarix(updated),
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'buses.update');
  }
};

export const deleteBus = async (req, res) => {
  try {
    const { id } = req.params;
    const hasSchedules = await Schedule.exists({ busId: id });
    const hasBookings = await Booking.exists({ busId: id });
    if (hasSchedules || hasBookings) {
      return res.status(409).json({ success: false, message: 'Bus is referenced by schedules or bookings and cannot be deleted.' });
    }
    const deleted = await Bus.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: 'Bus not found.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Bus deleted successfully.',
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'buses.delete');
  }
};
