import dotenv from 'dotenv';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { createServer } from 'node:net';
import { randomUUID } from 'node:crypto';

dotenv.config();
process.env.NODE_ENV = 'test';
process.env.DEMO_REVIEW_MODE = 'true';
if (!(process.env.USE_LOCAL_DB === 'true' || process.env.MONGODB_TARGET === 'local')) {
  throw new Error('Phase 5 validation requires explicit local MongoDB mode; no records were created.');
}
const { connectDB } = await import('../config/db.js');
const { generateToken } = await import('../middleware/auth.js');
const models = await import('../models/index.js');
const { Booking, Bus, BusType, Conductor, Driver, GroupBookingRequest, MaintenanceRecord, PassengerProfile, Payment, Route, Schedule, User } = models;
const { default: app } = await import('../server.js');

const baseUrl = 'http://127.0.0.1:5000/api/v1';
const marker = `p5_${Date.now()}_${randomUUID().slice(0, 8)}`;
const today = new Date().toISOString().slice(0, 10);
const ids = { users: [], profiles: [], busTypes: [], buses: [], routes: [], schedules: [], drivers: [], conductors: [], maintenance: [], groups: [], bookings: [], payments: [] };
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
const remember = (list, doc) => { ids[list].push(doc._id); return doc; };

try {
  await connectDB();
  const alreadyListening = await portInUse();
  if (alreadyListening) {
    const health = await request('/health');
    check('existing backend reports connected LOCAL gsrtc_tracker', health.body?.connected && health.body?.databaseMode === 'LOCAL' && health.body?.database === 'gsrtc_tracker');
  } else {
    server = app.listen(5000, '127.0.0.1');
    ownedServer = true;
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    const health = await request('/health');
    check('started backend reports connected LOCAL gsrtc_tracker', health.body?.connected && health.body?.databaseMode === 'LOCAL' && health.body?.database === 'gsrtc_tracker');
  }

  const tempPassword = `Phase5-${randomUUID()}-secret`;
  const passwordHash = await bcrypt.hash(tempPassword, 10);
  const admin = remember('users', await User.create({ email: `${marker}.admin@test.invalid`, mobile: `8${Date.now().toString().slice(-9)}`, passwordHash, role: 'ADMIN' }));
  const user = remember('users', await User.create({ email: `${marker}.user@test.invalid`, mobile: `7${Date.now().toString().slice(-9)}`, passwordHash, role: 'USER' }));
  remember('profiles', await PassengerProfile.create({ userId: user._id, fullName: `Phase 5 ${marker}`, bookingCount: 1, totalSpent: 450 }));
  const adminToken = generateToken({ id: admin._id, email: admin.email, role: 'ADMIN' });
  const userToken = generateToken({ id: user._id, email: user.email, role: 'USER' });

  check('Admin endpoints reject missing token', (await request('/admin/users')).status === 401);
  check('Admin endpoints reject non-admin role', (await request('/admin/users', { token: userToken })).status === 403);
  check('user status endpoint rejects invalid status', (await request(`/admin/users/${user._id}/status`, { method: 'PATCH', token: adminToken, body: { status: 'VERIFIED' } })).status === 400);
  const userList = await request(`/admin/users?search=${encodeURIComponent(marker)}&limit=10`, { token: adminToken });
  check('Admin user search lists only matching real DB records', userList.status === 200 && userList.body.data.some((row) => String(row._id) === String(user._id)));
  check('Admin list responses include bounded pagination metadata', userList.body?.pagination?.page === 1 && userList.body?.pagination?.limit === 10 && userList.body?.pagination?.total >= 1);
  const userUpdate = await request(`/admin/users/${user._id}/status`, { method: 'PATCH', token: adminToken, body: { status: 'INACTIVE' } });
  check('Admin can update passenger account status', userUpdate.status === 200 && userUpdate.body.data.status === 'INACTIVE');
  const disabledLogin = await request('/auth/login', { method: 'POST', body: { identifier: user.email, password: tempPassword } });
  check('inactive user cannot authenticate', disabledLogin.status === 403);

  const type = remember('busTypes', await BusType.create({ typeName: `${marker} type`, totalSeats: 2 }));
  const bus = remember('buses', await Bus.create({ busNumber: `P5-${Date.now()}`, registrationNumber: `P5REG${Date.now()}`, busName: 'Phase 5 temporary bus', busTypeId: type._id, busCategory: 'INTERCITY' }));
  const route = remember('routes', await Route.create({ routeCode: `P5${Date.now()}`, routeName: `Phase 5 ${marker}`, source: 'Audit Origin', destination: 'Audit Destination', distanceKm: 40, durationMinutes: 60 }));
  const schedule = remember('schedules', await Schedule.create({ busId: bus._id, routeId: route._id, travelDate: today, departureTime: '10:00', arrivalTime: '11:00', baseFare: 450, totalSeats: 2, availableSeats: 1 }));

  const invalidDriver = await request('/admin/drivers', { method: 'POST', token: adminToken, body: { employeeId: '', fullName: 'Missing', phone: '123', licenseNumber: '' } });
  check('driver endpoint validates required fields', invalidDriver.status === 400);
  const driverCreate = await request('/admin/drivers', { method: 'POST', token: adminToken, body: { employeeId: `${marker}_D`, fullName: 'Phase 5 Driver', phone: '9000000001', licenseNumber: `${marker}_LIC`, experienceYears: 2 } });
  check('Admin can create a real driver record', driverCreate.status === 201);
  const driverId = driverCreate.body?.data?._id;
  if (driverId) ids.drivers.push(driverId);
  const driverSearch = await request(`/admin/staff?type=DRIVER&search=${encodeURIComponent(marker)}&limit=10`, { token: adminToken });
  check('staff endpoint supports role-specific search and pagination', driverSearch.status === 200 && driverSearch.body.data.some((row) => String(row._id) === String(driverId)) && driverSearch.body.pagination.limit === 10);
  check('Admin can update driver status', driverId && (await request(`/admin/drivers/${driverId}`, { method: 'PUT', token: adminToken, body: { status: 'INACTIVE' } })).body?.data?.status === 'INACTIVE');

  const conductorUser = remember('users', await User.create({ email: `${marker}.conductor@test.invalid`, mobile: `6${Date.now().toString().slice(-9)}`, passwordHash, role: 'CONDUCTOR' }));
  const conductor = remember('conductors', await Conductor.create({ userId: conductorUser._id, employeeId: `${marker}_C`, fullName: 'Phase 5 Conductor', phone: '9000000002', conductorType: 'LOCAL', assignedBusId: bus._id }));
  const conductorUpdate = await request(`/admin/conductors/${conductor._id}`, { method: 'PUT', token: adminToken, body: { status: 'INACTIVE' } });
  check('Admin can update a conductor while preserving linked account and bus', conductorUpdate.status === 200 && String(conductorUpdate.body.data.userId) === String(conductorUser._id) && String(conductorUpdate.body.data.assignedBusId._id) === String(bus._id));

  const invalidMaintenance = await request('/admin/maintenance', { method: 'POST', token: adminToken, body: { busId: 'bad', startDate: today } });
  check('maintenance endpoint validates bus reference', invalidMaintenance.status === 400);
  const maintenanceCreate = await request('/admin/maintenance', { method: 'POST', token: adminToken, body: { busId: String(bus._id), workType: 'INSPECTION', startDate: today, cost: 12, description: marker } });
  check('Admin can create maintenance record', maintenanceCreate.status === 201);
  const maintenanceId = maintenanceCreate.body?.data?._id;
  if (maintenanceId) ids.maintenance.push(maintenanceId);
  const maintenanceUpdate = await request(`/admin/maintenance/${maintenanceId}`, { method: 'PUT', token: adminToken, body: { status: 'COMPLETED', completionDate: today } });
  check('Admin can complete maintenance record', maintenanceUpdate.status === 200 && maintenanceUpdate.body.data.status === 'COMPLETED');

  const group = remember('groups', await GroupBookingRequest.create({ organization: `Audit ${marker}`, contactPerson: 'Phase Five', phone: '9000000003', email: `${marker}.group@test.invalid`, passengerCount: 2, travelDate: today, routeId: route._id, requestedBuses: 1 }));
  check('Admin can list database-backed group requests', (await request('/admin/group-reservations', { token: adminToken })).body?.data?.some((row) => String(row._id) === String(group._id)));
  const groupApproval = await request(`/admin/group-reservations/${group._id}`, { method: 'PATCH', token: adminToken, body: { status: 'APPROVED', adminNotes: `Reviewed ${marker}` } });
  check('Admin can approve pending group request with notes', groupApproval.status === 200 && groupApproval.body.data.status === 'APPROVED');
  check('group allocation is rejected without allocation workflow', (await request(`/admin/group-reservations/${group._id}`, { method: 'PATCH', token: adminToken, body: { status: 'ALLOCATED' } })).status === 400);

  const booking = remember('bookings', await Booking.create({ pnr: marker.toUpperCase(), userId: user._id, scheduleId: schedule._id, busId: bus._id, routeId: route._id, boardingPoint: 'Audit Origin', destination: 'Audit Destination', journeyDate: today, departureTime: '10:00', totalAmount: 450, status: 'CONFIRMED', bookedAt: new Date() }));
  const payment = remember('payments', await Payment.create({ bookingId: booking._id, userId: user._id, transactionId: `${marker}_TX`, paymentMethod: 'UPI', amount: 450, status: 'PAID', paidAt: new Date() }));
  const bookings = await request(`/admin/bookings?search=${marker}`, { token: adminToken });
  const payments = await request(`/admin/payments?search=${marker}`, { token: adminToken });
  check('Admin booking list returns actual booking record', bookings.status === 200 && bookings.body.data.some((row) => String(row._id) === String(booking._id)));
  check('Admin payment list returns actual payment record', payments.status === 200 && payments.body.data.some((row) => String(row._id) === String(payment._id)));
  check('Admin payment history has no mutation endpoint', (await request(`/admin/payments/${payment._id}`, { method: 'PATCH', token: adminToken, body: { status: 'REFUNDED' } })).status === 404);
  const report = await request(`/admin/reports?from=${today}&to=${today}`, { token: adminToken });
  check('database report includes test booking and paid revenue aggregation', report.status === 200 && report.body.data.totalBookings >= 1 && report.body.data.totalRevenue >= 450 && report.body.data.routeDemand.some((row) => String(row.routeId) === String(route._id) && row.bookings === 1));
  check('reports reject invalid date ranges', (await request('/admin/reports?from=bad&to=2026-01-01', { token: adminToken })).status === 400);
  check('reports reject impossible calendar dates', (await request('/admin/reports?from=2026-02-31&to=2026-03-01', { token: adminToken })).status === 400);
  const dashboard = await request('/admin/dashboard', { token: adminToken });
  check('dashboard daily booking/revenue totals reconcile with report range', dashboard.status === 200 && dashboard.body.data.totals.todayBookings === report.body.data.totalBookings && dashboard.body.data.totals.todayRevenue === report.body.data.totalRevenue);
  const persistedBooking = await Booking.findById(booking._id).lean();
  const persistedPayment = await Payment.findById(payment._id).lean();
  check('read-only Admin views preserve booking and payment history', persistedBooking.status === 'CONFIRMED' && persistedPayment.status === 'PAID' && Number(persistedPayment.amount) === 450);
  check('Admin records endpoint remains role-protected', (await request('/admin/reports?from=2026-01-01&to=2026-01-01', { token: userToken })).status === 403);
} catch (error) {
  console.error(`[Phase 5 validation failed] ${error.message}`);
  process.exitCode = 1;
} finally {
  const exactDelete = async (model, key) => { if (ids[key].length) await model.deleteMany({ _id: { $in: ids[key] } }); };
  try {
    await Promise.all([
      exactDelete(GroupBookingRequest, 'groups'), exactDelete(Payment, 'payments'), exactDelete(Booking, 'bookings'), exactDelete(MaintenanceRecord, 'maintenance'), exactDelete(Driver, 'drivers'), exactDelete(Conductor, 'conductors'), exactDelete(Schedule, 'schedules'), exactDelete(Bus, 'buses'), exactDelete(Route, 'routes'), exactDelete(BusType, 'busTypes'), exactDelete(PassengerProfile, 'profiles'), exactDelete(User, 'users'),
    ]);
    if (ids.users.length || ids.bookings.length) console.log('Temporary test record cleanup completed by exact generated IDs.');
  } catch (error) { console.error('[Phase 5 cleanup error] Exact temporary-record cleanup needs review.'); process.exitCode = 1; }
  if (ownedServer && server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect().catch(() => {});
}

if (!process.exitCode) {
  console.log(`Phase 5 local integration checks passed: ${checks.filter((item) => item.passed).length}/${checks.length}`);
  checks.forEach((item) => console.log(`PASS ${item.name}`));
}
