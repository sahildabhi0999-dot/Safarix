import dotenv from 'dotenv';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';

dotenv.config();
process.env.NODE_ENV = 'test';
process.env.DEMO_REVIEW_MODE = 'true';
if (!(process.env.USE_LOCAL_DB === 'true' || process.env.MONGODB_TARGET === 'local')) throw new Error('Phase 6 requires explicit local MongoDB mode.');

const { connectDB } = await import('../config/db.js');
const { generateToken } = await import('../middleware/auth.js');
const { default: app } = await import('../server.js');
const { Booking, BookingPassenger, BookingSeat, Bus, BusType, Conductor, Payment, Route, Schedule, Seat, User } = await import('../models/index.js');
const baseUrl = 'http://127.0.0.1:5000/api/v1';
const marker = `P6_${Date.now()}_${randomUUID().slice(0, 8)}`;
const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
const ids = { users: [], busTypes: [], buses: [], routes: [], schedules: [], seats: [], conductors: [], bookings: [] };
const checks = [];
let server;
let ownedServer = false;
const check = (name, condition) => { checks.push({ name, passed: Boolean(condition) }); if (!condition) throw new Error(`Failed: ${name}`); };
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
const remember = (collection, document) => { ids[collection].push(document._id); return document; };

try {
  await connectDB();
  const indexes = await BookingSeat.collection.indexes();
  const uniqueSeatIndex = indexes.find((index) => index.unique && index.key?.scheduleId === 1 && index.key?.seatNumber === 1);
  check('existing unique schedule/seat index is present; no new index required', Boolean(uniqueSeatIndex));

  if (await portInUse()) {
    const health = await request('/health');
    check('existing port 5000 server is connected to LOCAL gsrtc_tracker', health.body?.connected && health.body?.databaseMode === 'LOCAL' && health.body?.database === 'gsrtc_tracker');
  } else {
    server = app.listen(5000, '127.0.0.1'); ownedServer = true;
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    const health = await request('/health');
    check('test server reports LOCAL gsrtc_tracker', health.body?.connected && health.body?.databaseMode === 'LOCAL' && health.body?.database === 'gsrtc_tracker');
  }

  const passwordHash = await bcrypt.hash(`Temporary-${randomUUID()}-P6`, 8);
  const passenger = remember('users', await User.create({ email: `${marker.toLowerCase()}.passenger@test.invalid`, mobile: `6${Date.now().toString().slice(-9)}`, passwordHash, role: 'USER' }));
  const secondPassenger = remember('users', await User.create({ email: `${marker.toLowerCase()}.second@test.invalid`, mobile: `7${Date.now().toString().slice(-9)}`, passwordHash, role: 'USER' }));
  const admin = remember('users', await User.create({ email: `${marker.toLowerCase()}.admin@test.invalid`, mobile: `8${Date.now().toString().slice(-9)}`, passwordHash, role: 'ADMIN' }));
  const conductorUser = remember('users', await User.create({ email: `${marker.toLowerCase()}.conductor@test.invalid`, mobile: `9${Date.now().toString().slice(-9)}`, passwordHash, role: 'CONDUCTOR' }));
  const passengerToken = generateToken({ id: String(passenger._id), email: passenger.email, role: 'USER' });
  const secondToken = generateToken({ id: String(secondPassenger._id), email: secondPassenger.email, role: 'USER' });
  const adminToken = generateToken({ id: String(admin._id), email: admin.email, role: 'ADMIN' });

  const busType = remember('busTypes', await BusType.create({ typeName: `${marker} seats`, totalSeats: 4, layoutPattern: '2+2' }));
  const bus = remember('buses', await Bus.create({ busNumber: `${marker}BUS`, registrationNumber: `${marker}REG`, busName: `${marker} Coach`, busTypeId: busType._id, busCategory: 'INTERCITY' }));
  const route = remember('routes', await Route.create({ routeCode: marker, routeName: `${marker} Route`, source: `${marker} Origin`, destination: `${marker} City`, distanceKm: 100, durationMinutes: 120, routeCategory: 'INTERCITY', status: 'ACTIVE' }));
  const conductor = remember('conductors', await Conductor.create({ userId: conductorUser._id, employeeId: marker, fullName: `${marker} Conductor`, phone: '9876543210', conductorType: 'INTERCITY', assignedBusId: bus._id }));
  const schedule = remember('schedules', await Schedule.create({ busId: bus._id, routeId: route._id, conductorId: conductor._id, travelDate: tomorrow, departureTime: '23:59', arrivalTime: '01:59', baseFare: 125, totalSeats: 4, availableSeats: 4, status: 'SCHEDULED' }));
  for (let index = 0; index < 4; index += 1) ids.seats.push((await Seat.create({ busTypeId: busType._id, seatNumber: `1${'ABCD'[index]}`, rowIndex: 0, columnIndex: index }))._id);

  check('booking creation rejects unauthenticated calls', (await request('/bookings', { method: 'POST', body: {} })).status === 401);
  check('booking creation rejects non-passenger roles', (await request('/bookings', { method: 'POST', token: adminToken, body: {} })).status === 403);
  check('invalid schedule IDs are rejected', (await request('/bookings', { method: 'POST', token: passengerToken, body: { scheduleId: 'bad-id', seats: [] } })).status === 400);
  check('passenger booking detail is role protected', (await request('/bookings/mine')).status === 401);
  const invalidSeat = await request('/bookings', { method: 'POST', token: passengerToken, body: { scheduleId: String(schedule._id), seats: [{ seatNumber: '9Z', fullName: 'Temporary Passenger', age: 30, gender: 'Other', mobile: '9876543210', email: 'temporary@test.invalid' }] } });
  check('seat outside configured bus layout is rejected', invalidSeat.status === 400);

  const seatPayload = (seatNumber, name) => ({ seatNumber, fullName: name, age: 31, gender: 'Other', mobile: '9876543210', email: `${name.toLowerCase().replace(/\s+/g, '.')}@test.invalid` });
  const created = await request('/bookings', { method: 'POST', token: passengerToken, body: { scheduleId: String(schedule._id), totalAmount: 1, passengerId: String(admin._id), seats: [seatPayload('1A', 'Phase Six Passenger')] } });
  const booking = created.body?.data;
  if (booking?.id) ids.bookings.push(booking.id);
  check('authenticated passenger creates pending unpaid booking from schedule fare', created.status === 201 && booking?.status === 'PENDING' && booking?.paymentStatus === 'UNPAID' && booking?.totalAmount === 125 && booking?.seats?.includes('1A'));
  check('server stores contact and passenger fields and creates no payment', Boolean(await BookingPassenger.exists({ bookingId: booking?.id, email: 'phase.six.passenger@test.invalid', mobile: '9876543210' })) && await Payment.countDocuments({ bookingId: booking?.id }) === 0);
  const afterHold = await request(`/bookings/schedules/${schedule._id}/availability`);
  check('availability reflects held seat in the configured layout', afterHold.status === 200 && afterHold.body.data.availableSeats === 3 && afterHold.body.data.seats.find((seat) => seat.seatNumber === '1A')?.available === false);
  const search = await request(`/search/buses?from=${encodeURIComponent(route.source)}&to=${encodeURIComponent(route.destination)}&date=${tomorrow}`);
  check('search results use real schedule, route stops and current seat availability', search.status === 200 && search.body.results.some((row) => row.scheduleId === String(schedule._id) && row.availableSeats === 3 && row.stops?.[0]?.name === route.source));
  const ownBookings = await request('/bookings/mine', { token: passengerToken });
  check('passenger can list own backend bookings', ownBookings.status === 200 && ownBookings.body.data.some((row) => row.id === booking.id));
  const otherBookings = await request('/bookings/mine', { token: secondToken });
  check('another passenger cannot see the owner booking', otherBookings.status === 200 && !otherBookings.body.data.some((row) => row.id === booking.id));
  check('owner can read booking detail', (await request(`/bookings/${booking.id}`, { token: passengerToken })).status === 200);
  check('another passenger cannot read booking detail', (await request(`/bookings/${booking.id}`, { token: secondToken })).status === 404);
  check('invalid booking IDs are rejected', (await request('/bookings/not-an-id', { token: passengerToken })).status === 400);
  check('seat already held by a previous request is rejected', (await request('/bookings', { method: 'POST', token: secondToken, body: { scheduleId: String(schedule._id), seats: [seatPayload('1A', 'Second Passenger')] } })).status === 409);

  const race = await Promise.all([
    request('/bookings', { method: 'POST', token: passengerToken, body: { scheduleId: String(schedule._id), seats: [seatPayload('1B', 'Race One')] } }),
    request('/bookings', { method: 'POST', token: secondToken, body: { scheduleId: String(schedule._id), seats: [seatPayload('1B', 'Race Two')] } }),
  ]);
  race.filter((response) => response.body?.data?.id).forEach((response) => ids.bookings.push(response.body.data.id));
  check('concurrent duplicate seat attempts produce exactly one successful hold', race.filter((response) => response.status === 201).length === 1 && race.filter((response) => response.status === 409).length === 1);
  const scheduleView = await request(`/schedules/${schedule._id}`);
  check('schedule and Admin schedule data report live available-seat count', scheduleView.status === 200 && scheduleView.body.data.availableSeats === 2);

  const expiredBooking = remember('bookings', await Booking.create({ pnr: `${marker}_OLD`, userId: secondPassenger._id, scheduleId: schedule._id, busId: bus._id, routeId: route._id, boardingPoint: route.source, destination: route.destination, journeyDate: tomorrow, departureTime: '23:59', totalAmount: 125, status: 'PENDING', holdExpiresAt: new Date(Date.now() - 60000) }));
  await BookingSeat.create({ bookingId: expiredBooking._id, scheduleId: schedule._id, seatNumber: '1C', status: 'HELD', holdExpiresAt: new Date(Date.now() - 60000) });
  const reclaimedHold = await request('/bookings', { method: 'POST', token: secondToken, body: { scheduleId: String(schedule._id), seats: [seatPayload('1C', 'After Expiry')] } });
  if (reclaimedHold.body?.data?.id) ids.bookings.push(reclaimedHold.body.data.id);
  const reclaimedRow = await BookingSeat.findOne({ scheduleId: schedule._id, seatNumber: '1C' }).lean();
  check('expired hold can be atomically reclaimed before TTL cleanup', reclaimedHold.status === 201 && String(reclaimedRow?.bookingId) === reclaimedHold.body.data.id && new Date(reclaimedRow.holdExpiresAt) > new Date());

  const adminBookings = await request(`/admin/bookings?search=${encodeURIComponent(booking.pnr)}`, { token: adminToken });
  check('Admin booking list exposes the actual pending unpaid hold and seat', adminBookings.status === 200 && adminBookings.body.data.some((row) => String(row._id) === booking.id && row.status === 'PENDING' && row.paymentStatus === 'UNPAID' && row.seatNumbers.includes('1A')));
  check('unauthorized Admin booking access remains rejected', (await request('/admin/bookings')).status === 401);
  const conductorToken = generateToken({ id: String(conductorUser._id), email: conductorUser.email, role: 'CONDUCTOR', conductorId: String(conductor._id) });
  const manifest = await request(`/conductor/trips/${schedule._id}/passengers`, { token: conductorToken });
  const conductorTrips = await request(`/conductor/trips?date=${tomorrow}`, { token: conductorToken });
  const conductorTrip = conductorTrips.body?.data?.find((trip) => trip.scheduleId === String(schedule._id));
  check('Conductor trip availability reflects active holds', conductorTrip?.availableSeats === 1);
  const pendingManifestSeat = manifest.body?.data?.find((seat) => seat.seatNumber === '1A');
  check('Conductor manifest marks unpaid seats as held without exposing them as confirmed passengers', manifest.status === 200 && pendingManifestSeat?.held === true && pendingManifestSeat.booked === false && pendingManifestSeat.available === false);
  check('cancellation endpoint remains unavailable without refund policy', (await request(`/bookings/${booking.id}`, { method: 'DELETE', token: passengerToken })).status === 404);
} catch (error) {
  console.error(`[Phase 6 validation failed] ${error.message}`);
  process.exitCode = 1;
} finally {
  try {
    if (ids.bookings.length) {
      await BookingSeat.deleteMany({ bookingId: { $in: ids.bookings } });
      await BookingPassenger.deleteMany({ bookingId: { $in: ids.bookings } });
      await Booking.deleteMany({ _id: { $in: ids.bookings } });
    }
    if (ids.schedules.length) await Schedule.deleteMany({ _id: { $in: ids.schedules } });
    if (ids.seats.length) await Seat.deleteMany({ _id: { $in: ids.seats } });
    if (ids.conductors.length) await Conductor.deleteMany({ _id: { $in: ids.conductors } });
    if (ids.buses.length) await Bus.deleteMany({ _id: { $in: ids.buses } });
    if (ids.routes.length) await Route.deleteMany({ _id: { $in: ids.routes } });
    if (ids.busTypes.length) await BusType.deleteMany({ _id: { $in: ids.busTypes } });
    if (ids.users.length) await User.deleteMany({ _id: { $in: ids.users } });
    console.log('Phase 6 cleanup removed only records tracked by generated test IDs.');
  } catch (error) { console.error('[Phase 6 cleanup error] Exact temporary-record cleanup needs review.'); process.exitCode = 1; }
  if (ownedServer && server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect().catch(() => {});
}

if (!process.exitCode) {
  console.log(`Phase 6 real local API/database checks passed: ${checks.filter((item) => item.passed).length}/${checks.length}`);
  checks.forEach((item) => console.log(`PASS ${item.name}`));
}
