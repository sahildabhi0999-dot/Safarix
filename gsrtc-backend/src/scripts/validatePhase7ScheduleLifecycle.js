import dotenv from 'dotenv';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';

dotenv.config();
process.env.NODE_ENV = 'test';
process.env.DEMO_REVIEW_MODE = 'true';
if (!(process.env.USE_LOCAL_DB === 'true' || process.env.MONGODB_TARGET === 'local')) throw new Error('Phase 7 requires explicit local MongoDB mode.');
const { connectDB } = await import('../config/db.js');
const { generateToken } = await import('../middleware/auth.js');
const { default: app } = await import('../server.js');
const { Booking, BookingPassenger, BookingSeat, Bus, BusType, Route, Schedule, Seat, User } = await import('../models/index.js');

const baseUrl = 'http://127.0.0.1:5000/api/v1';
const marker = `P7_${Date.now()}_${randomUUID().slice(0, 8)}`;
const travelDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
const owned = { users: [], types: [], buses: [], routes: [], schedules: [], bookings: [], passengers: [], seatRows: [] };
const checks = [];
let server;
let ownsServer = false;
const assert = (name, condition) => { checks.push({ name, passed: Boolean(condition) }); if (!condition) throw new Error(`Failed: ${name}`); };
const portInUse = () => new Promise((resolve) => {
  const probe = createServer();
  probe.once('error', (error) => resolve(error.code === 'EADDRINUSE'));
  probe.once('listening', () => probe.close(() => resolve(false)));
  probe.listen(5000, '127.0.0.1');
});
const request = async (path, { method = 'GET', token, body } = {}) => {
  const response = await fetch(`${baseUrl}${path}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: response.status, body: await response.json().catch(() => null) };
};
const keep = (kind, row) => { owned[kind].push(row._id); return row; };

try {
  await connectDB();
  if (await portInUse()) {
    const health = await request('/health');
    assert('existing API is connected to local gsrtc_tracker', health.body?.connected && health.body?.databaseMode === 'LOCAL' && health.body?.database === 'gsrtc_tracker');
  } else {
    server = app.listen(5000, '127.0.0.1'); ownsServer = true;
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    const health = await request('/health');
    assert('test API is connected to local gsrtc_tracker', health.body?.connected && health.body?.databaseMode === 'LOCAL' && health.body?.database === 'gsrtc_tracker');
  }

  const hash = await bcrypt.hash(`Temporary-${randomUUID()}-P7`, 8);
  const admin = keep('users', await User.create({ email: `${marker.toLowerCase()}.admin@test.invalid`, mobile: `6${Date.now().toString().slice(-9)}`, passwordHash: hash, role: 'ADMIN' }));
  const passenger = keep('users', await User.create({ email: `${marker.toLowerCase()}.pass@test.invalid`, mobile: `7${Date.now().toString().slice(-9)}`, passwordHash: hash, role: 'USER' }));
  const second = keep('users', await User.create({ email: `${marker.toLowerCase()}.second@test.invalid`, mobile: `8${Date.now().toString().slice(-9)}`, passwordHash: hash, role: 'USER' }));
  const adminToken = generateToken({ id: String(admin._id), email: admin.email, role: 'ADMIN' });
  const passengerToken = generateToken({ id: String(passenger._id), email: passenger.email, role: 'USER' });
  const secondToken = generateToken({ id: String(second._id), email: second.email, role: 'USER' });
  const type = keep('types', await BusType.create({ typeName: `${marker} type`, totalSeats: 2, layoutPattern: '1+2' }));
  const bus = keep('buses', await Bus.create({ busNumber: `${marker}BUS`, registrationNumber: `${marker}REG`, busName: `${marker} Coach`, busTypeId: type._id, busCategory: 'INTERCITY' }));
  const route = keep('routes', await Route.create({ routeCode: marker, routeName: `${marker} Route`, source: `${marker} Origin`, destination: `${marker} Destination`, distanceKm: 20, durationMinutes: 60, routeCategory: 'INTERCITY', status: 'ACTIVE' }));

  assert('seat-layout read rejects anonymous and passenger access', (await request(`/admin/buses/${bus._id}/seats`)).status === 401 && (await request(`/admin/buses/${bus._id}/seats`, { token: passengerToken })).status === 403);
  const duplicateLayout = await request(`/admin/buses/${bus._id}/seats`, { method: 'PUT', token: adminToken, body: { seats: [{ seatNumber: '1A', rowIndex: 0, columnIndex: 0 }, { seatNumber: '1A', rowIndex: 0, columnIndex: 1 }] } });
  assert('Admin rejects duplicate seat identifiers', duplicateLayout.status === 400);
  assert('Admin rejects an incomplete layout', (await request(`/admin/buses/${bus._id}/seats`, { method: 'PUT', token: adminToken, body: { seats: [{ seatNumber: '1A', rowIndex: 0, columnIndex: 0 }] } })).status === 400);
  const layout = await request(`/admin/buses/${bus._id}/seats`, { method: 'PUT', token: adminToken, body: { seats: [{ seatNumber: '1A', rowIndex: 0, columnIndex: 0 }, { seatNumber: '1B', rowIndex: 0, columnIndex: 1 }] } });
  assert('Admin saves a valid layout with exact configured capacity', layout.status === 200 && layout.body.data.totalSeats === 2);
  const savedLayout = await Seat.find({ busTypeId: type._id }).lean();
  owned.seatRows.push(...savedLayout.map((row) => row._id));
  assert('schedule create rejects invalid dates and missing fare', (await request('/admin/schedules', { method: 'POST', token: adminToken, body: { busId: String(bus._id), routeId: String(route._id), date: 'not-a-date', departure: '08:00', arrival: '09:00', fare: 25 } })).status === 400 && (await request('/admin/schedules', { method: 'POST', token: adminToken, body: { busId: String(bus._id), routeId: String(route._id), date: travelDate, departure: '08:00', arrival: '09:00', fare: 0 } })).status === 400);
  const scheduleResult = await request('/admin/schedules', { method: 'POST', token: adminToken, body: { busId: String(bus._id), routeId: String(route._id), date: travelDate, departure: '23:59', arrival: '00:59', fare: 75, totalSeats: 999, availableSeats: 999 } });
  assert('schedule capacity comes from bus type layout', scheduleResult.status === 201 && scheduleResult.body.data.totalSeats === 2 && scheduleResult.body.data.availableSeats === 2);
  const schedule = keep('schedules', await Schedule.findById(scheduleResult.body.data.id));

  const unauth = await request('/bookings', { method: 'POST', body: {} });
  assert('booking route rejects anonymous access', unauth.status === 401);
  const passengerData = (seatNumber, suffix) => ({ seatNumber, fullName: `${marker} ${suffix}`, age: 30, gender: 'Other', mobile: '9876543210', email: `${suffix.toLowerCase()}@test.invalid` });
  const availabilityBefore = await request(`/bookings/schedules/${schedule._id}/availability`);
  assert('seat availability starts with all configured seats', availabilityBefore.status === 200 && availabilityBefore.body.data.availableSeats === 2);
  const firstHold = await request('/bookings', { method: 'POST', token: passengerToken, body: { scheduleId: String(schedule._id), seats: [passengerData('1A', 'first')] } });
  const holdId = firstHold.body?.data?.id;
  if (holdId) owned.bookings.push(holdId);
  assert('booking creates a pending unpaid hold at schedule fare', firstHold.status === 201 && firstHold.body.data.status === 'PENDING' && firstHold.body.data.paymentStatus === 'UNPAID' && firstHold.body.data.totalAmount === 75);
  const bookingCountBeforeInvalid = await Booking.countDocuments({ userId: passenger._id, scheduleId: schedule._id });
  const duplicatePassengerSeats = await request('/bookings', { method: 'POST', token: passengerToken, body: { scheduleId: String(schedule._id), seats: [passengerData('1B', 'duplicate-a'), passengerData('1B', 'duplicate-b')] } });
  assert('invalid multi-seat request creates no booking, passenger or seat rows', duplicatePassengerSeats.status === 400 && await Booking.countDocuments({ userId: passenger._id, scheduleId: schedule._id }) === bookingCountBeforeInvalid && !(await BookingSeat.exists({ scheduleId: schedule._id, seatNumber: '1B' })));
  const availabilityAfter = await request(`/bookings/schedules/${schedule._id}/availability`);
  assert('availability decreases immediately after the hold', availabilityAfter.body?.data?.availableSeats === 1 && availabilityAfter.body.data.seats.find((seat) => seat.seatNumber === '1A')?.available === false);
  const concurrent = await Promise.all([
    request('/bookings', { method: 'POST', token: passengerToken, body: { scheduleId: String(schedule._id), seats: [passengerData('1B', 'race-a')] } }),
    request('/bookings', { method: 'POST', token: secondToken, body: { scheduleId: String(schedule._id), seats: [passengerData('1B', 'race-b')] } }),
  ]);
  concurrent.forEach((response) => { if (response.body?.data?.id) owned.bookings.push(response.body.data.id); });
  assert('two simultaneous requests cannot hold the same schedule seat', concurrent.filter((response) => response.status === 201).length === 1 && concurrent.filter((response) => response.status === 409).length === 1);
  assert('passenger booking detail enforces owner identity', (await request(`/bookings/${holdId}`, { token: secondToken })).status === 404 && (await request(`/bookings/${holdId}`, { token: passengerToken })).status === 200);
  const heldRow = await BookingSeat.findOne({ bookingId: holdId, seatNumber: '1A' });
  if (heldRow) await BookingSeat.updateOne({ _id: heldRow._id }, { $set: { holdExpiresAt: new Date(Date.now() - 1000) } });
  await Booking.updateOne({ _id: holdId }, { $set: { holdExpiresAt: new Date(Date.now() - 1000) } });
  const myBookings = await request('/bookings/mine', { token: passengerToken });
  assert('expired pending hold is persisted as EXPIRED and remains unpaid', myBookings.status === 200 && myBookings.body.data.find((row) => row.id === holdId)?.status === 'EXPIRED' && myBookings.body.data.find((row) => row.id === holdId)?.paymentStatus === 'UNPAID');
  const availabilityAfterExpiry = await request(`/bookings/schedules/${schedule._id}/availability`);
  assert('expired hold releases its seat without waiting for TTL deletion', availabilityAfterExpiry.body?.data?.seats.find((seat) => seat.seatNumber === '1A')?.available === true);
  const adminView = await request(`/admin/bookings?search=${encodeURIComponent(firstHold.body.data.pnr)}`, { token: adminToken });
  assert('Admin sees expired pending booking and unpaid status accurately', adminView.status === 200 && adminView.body.data.some((row) => String(row._id) === holdId && row.status === 'EXPIRED' && row.paymentStatus === 'UNPAID'));
  assert('seat layout remains immutable after schedule creation', (await request(`/admin/buses/${bus._id}/seats`, { method: 'PUT', token: adminToken, body: { seats: [{ seatNumber: '1A', rowIndex: 0, columnIndex: 0 }, { seatNumber: '1C', rowIndex: 0, columnIndex: 1 }] } })).status === 409);
} catch (error) {
  console.error(`[Phase 7 validation failed] ${error.message}`);
  process.exitCode = 1;
} finally {
  try {
    const testBookings = owned.schedules.length && owned.users.length
      ? await Booking.find({ scheduleId: { $in: owned.schedules }, userId: { $in: owned.users } }).select('_id').lean()
      : [];
    const testBookingIds = [...new Set([...owned.bookings, ...testBookings.map((row) => row._id)].map(String))];
    if (testBookingIds.length) {
      await BookingSeat.deleteMany({ bookingId: { $in: testBookingIds } });
      await BookingPassenger.deleteMany({ bookingId: { $in: testBookingIds } });
      await Booking.deleteMany({ _id: { $in: testBookingIds } });
    }
    if (owned.schedules.length) await Schedule.deleteMany({ _id: { $in: owned.schedules } });
    if (owned.types.length) await Seat.deleteMany({ busTypeId: { $in: owned.types } });
    if (owned.buses.length) await Bus.deleteMany({ _id: { $in: owned.buses } });
    if (owned.routes.length) await Route.deleteMany({ _id: { $in: owned.routes } });
    if (owned.types.length) await BusType.deleteMany({ _id: { $in: owned.types } });
    if (owned.users.length) await User.deleteMany({ _id: { $in: owned.users } });
    console.log('Phase 7 cleanup removed only records tracked by generated IDs.');
  } catch { console.error('Phase 7 exact-ID cleanup failed; review only the generated P7 records.'); process.exitCode = 1; }
  if (ownsServer && server) await new Promise((resolve) => server.close(resolve));
  if (mongoose.connection.readyState) await mongoose.disconnect();
}
if (!process.exitCode) {
  console.log(`Phase 7 real local API/database checks passed: ${checks.filter((item) => item.passed).length}/${checks.length}`);
  checks.forEach((item) => console.log(`PASS ${item.name}`));
}
