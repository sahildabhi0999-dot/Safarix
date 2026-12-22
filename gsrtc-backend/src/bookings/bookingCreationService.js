import { createHash, randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { MongoConfigurationError, resolveMongoConfig } from '../config/dbConfig.js';
import { calculateBookingPrice } from './bookingPricing.js';

const HOLD_MINUTES = 15;
const fail = (status, code, message) => Object.assign(new Error(message), { status, code });
const normalizedPassenger = (passenger, seatNumber) => ({
  seatNumber,
  fullName: passenger.fullName.trim(),
  age: Number(passenger.age),
  gender: passenger.gender,
  mobile: String(passenger.mobile).trim(),
  email: String(passenger.email).trim().toLowerCase(),
});

export function isLocalDemoBookingEnabled(env = process.env, connection = mongoose.connection) {
  const environment = typeof env.NODE_ENV === 'string' ? env.NODE_ENV.trim().toLowerCase() : '';
  if (!['development', 'test'].includes(environment)
    || env.LOCAL_DEMO_BOOKINGS_ENABLED !== 'true'
    || env.ALLOW_SHARED_ATLAS_DEMO_WRITES !== 'true') return false;
  let config;
  try {
    config = resolveMongoConfig(env);
  } catch (error) {
    if (error instanceof MongoConfigurationError) return false;
    throw error;
  }
  const host = String(connection?.host || '').toLowerCase();
  return config.mode === 'ATLAS'
    && connection?.readyState === 1
    && host.length > 0
    && host !== 'localhost'
    && !host.endsWith('.localhost')
    && host !== '::1'
    && !/^127(?:\.\d{1,3}){3}$/.test(host)
    && connection.name === config.databaseName
    && ['development', 'test'].includes(environment);
}

export function localDemoPnr(userId, requestId) {
  const digest = createHash('sha256').update(`${String(userId)}:${requestId}`).digest('hex').slice(0, 32).toUpperCase();
  return `GS${digest}`;
}

function validateInput({ scheduleId, seats, requestId, localDemo, demoPayment }) {
  if (!mongoose.Types.ObjectId.isValid(scheduleId)) throw fail(400, 'INVALID_SCHEDULE_ID', 'A valid schedule ID is required.');
  if (!Array.isArray(seats) || seats.length < 1 || seats.length > 6) throw fail(400, 'INVALID_SEAT_COUNT', 'Choose between one and six seats.');
  const labels = seats.map((seat) => typeof seat?.seatNumber === 'string' ? seat.seatNumber.trim().toUpperCase() : '');
  if (labels.some((label) => !/^[A-Z0-9-]{1,8}$/.test(label)) || new Set(labels).size !== labels.length) throw fail(400, 'INVALID_SEAT_NUMBERS', 'Seat numbers must be valid and unique.');
  for (const passenger of seats) {
    if (typeof passenger.fullName !== 'string' || passenger.fullName.trim().length < 2 || passenger.fullName.trim().length > 100 || !Number.isInteger(Number(passenger.age)) || Number(passenger.age) < 1 || Number(passenger.age) > 120 || !['Male', 'Female', 'Other'].includes(passenger.gender) || !/^[6-9]\d{9}$/.test(String(passenger.mobile || '').trim()) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(passenger.email || '').trim())) throw fail(400, 'INVALID_PASSENGER', 'Each seat requires valid passenger name, age, gender, mobile and email details.');
  }
  if (localDemo && (typeof requestId !== 'string' || !/^[A-Za-z0-9_-]{16,128}$/.test(requestId))) throw fail(400, 'INVALID_IDEMPOTENCY_KEY', 'A valid local-demo request key is required.');
  if (localDemo && demoPayment) throw fail(400, 'INVALID_BOOKING_MODE', 'Choose one demo booking mode.');
  return { labels, passengers: seats.map((passenger, index) => normalizedPassenger(passenger, labels[index])) };
}

function isDuplicatePnr(error) {
  return error?.code === 11000 && (error?.keyPattern?.pnr || error?.message?.includes('pnr_1'));
}

export function createBookingCreationService(options) {
  const store = options.store;
  const clock = options.clock || (() => new Date());
  const createPnr = options.createPnr || (() => `GS${randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()}`);
  const localDemoAllowed = options.localDemoAllowed || (() => isLocalDemoBookingEnabled());
  const demoPaymentAllowed = options.demoPaymentAllowed || (() => false);
  if (!store) throw new TypeError('A booking store is required.');

  const resolveIdempotentReplay = async ({ userId, pnr, scheduleId, labels, passengers, now }) => {
    const existing = await store.getBookingByPnr(pnr, userId);
    if (!existing) return null;
    if (existing.status === 'PENDING' && existing.holdExpiresAt && new Date(existing.holdExpiresAt) <= now) {
      await store.expireBooking(existing._id, now);
      existing.status = 'EXPIRED';
    }
    if (existing.status === 'EXPIRED') throw fail(409, 'BOOKING_HOLD_EXPIRED', 'This unpaid seat hold expired. Start a new booking to check availability again.');

    let children;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      children = await store.getBookingChildren(existing._id);
      if (children.passengers.length === labels.length && children.seats.length === labels.length) break;
      if (attempt < 9) await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const savedPassengers = [...(children.passengers || [])].sort((a, b) => a.seatNumber.localeCompare(b.seatNumber));
    const expectedPassengers = [...passengers].sort((a, b) => a.seatNumber.localeCompare(b.seatNumber));
    const sameRequest = String(existing.scheduleId) === String(scheduleId)
      && JSON.stringify([...(existing.seats || [])].sort()) === JSON.stringify([...labels].sort())
      && JSON.stringify(savedPassengers.map(normalizedSavedPassenger)) === JSON.stringify(expectedPassengers);
    if (!sameRequest) throw fail(409, 'IDEMPOTENCY_KEY_REUSED', 'This local-demo request key was already used for different booking details.');
    if (savedPassengers.length !== labels.length || (children.seats || []).length !== labels.length) throw fail(409, 'BOOKING_REQUEST_IN_PROGRESS', 'This booking request is still being saved. Retry the same request shortly.');
    return { booking: existing, passengers: children.passengers, seatRows: children.seats, schedule: await store.getSchedule(scheduleId), replayed: true };
  };

  async function create({ userId, scheduleId, seats, localDemo = false, demoPayment = false, requestId }) {
    if (localDemo && !localDemoAllowed()) throw fail(404, 'LOCAL_DEMO_DISABLED', 'Local-demo bookings are not enabled for this environment and database.');
    if (demoPayment && !demoPaymentAllowed()) throw fail(404, 'DEMO_PAYMENT_DISABLED', 'Demo payments are not enabled for this environment and database.');
    const { labels, passengers } = validateInput({ scheduleId, seats, requestId, localDemo, demoPayment });
    const now = clock();
    const pnr = localDemo ? localDemoPnr(userId, requestId) : createPnr();

    if (localDemo) {
      const replay = await resolveIdempotentReplay({ userId, pnr, scheduleId, labels, passengers, now });
      if (replay) return replay;
    }

    const schedule = await store.getSchedule(scheduleId);
    if (!schedule || !schedule.busId || !schedule.routeId) throw fail(404, 'SCHEDULE_NOT_FOUND', 'Schedule not found.');
    if (schedule.busId.status !== 'ACTIVE' || schedule.routeId.status !== 'ACTIVE') throw fail(409, 'SCHEDULE_INACTIVE', 'This bus or route is not active for passenger booking.');
    const today = now.toISOString().slice(0, 10);
    if (!isDate(schedule.travelDate) || schedule.travelDate < today || !['SCHEDULED', 'DELAYED'].includes(schedule.status)) throw fail(409, 'SCHEDULE_CLOSED', 'This schedule is not open for booking.');
    const price = calculateBookingPrice(schedule.baseFare, labels.length);
    if (!price) throw fail(409, 'FARE_NOT_CONFIGURED', 'Fare is not configured for this schedule.');
    const departure = new Date(`${schedule.travelDate}T${schedule.departureTime}:00`);
    if (Number.isNaN(departure.getTime()) || departure <= now) throw fail(409, 'DEPARTURE_UNAVAILABLE', 'This departure is no longer available for booking.');

    const { layout, occupiedSeats } = await store.getAvailability(schedule, now);
    if (!layout.length) throw fail(409, 'SEAT_LAYOUT_NOT_CONFIGURED', 'Seat layout is not configured for this bus.');
    if (labels.some((label) => !layout.some((seat) => String(seat.seatNumber).toUpperCase() === label))) throw fail(400, 'SEAT_NOT_IN_LAYOUT', 'One or more selected seats are not part of this bus layout.');
    if (labels.some((label) => occupiedSeats.has(label))) throw fail(409, 'SEAT_UNAVAILABLE', 'One or more selected seats are no longer available. Refresh the seat map.');
    if (layout.filter((seat) => !occupiedSeats.has(String(seat.seatNumber).toUpperCase())).length < labels.length) throw fail(409, 'INSUFFICIENT_SEATS', 'There are not enough seats available.');

    const holdExpiresAt = new Date(now.getTime() + HOLD_MINUTES * 60 * 1000);
    let booking;
    try {
      booking = await store.createBooking({
        pnr, userId, scheduleId: schedule._id, busId: schedule.busId._id, routeId: schedule.routeId._id,
        boardingPoint: schedule.routeId.source, destination: schedule.routeId.destination,
        journeyDate: schedule.travelDate, departureTime: schedule.departureTime,
        totalAmount: price.totalAmount, status: 'PENDING', holdExpiresAt,
        seats: labels, bookingMode: localDemo ? 'LOCAL_DEMO' : demoPayment ? 'DEMO_PAYMENT' : 'ONLINE_PAYMENT',
      });
      const passengerRows = await store.createPassengers(passengers.map((passenger) => ({ ...passenger, bookingId: booking._id })));
      const seatRows = [];
      for (let index = 0; index < labels.length; index += 1) {
        seatRows.push(await store.reserveSeat({
          bookingId: booking._id, scheduleId: schedule._id, seatNumber: labels[index],
          passengerId: passengerRows[index]._id, status: 'HELD', holdExpiresAt,
        }, now));
      }
      return { booking, passengers: passengerRows, seatRows, schedule, replayed: false };
    } catch (error) {
      if (booking?._id) await store.rollbackBooking(booking._id, userId);
      if (localDemo && isDuplicatePnr(error)) {
        const replay = await resolveIdempotentReplay({ userId, pnr, scheduleId, labels, passengers, now });
        if (replay) return replay;
        throw fail(409, 'BOOKING_REQUEST_IN_PROGRESS', 'This booking request is still being saved. Retry the same request shortly.');
      }
      if (error?.code === 11000 && (error?.keyPattern?.scheduleId && error?.keyPattern?.seatNumber || error?.message?.includes('scheduleId_1_seatNumber_1'))) throw fail(409, 'SEAT_UNAVAILABLE', 'One or more selected seats were just reserved. Refresh the seat map.');
      throw error;
    }
  }

  return { create };
}

function normalizedSavedPassenger(passenger) {
  return {
    seatNumber: String(passenger.seatNumber || '').toUpperCase(), fullName: String(passenger.fullName || '').trim(),
    age: Number(passenger.age), gender: passenger.gender, mobile: String(passenger.mobile || '').trim(),
    email: String(passenger.email || '').trim().toLowerCase(),
  };
}

function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
