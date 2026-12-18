import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { resolveMongoConfig } from '../config/dbConfig.js';
import { Booking, BookingPassenger, BookingSeat, Bus, BusType, Payment, PaymentAttempt, PassengerProfile, Route, Schedule, Seat, Ticket, User } from '../models/index.js';
import { isDemoPaymentEnabled } from '../payments/demoPaymentService.js';

const mode = process.argv[2];
const config = resolveMongoConfig(process.env);
assert.equal(config.mode, 'LOCAL_SCRATCH');
assert.match(config.databaseName, /^gsrtc_scratch_[a-f0-9]{32}$/);
assert.notEqual(config.databaseName, 'gsrtc_tracker');
const suffix = config.databaseName.slice('gsrtc_scratch_'.length);
const apiBase = process.env.DEMO_JOURNEY_API_BASE || 'http://127.0.0.1:5000/api/v1';
const passengerEmail = `college-review-${suffix}@example.test`;
const adminEmail = `college-admin-${suffix}@example.test`;
const passengerPassword = `DemoReview-${suffix.slice(0, 8)}!A9`;
const adminPassword = `AdminReview-${suffix.slice(0, 8)}!B9`;
const numericSuffix = [...suffix].map((char) => (Number.parseInt(char, 16) % 10).toString()).join('');
const passengerMobile = `9${numericSuffix.slice(0, 9)}`;
const busNumber = `DM${suffix.slice(0, 6).toUpperCase()}`;
const registrationNumber = `DREV-${suffix.slice(0, 8).toUpperCase()}`;
const routeCode = `DREV${suffix.slice(0, 8).toUpperCase()}`;
const typeName = `Demo review ${suffix.slice(0, 8)}`;
const created = { passengerId: null, adminId: null, busTypeId: null, busId: null, routeId: null, scheduleId: null, seatIds: [] };
let connected = false;
let failure = null;

const call = async (path, { token, method = 'GET', body } = {}) => {
  const response = await fetch(`${apiBase}${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`HTTP ${response.status} ${method} ${path}: ${data?.code || data?.message || 'request failed'}`);
  return { response, data };
};

const cleanupOwnedRecords = async () => {
  const passenger = created.passengerId ? await User.findById(created.passengerId).select('_id').lean() : await User.findOne({ email: passengerEmail, role: 'USER' }).select('_id').lean();
  const admin = created.adminId ? await User.findById(created.adminId).select('_id').lean() : await User.findOne({ email: adminEmail, role: 'ADMIN' }).select('_id').lean();
  const busType = created.busTypeId ? null : await BusType.findOne({ typeName }).select('_id').lean();
  if (!created.busTypeId && busType) created.busTypeId = busType._id;
  const bus = created.busId ? null : await Bus.findOne({ busNumber, registrationNumber }).select('_id').lean();
  if (!created.busId && bus) created.busId = bus._id;
  const route = created.routeId ? null : await Route.findOne({ routeCode }).select('_id').lean();
  if (!created.routeId && route) created.routeId = route._id;
  const schedule = created.scheduleId ? null : await Schedule.findOne({ busId: created.busId, routeId: created.routeId }).select('_id').lean();
  if (!created.scheduleId && schedule) created.scheduleId = schedule._id;
  if (!created.seatIds.length && created.busTypeId) created.seatIds = (await Seat.find({ busTypeId: created.busTypeId }).select('_id').lean()).map((row) => row._id);
  const bookings = passenger ? await Booking.find({ userId: passenger._id }).select('_id').lean() : [];
  const bookingIds = bookings.map((row) => row._id);
  const [payments, attempts, tickets, bookingSeats, bookingPassengers] = await Promise.all([
    Payment.find({ bookingId: { $in: bookingIds } }).select('_id').lean(),
    PaymentAttempt.find({ bookingId: { $in: bookingIds } }).select('_id').lean(),
    Ticket.find({ bookingId: { $in: bookingIds } }).select('_id').lean(),
    BookingSeat.find({ bookingId: { $in: bookingIds } }).select('_id').lean(),
    BookingPassenger.find({ bookingId: { $in: bookingIds } }).select('_id').lean(),
  ]);
  await Promise.all([
    Payment.deleteMany({ _id: { $in: payments.map((row) => row._id) } }),
    PaymentAttempt.deleteMany({ _id: { $in: attempts.map((row) => row._id) } }),
    Ticket.deleteMany({ _id: { $in: tickets.map((row) => row._id) } }),
    BookingSeat.deleteMany({ _id: { $in: bookingSeats.map((row) => row._id) } }),
    BookingPassenger.deleteMany({ _id: { $in: bookingPassengers.map((row) => row._id) } }),
    Booking.deleteMany({ _id: { $in: bookingIds } }),
    ...(passenger ? [PassengerProfile.deleteMany({ userId: passenger._id }), User.deleteOne({ _id: passenger._id })] : []),
    ...(admin ? [User.deleteOne({ _id: admin._id })] : []),
    ...(created.scheduleId ? [Schedule.deleteOne({ _id: created.scheduleId })] : []),
    ...(created.seatIds.length ? [Seat.deleteMany({ _id: { $in: created.seatIds } })] : []),
    ...(created.busId ? [Bus.deleteOne({ _id: created.busId })] : []),
    ...(created.routeId ? [Route.deleteOne({ _id: created.routeId })] : []),
    ...(created.busTypeId ? [BusType.deleteOne({ _id: created.busTypeId })] : []),
  ]);
  const remaining = await Promise.all([
    Booking.countDocuments({ _id: { $in: bookingIds } }),
    Payment.countDocuments({ bookingId: { $in: bookingIds } }),
    PaymentAttempt.countDocuments({ bookingId: { $in: bookingIds } }),
    Ticket.countDocuments({ bookingId: { $in: bookingIds } }),
    BookingSeat.countDocuments({ bookingId: { $in: bookingIds } }),
    BookingPassenger.countDocuments({ bookingId: { $in: bookingIds } }),
    User.countDocuments({ email: { $in: [passengerEmail, adminEmail] } }),
    PassengerProfile.countDocuments({ userId: passenger?._id || new mongoose.Types.ObjectId() }),
    ...(created.scheduleId ? [Schedule.countDocuments({ _id: created.scheduleId })] : []),
    ...(created.seatIds.length ? [Seat.countDocuments({ _id: { $in: created.seatIds } })] : []),
    ...(created.busId ? [Bus.countDocuments({ _id: created.busId })] : []),
    ...(created.routeId ? [Route.countDocuments({ _id: created.routeId })] : []),
    ...(created.busTypeId ? [BusType.countDocuments({ _id: created.busTypeId })] : []),
  ]);
  assert.ok(remaining.every((count) => count === 0), 'one or more test-owned Mongo records remain after cleanup');
  return { bookingCount: bookingIds.length, paymentCount: payments.length, ticketCount: tickets.length };
};

try {
  await mongoose.connect(config.uri, { dbName: config.databaseName, directConnection: true, autoIndex: true, serverSelectionTimeoutMS: 5000 });
  connected = true;
  const connection = mongoose.connection;
  assert.equal(connection.host, '127.0.0.1');
  assert.equal(Number(connection.port), 27017);
  assert.equal(connection.name, config.databaseName);
  assert.equal(connection.client?.options?.directConnection, true);
  assert.equal(isDemoPaymentEnabled(process.env, connection), true);

  if (mode === 'cleanup-owned') {
    const counts = await cleanupOwnedRecords();
    console.log(`CLEANUP VERIFIED: removed only this run's ${counts.bookingCount} booking, ${counts.paymentCount} payment, and ${counts.ticketCount} ticket plus exact generated fixture/identity records; scratch DB and indexes retained.`);
  } else if (mode === 'seed') {
    assert.equal(await User.exists({ email: passengerEmail }), null);
    assert.equal(await User.exists({ email: adminEmail }), null);
    const now = new Date();
    const travelDate = new Date(now.getTime() + 48 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const busType = await BusType.create({ typeName, totalSeats: 4, layoutPattern: '2+2', amenities: ['College demo'] });
    created.busTypeId = busType._id;
    const bus = await Bus.create({ busNumber, registrationNumber, busName: 'College Review Demo Coach', busTypeId: busType._id, busCategory: 'INTERCITY', status: 'ACTIVE' });
    created.busId = bus._id;
    const route = await Route.create({ routeCode, routeName: 'College Review Route', source: 'Demo City', destination: 'Review City', distanceKm: 120, durationMinutes: 150, routeCategory: 'INTERCITY', status: 'ACTIVE' });
    created.routeId = route._id;
    const schedule = await Schedule.create({ busId: bus._id, routeId: route._id, travelDate, departureTime: '18:00', arrivalTime: '20:30', baseFare: 125, totalSeats: 4, availableSeats: 4, status: 'SCHEDULED' });
    created.scheduleId = schedule._id;
    const seatDocs = await Seat.insertMany([
      { busTypeId: busType._id, seatNumber: '1A', rowIndex: 1, columnIndex: 1, deck: 'LOWER', seatCategory: 'SEATER' },
      { busTypeId: busType._id, seatNumber: '1B', rowIndex: 1, columnIndex: 2, deck: 'LOWER', seatCategory: 'SEATER' },
      { busTypeId: busType._id, seatNumber: '2A', rowIndex: 2, columnIndex: 1, deck: 'LOWER', seatCategory: 'SEATER' },
      { busTypeId: busType._id, seatNumber: '2B', rowIndex: 2, columnIndex: 2, deck: 'LOWER', seatCategory: 'SEATER' },
    ]);
    created.seatIds = seatDocs.map((row) => row._id);
    const registration = await call('/auth/register', { method: 'POST', body: { fullName: 'Demo Review Passenger', mobile: passengerMobile, email: passengerEmail, password: passengerPassword, gender: 'Other' } });
    assert.equal(registration.response.status, 201);
    created.passengerId = new mongoose.Types.ObjectId(registration.data.user.id);
    const admin = await User.create({ email: adminEmail, mobile: `8${numericSuffix.slice(0, 9)}`, passwordHash: await bcrypt.hash(adminPassword, 10), role: 'ADMIN', status: 'ACTIVE' });
    created.adminId = admin._id;
    const { data: bookingConfig } = await call('/bookings/config');
    assert.equal(bookingConfig.data.demoPaymentEnabled, true);
    console.log(`SEEDED SCRATCH FIXTURES: ${config.databaseName}; route Demo City to Review City; travelDate=${travelDate}; Passenger/Admin test identities created without printing credentials.`);
  } else if (mode === 'create-http-booking') {
    const route = await Route.findOne({ routeCode }).select('_id').lean();
    assert.ok(route, 'run-owned route fixture must exist');
    const schedule = await Schedule.findOne({ routeId: route._id }).select('travelDate').lean();
    assert.ok(schedule, 'run-owned schedule fixture must exist');
    const login = await call('/auth/login', { method: 'POST', body: { identifier: passengerEmail, password: passengerPassword } });
    const search = await call(`/search/buses?from=${encodeURIComponent('Demo City')}&to=${encodeURIComponent('Review City')}&date=${schedule.travelDate}&passengers=1`);
    const result = search.data.results.find((row) => row.scheduleId);
    assert.ok(result, 'seeded schedule must be visible in Passenger bus search');
    const availability = await call(`/bookings/schedules/${result.scheduleId}/availability`);
    assert.equal(availability.data.data.seats.find((seat) => seat.seatNumber === '1A')?.available, true);
    const quote = await call('/bookings/quote', { method: 'POST', token: login.data.token, body: { scheduleId: result.scheduleId, seatCount: 1 } });
    assert.equal(quote.data.data.totalAmount, 125);
    const booking = await call('/bookings', { method: 'POST', token: login.data.token, body: {
      scheduleId: result.scheduleId,
      seats: [{ seatNumber: '1A', fullName: 'Demo Review Passenger', age: 20, gender: 'Other', mobile: passengerMobile, email: passengerEmail }],
    } });
    assert.equal(booking.response.status, 201);
    assert.equal(booking.data.data.status, 'PENDING');
    assert.equal(booking.data.data.paymentStatus, 'UNPAID');
    assert.equal(booking.data.data.totalAmount, 125);
    const payment = await call(`/payments/bookings/${booking.data.data.id}/demo`, { method: 'POST', token: login.data.token, body: { amount: quote.data.data.totalAmount, currency: 'INR', paymentOption: 'UPI' } });
    assert.equal(payment.data.data.demo, true);
    assert.equal(payment.data.data.paymentMethod, 'DEMO_PAYMENT');
    assert.equal(payment.data.data.paymentStatus, 'DEMO');
    console.log(`PASSENGER HTTP JOURNEY: search HTTP ${search.response.status}; availability HTTP ${availability.response.status}; quote HTTP ${quote.response.status}; POST /bookings HTTP ${booking.response.status}; POST /payments/bookings/${booking.data.data.id}/demo HTTP ${payment.response.status}; booking=${booking.data.data.id}; method=${payment.data.data.paymentMethod}; payment=${payment.data.data.paymentStatus}; ticket=${payment.data.data.ticketReference}.`);
  } else if (mode === 'pay-existing') {
    const passenger = await User.findOne({ email: passengerEmail, role: 'USER' }).select('_id').lean();
    assert.ok(passenger, 'run-owned passenger identity must exist');
    const bookings = await Booking.find({ userId: passenger._id, status: 'PENDING' }).sort({ createdAt: 1 }).lean();
    assert.equal(bookings.length, 1, 'exactly one pending run-owned booking must exist');
    const booking = bookings[0];
    const login = await call('/auth/login', { method: 'POST', body: { identifier: passengerEmail, password: passengerPassword } });
    const payment = await call(`/payments/bookings/${booking._id}/demo`, { method: 'POST', token: login.data.token, body: { amount: booking.totalAmount, currency: 'INR', paymentOption: 'UPI' } });
    assert.equal(payment.data.data.demo, true);
    assert.equal(payment.data.data.paymentMethod, 'DEMO_PAYMENT');
    assert.equal(payment.data.data.paymentStatus, 'DEMO');
    console.log(`DEMO PAYMENT HTTP VERIFIED: POST /payments/bookings/${booking._id}/demo HTTP ${payment.response.status}; method=${payment.data.data.paymentMethod}; status=${payment.data.data.paymentStatus}; ticket=${payment.data.data.ticketReference}; no payment provider called.`);
  } else if (mode === 'verify-cleanup') {
    const passenger = await User.findOne({ email: passengerEmail, role: 'USER' }).select('_id').lean();
    assert.ok(passenger, 'run-owned passenger identity must exist');
    created.passengerId = passenger._id;
    const admin = await User.findOne({ email: adminEmail, role: 'ADMIN' }).select('_id').lean();
    assert.ok(admin, 'run-owned Admin identity must exist');
    created.adminId = admin._id;
    const bookings = await Booking.find({ userId: passenger._id }).sort({ createdAt: 1 }).lean();
    assert.equal(bookings.length, 1, 'Passenger UI should have created exactly one test booking');
    const booking = bookings[0];
    const transactionId = `DEMO_PAYMENT_${booking._id}`;
    const initialPaymentCount = await Payment.countDocuments({ bookingId: booking._id, transactionId, paymentMethod: 'DEMO_PAYMENT' });
    const initialTicketCount = await Ticket.countDocuments({ bookingId: booking._id });
    assert.equal(booking.status, 'CONFIRMED');
    assert.equal(initialPaymentCount, 1);
    assert.equal(initialTicketCount, 1);
    const [payment, ticket, bookingSeats] = await Promise.all([
      Payment.findOne({ bookingId: booking._id, transactionId }).lean(),
      Ticket.findOne({ bookingId: booking._id }).lean(),
      BookingSeat.find({ bookingId: booking._id }).lean(),
    ]);
    assert.equal(payment.paymentMethod, 'DEMO_PAYMENT');
    assert.equal(payment.status, 'DEMO');
    assert.equal(payment.currency, 'INR');
    assert.equal(payment.amount, 125);
    assert.equal(ticket.ticketNumber, `T-${booking.pnr}`);
    assert.equal(bookingSeats.length, booking.seats.length);
    assert.ok(bookingSeats.every((row) => row.status === 'BOOKED' && row.holdExpiresAt === null));

    const passengerLogin = await call('/auth/login', { method: 'POST', body: { identifier: passengerEmail, password: passengerPassword } });
    const adminLogin = await call('/auth/admin/login', { method: 'POST', body: { email: adminEmail, password: adminPassword } });
    const replay = await call(`/payments/bookings/${booking._id}/demo`, { method: 'POST', token: passengerLogin.data.token, body: { amount: booking.totalAmount, currency: 'INR', paymentOption: payment.paymentOption || 'UPI' } });
    assert.equal(replay.response.status, 200);
    assert.equal(replay.data.data.demo, true);
    assert.equal(replay.data.data.ticketReference, ticket.ticketNumber);
    const passengerBooking = await call(`/bookings/${booking._id}`, { token: passengerLogin.data.token });
    assert.equal(passengerBooking.response.status, 200);
    assert.equal(passengerBooking.data.data.paymentStatus, 'DEMO');
    assert.equal(passengerBooking.data.data.paymentMethod, 'DEMO_PAYMENT');
    assert.equal(passengerBooking.data.data.ticketReference, ticket.ticketNumber);
    const adminBookings = await call(`/admin/bookings?search=${encodeURIComponent(booking.pnr)}`, { token: adminLogin.data.token });
    assert.equal(adminBookings.response.status, 200);
    const adminRow = adminBookings.data.data.find((row) => String(row._id) === String(booking._id));
    assert.ok(adminRow);
    assert.equal(adminRow.paymentStatus, 'DEMO');
    assert.equal(adminRow.ticketReference, ticket.ticketNumber);
    const adminPayments = await call(`/admin/payments?search=${encodeURIComponent(transactionId)}`, { token: adminLogin.data.token });
    assert.equal(adminPayments.response.status, 200);
    const adminPayment = adminPayments.data.data.find((row) => row.transactionId === transactionId);
    assert.ok(adminPayment);
    assert.equal(adminPayment.paymentMethod, 'DEMO_PAYMENT');
    assert.equal(adminPayment.status, 'DEMO');
    assert.equal(await Payment.countDocuments({ bookingId: booking._id }), 1);
    assert.equal(await Ticket.countDocuments({ bookingId: booking._id }), 1);
    console.log(`HTTP JOURNEY VERIFIED: POST /bookings HTTP 201; POST /payments/bookings/${booking._id}/demo initial HTTP 200 and retry HTTP ${replay.response.status}; GET /bookings/${booking._id} HTTP ${passengerBooking.response.status}; GET /admin/bookings?search=<PNR> HTTP ${adminBookings.response.status}; GET /admin/payments?search=<transactionId> HTTP ${adminPayments.response.status}; booking=${booking.status}; method=${payment.paymentMethod}; payment=${payment.status}; ticket=${ticket.ticketNumber}; retries kept counts at 1/1.`);
    const counts = await cleanupOwnedRecords();
    console.log(`CLEANUP VERIFIED: removed only this run's ${counts.bookingCount} booking, ${counts.paymentCount} payment, and ${counts.ticketCount} ticket plus linked fixture/identity records; scratch DB and indexes retained.`);
  } else {
    throw new Error('Expected mode cleanup-owned, seed, create-http-booking, pay-existing, or verify-cleanup.');
  }
} catch (error) {
  failure = error;
} finally {
  if (mode === 'seed' && connected && failure) {
    try { await cleanupOwnedRecords(); console.log('CLEANUP VERIFIED after setup failure: removed only seeded records.'); }
    catch (cleanupError) { console.error(`CLEANUP FAILED: ${cleanupError.name || 'Error'}; remaining data is confined to the named scratch database.`); }
  }
  if (connected) await mongoose.disconnect();
}

if (failure) {
  console.error(`FAILED: ${failure.message}`);
  process.exitCode = 1;
}
