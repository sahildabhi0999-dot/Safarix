import dotenv from 'dotenv';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { createServer } from 'node:net';

dotenv.config();
process.env.NODE_ENV = 'test';
process.env.DEMO_REVIEW_MODE = 'true';
const { connectDB } = await import('../config/db.js');
const { generateToken } = await import('../middleware/auth.js');
const { Bus, BusType, Route, RouteStop, Schedule, Seat, User } = await import('../models/index.js');

const baseUrl = 'http://127.0.0.1:5000/api/v1';
const marker = `phase4_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const email = `${marker}@test.invalid`;
const mobile = `8${String(Date.now()).slice(-9)}`;
const password = `Temp-${Math.random().toString(36).slice(2)}-P4!`;
const busNumber = `P4-${Date.now()}`;
const routeCode = `P4${Date.now()}`;
const busTypeName = `${marker} type`;
const ids = { user: null, bus: null, route: null, schedule: null, busType: null, seats: [] };
const checks = [];
let server;
let serverIsOwned = false;

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
  checks.push(message);
};

const portInUse = async () => new Promise((resolve) => {
  const probe = createServer();
  probe.once('error', (error) => resolve(error.code === 'EADDRINUSE'));
  probe.once('listening', () => probe.close(() => resolve(false)));
  probe.listen(5000, '127.0.0.1');
});

const api = async (path, { method = 'GET', token, body } = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => null);
  return { status: response.status, data };
};

try {
  if (process.env.USE_LOCAL_DB !== 'true' && process.env.MONGODB_TARGET !== 'local') {
    throw new Error('Refusing to run: backend environment is not explicitly configured for local MongoDB.');
  }
  await connectDB();
  if (await portInUse()) {
    const healthResponse = await fetch(`${baseUrl}/health`).catch(() => null);
    const health = healthResponse?.ok ? await healthResponse.json() : null;
    if (!health || health.databaseMode !== 'LOCAL' || health.database !== 'gsrtc_tracker' || !health.connected) {
      throw new Error('Port 5000 is occupied by a backend that did not confirm the local gsrtc_tracker database.');
    }
  } else {
    const { default: app } = await import('../server.js');
    server = app.listen(5000, '127.0.0.1');
    serverIsOwned = true;
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
  }

  const healthResponse = await fetch(`${baseUrl}/health`);
  const health = await healthResponse.json();
  assert(healthResponse.ok && health.databaseMode === 'LOCAL' && health.database === 'gsrtc_tracker' && health.connected,
    'backend health confirms connected LOCAL gsrtc_tracker');

  const admin = await User.create({
    email,
    mobile,
    passwordHash: await bcrypt.hash(password, 8),
    role: 'ADMIN',
    status: 'ACTIVE',
  });
  ids.user = admin._id;
  const userToken = generateToken({ id: admin._id, email, role: 'USER' });

  const noToken = await api('/admin/buses');
  assert(noToken.status === 401, 'admin list rejects unauthenticated request');
  const wrongRole = await api('/admin/buses', { token: userToken });
  assert(wrongRole.status === 403, 'admin list rejects non-admin JWT');
  const badLogin = await api('/auth/admin/login', { method: 'POST', body: { username: email, password: 'not-the-password' } });
  assert(badLogin.status === 401, 'admin login rejects invalid password');
  const login = await api('/auth/admin/login', { method: 'POST', body: { username: email, password } });
  assert(login.status === 200 && login.data?.token && login.data.user?.role === 'ADMIN', 'admin login returns ADMIN JWT');
  const token = login.data.token;
  const identity = await api('/auth/me', { token });
  assert(identity.status === 200 && identity.data.user?.role === 'ADMIN', 'JWT identity endpoint restores ADMIN role');

  const busCreated = await api('/admin/buses', {
    method: 'POST', token,
    body: { number: busNumber, registration: `${busNumber}-REG`, name: `${marker} bus`, type: busTypeName, seats: 36, category: 'INTERCITY', status: 'ACTIVE', crowd: 'LOW' },
  });
  assert(busCreated.status === 201 && busCreated.data?.data?.number === busNumber, 'admin bus create maps Safarix names to backend schema');
  ids.bus = busCreated.data.data.id;
  const busRecord = await Bus.findById(ids.bus);
  ids.busType = busRecord?.busTypeId;
  ids.seats = (await Seat.insertMany(Array.from({ length: 36 }, (_, index) => ({ busTypeId: ids.busType, seatNumber: `P4${String(index + 1).padStart(2, '0')}`, rowIndex: Math.floor(index / 4), columnIndex: index % 4 })))).map((seat) => seat._id);
  assert(Boolean(busRecord && busRecord.busNumber === busNumber && busRecord.busName === `${marker} bus`), 'created bus exists in local MongoDB');
  const busList = await api('/admin/buses', { token });
  assert(busList.status === 200 && busList.data.data.some((record) => record.id === String(ids.bus)), 'admin bus list returns the saved record');

  const routeCreated = await api('/admin/routes', {
    method: 'POST', token,
    body: { code: routeCode, name: `${marker} route`, source: `${marker} source`, destination: `${marker} destination`, distance: '22 km', duration: '1h 20m', status: 'Active', category: 'LOCAL', stops: [`${marker} source`, `${marker} stop`, `${marker} destination`] },
  });
  assert(routeCreated.status === 201 && routeCreated.data?.data?.code === routeCode, 'admin route create maps route fields and stops');
  ids.route = routeCreated.data.data.id;
  const routeDetail = await api(`/admin/routes/${ids.route}`, { token });
  assert(routeDetail.status === 200 && routeDetail.data.data.route.stopsArray.length === 3, 'route details preserve stop sequence');
  const scheduleCreated = await api('/admin/schedules', {
    method: 'POST', token,
    body: { bus: busNumber, route: `${marker} route`, date: '2099-01-01', departure: '08:15', arrival: '09:35', fare: '₹125', bookedSeats: 4, availableSeats: 32, status: 'Scheduled' },
  });
  assert(scheduleCreated.status === 201, 'admin schedule create resolves only the selected bus and route');
  ids.schedule = scheduleCreated.data.data.id;
  assert(scheduleCreated.data.data.bookedSeats === 0 && scheduleCreated.data.data.availableSeats === 36 && scheduleCreated.data.data.baseFare === 125, 'schedule capacity comes from the configured layout, not client seat counts');
  const badSchedule = await api('/admin/schedules', { method: 'POST', token, body: { bus: 'P4-MISSING-BUS', route: `${marker} route`, date: '2099-01-01', departure: '09:00', arrival: '10:00', fare: 100 } });
  assert(badSchedule.status === 400, 'schedule create rejects unresolved bus instead of falling back to another record');
  const busDeleteBlocked = await api(`/admin/buses/${ids.bus}`, { method: 'DELETE', token });
  assert(busDeleteBlocked.status === 409, 'bus deletion is blocked while schedule references it');
  const routeDeleteBlocked = await api(`/admin/routes/${ids.route}`, { method: 'DELETE', token });
  assert(routeDeleteBlocked.status === 409, 'route deletion is blocked while schedule references it');
  const busUpdate = await api(`/admin/buses/${ids.bus}`, { method: 'PUT', token, body: { name: `${marker} updated bus`, status: 'MAINTENANCE', category: 'LOCAL' } });
  assert(busUpdate.status === 200 && busUpdate.data.data.status === 'Maintenance' && busUpdate.data.data.category === 'LOCAL', 'admin bus update persists status and category');
  const routeUpdate = await api(`/admin/routes/${ids.route}`, { method: 'PUT', token, body: { name: `${marker} revised route`, stops: [`${marker} source`, `${marker} destination`], status: 'Inactive' } });
  assert(routeUpdate.status === 200 && routeUpdate.data.data.name === `${marker} revised route` && routeUpdate.data.data.stopsArray.length === 2, 'admin route update persists fields and replaces only this route stop list');
  const scheduleUpdate = await api(`/admin/schedules/${ids.schedule}`, { method: 'PUT', token, body: { departure: '08:30', fare: '₹150', status: 'Delayed' } });
  assert(scheduleUpdate.status === 200 && scheduleUpdate.data.data.departure === '08:30' && scheduleUpdate.data.data.baseFare === 150 && scheduleUpdate.data.data.status === 'Delayed', 'admin schedule update persists time, fare and status');
  const scheduleList = await api('/admin/schedules', { token });
  assert(scheduleList.status === 200 && scheduleList.data.data.some((record) => record.id === String(ids.schedule)), 'admin schedule list returns the saved record');
  const dashboard = await api('/admin/dashboard', { token });
  assert(dashboard.status === 200 && Number.isInteger(dashboard.data.data.totals.buses) && Array.isArray(dashboard.data.data.dailyBookings), 'admin dashboard aggregates database totals and recent chart data');

  const deletedSchedule = await api(`/admin/schedules/${ids.schedule}`, { method: 'DELETE', token });
  assert(deletedSchedule.status === 200, 'admin schedule delete removes the temporary schedule');
  ids.schedule = null;
  const deletedRoute = await api(`/admin/routes/${ids.route}`, { method: 'DELETE', token });
  assert(deletedRoute.status === 200, 'admin route delete removes the temporary route and its stops');
  ids.route = null;
  const deletedBus = await api(`/admin/buses/${ids.bus}`, { method: 'DELETE', token });
  assert(deletedBus.status === 200, 'admin bus delete removes the temporary bus');
  ids.bus = null;

  console.log(JSON.stringify({ passed: checks.length, checks, databaseMode: 'LOCAL', database: 'gsrtc_tracker', cleanedOnlyCreatedRecords: true }, null, 2));
} catch (error) {
  console.error(`[Phase 4 validation failed] ${error.message}`);
  process.exitCode = 1;
} finally {
  if (mongoose.connection.readyState === 1) {
    const ownedBus = ids.bus ? await Bus.findById(ids.bus).select('_id') : await Bus.findOne({ busNumber }).select('_id');
    const ownedRoute = ids.route ? await Route.findById(ids.route).select('_id') : await Route.findOne({ routeCode }).select('_id');
    if (ids.schedule) await Schedule.deleteOne({ _id: ids.schedule });
    if (ownedBus || ownedRoute) {
      await Schedule.deleteMany({ $or: [
        ...(ownedBus ? [{ busId: ownedBus._id }] : []),
        ...(ownedRoute ? [{ routeId: ownedRoute._id }] : []),
      ] });
    }
    if (ownedRoute) {
      await RouteStop.deleteMany({ routeId: ownedRoute._id });
      await Route.deleteOne({ _id: ownedRoute._id });
    }
    if (ownedBus) await Bus.deleteOne({ _id: ownedBus._id });
    const ownedBusType = ids.busType ? await BusType.findById(ids.busType).select('_id') : await BusType.findOne({ typeName: busTypeName }).select('_id');
    if (ownedBusType) await Seat.deleteMany({ busTypeId: ownedBusType._id });
    if (ownedBusType) await BusType.deleteOne({ _id: ownedBusType._id });
    if (ids.user) await User.deleteOne({ _id: ids.user });
    else await User.deleteOne({ email });
  }
  if (serverIsOwned && server) await new Promise((resolve) => server.close(resolve));
  if (mongoose.connection.readyState) await mongoose.disconnect();
}
