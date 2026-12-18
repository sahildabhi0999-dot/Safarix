import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { randomUUID, randomInt } from 'node:crypto';
import { connectDB } from '../config/db.js';
import { Bus, BusType, Conductor, EmergencyContact, Route, RouteStop, Schedule, Ticket, TrackingSession, User } from '../models/index.js';

dotenv.config();
process.env.NODE_ENV = 'test';
process.env.DEMO_REVIEW_MODE = 'true';
const baseUrl = 'http://localhost:5000/api/v1';
const marker = `PH36_${Date.now()}_${randomUUID().slice(0, 6)}`.toUpperCase();
const date = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
const created = { users: [], conductors: [], contacts: [], busTypes: [], buses: [], routes: [], stops: [], schedules: [], tickets: [] };
const checks = [];
const check = (name, condition, detail = '') => {
  checks.push({ name, passed: Boolean(condition), detail });
  if (!condition) throw new Error(`Failed: ${name}${detail ? ` (${detail})` : ''}`);
};
const request = async (path, { method = 'GET', token, body } = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { response, data: await response.json().catch(() => null) };
};

try {
  if (!(process.env.USE_LOCAL_DB === 'true' || process.env.MONGODB_TARGET === 'local')) {
    throw new Error('Phase 3.6 tests require explicit local MongoDB mode; no test records were created.');
  }
  const health = await request('/health');
  check('Backend health confirms the explicitly selected local scratch database', health.data?.connected && health.data?.databaseMode === 'LOCAL_SCRATCH' && health.data?.database === process.env.LOCAL_SCRATCH_DATABASE, health.data?.databaseMode || `HTTP ${health.response.status}`);
  await connectDB();

  const tempPassword = `Audit_${randomUUID()}_P`;
  const passengerHash = await bcrypt.hash(tempPassword, 10);
  const passengers = [];
  for (let i = 1; i <= 2; i += 1) {
    const user = await User.create({ email: `${marker.toLowerCase()}_p${i}@gsrtc.test`, mobile: `6${randomInt(100000000, 999999999)}`, passwordHash: passengerHash, role: 'USER', status: 'ACTIVE' });
    created.users.push(user._id);
    const login = await request('/auth/login', { method: 'POST', body: { identifier: user.email, password: tempPassword } });
    check(`Temporary passenger ${i} login`, login.response.status === 200 && Boolean(login.data?.token), `HTTP ${login.response.status}`);
    passengers.push({ user, token: login.data?.token });
  }
  const ownerToken = passengers[0].token;
  const otherToken = passengers[1].token;

  const createdContact = await request('/users/emergency-contacts', { method: 'POST', token: ownerToken, body: { contactName: `${marker} Contact`, relationship: 'Sibling', phone: '9876543210' } });
  const contactId = createdContact.data?.data?._id;
  if (contactId) created.contacts.push(contactId);
  check('Emergency contact create', createdContact.response.status === 201 && Boolean(contactId), `HTTP ${createdContact.response.status}`);
  const listed = await request('/users/emergency-contacts', { token: ownerToken });
  check('Owner can list own contact', listed.response.status === 200 && listed.data?.data?.some((contact) => contact._id === contactId), `HTTP ${listed.response.status}`);
  const unauthorizedList = await request('/users/emergency-contacts', { token: otherToken });
  check('Another passenger cannot see owner contact', unauthorizedList.response.status === 200 && !unauthorizedList.data?.data?.some((contact) => contact._id === contactId), `HTTP ${unauthorizedList.response.status}`);
  const unauthorizedUpdate = await request(`/users/emergency-contacts/${contactId}`, { method: 'PUT', token: otherToken, body: { contactName: `${marker} Stolen` } });
  check('Another passenger cannot update owner contact', unauthorizedUpdate.response.status === 404, `HTTP ${unauthorizedUpdate.response.status}`);
  const updated = await request(`/users/emergency-contacts/${contactId}`, { method: 'PUT', token: ownerToken, body: { contactName: `${marker} Updated`, relationship: 'Parent', phone: '9123456789' } });
  check('Owner can update contact', updated.response.status === 200 && updated.data?.data?.contactName === `${marker} Updated` && updated.data?.data?.phone === '9123456789', `HTTP ${updated.response.status}`);
  const invalidUpdate = await request(`/users/emergency-contacts/${contactId}`, { method: 'PUT', token: ownerToken, body: { phone: '12' } });
  check('Invalid contact update is rejected', invalidUpdate.response.status === 400, `HTTP ${invalidUpdate.response.status}`);
  const unauthorizedDelete = await request(`/users/emergency-contacts/${contactId}`, { method: 'DELETE', token: otherToken });
  check('Another passenger cannot delete owner contact', unauthorizedDelete.response.status === 404, `HTTP ${unauthorizedDelete.response.status}`);
  const noAuth = await request(`/users/emergency-contacts/${contactId}`, { method: 'PUT', body: { contactName: 'Unauthorized' } });
  check('Contact update requires authentication', noAuth.response.status === 401, `HTTP ${noAuth.response.status}`);
  const deleted = await request(`/users/emergency-contacts/${contactId}`, { method: 'DELETE', token: ownerToken });
  if (deleted.response.status === 200) created.contacts = created.contacts.filter((id) => String(id) !== String(contactId));
  check('Owner can delete contact', deleted.response.status === 200, `HTTP ${deleted.response.status}`);

  const busType = await BusType.create({ typeName: `${marker} Type`, totalSeats: 3, layoutPattern: '1+2', amenities: [] });
  created.busTypes.push(busType._id);
  // Use one known temporary password for both conductor accounts.
  const conductorPassword = `Audit_${randomUUID()}_C`;
  const conductorHash = await bcrypt.hash(conductorPassword, 10);
  // Update the helper's shared password hash for records it creates below.
  const createConductorTrip = async (type, category, suffix) => {
    const user = await User.create({ email: `${marker.toLowerCase()}_${suffix}@gsrtc.test`, mobile: `8${randomInt(100000000, 999999999)}`, passwordHash: conductorHash, role: 'CONDUCTOR', status: 'ACTIVE' });
    created.users.push(user._id);
    const conductor = await Conductor.create({ userId: user._id, employeeId: `${marker}_${suffix}`, fullName: `${marker} ${type}`, phone: user.mobile, conductorType: type });
    created.conductors.push(conductor._id);
    const bus = await Bus.create({ busNumber: `${suffix}${randomInt(100000, 999999)}`, registrationNumber: `${marker.slice(-9)}${suffix}`, busName: `${marker} ${type} bus`, busTypeId: busType._id, busCategory: category, status: 'ACTIVE' });
    created.buses.push(bus._id);
    conductor.assignedBusId = bus._id;
    await conductor.save();
    const route = await Route.create({ routeCode: `${marker}_${suffix}`, routeName: `${marker} ${type} route`, source: `${marker}A`, destination: `${marker}B`, distanceKm: 20, durationMinutes: 60, routeCategory: category, status: 'ACTIVE' });
    created.routes.push(route._id);
    const routeStops = await RouteStop.create([
      { routeId: route._id, stopName: `${marker}A`, stopOrder: 1, fareFromSource: 0 },
      { routeId: route._id, stopName: `${marker}Mid`, stopOrder: 2, fareFromSource: 10 },
      { routeId: route._id, stopName: `${marker}B`, stopOrder: 3, fareFromSource: 25 },
    ]);
    created.stops.push(...routeStops.map((stop) => stop._id));
    const schedule = await Schedule.create({ busId: bus._id, routeId: route._id, conductorId: conductor._id, travelDate: date, departureTime: '09:00', arrivalTime: '10:00', baseFare: 25, totalSeats: 3, availableSeats: 3, status: 'SCHEDULED' });
    created.schedules.push(schedule._id);
    const login = await request('/auth/conductor/login', { method: 'POST', body: { employeeId: conductor.employeeId, password: conductorPassword } });
    check(`${type} conductor login`, login.response.status === 200 && login.data?.conductor?.conductorType === type && Boolean(login.data?.token), `HTTP ${login.response.status}`);
    return { conductor, bus, route, schedule, token: login.data?.token };
  };

  const intercity = await createConductorTrip('INTERCITY', 'INTERCITY', 'IC');
  const local = await createConductorTrip('LOCAL', 'LOCAL', 'LC');
  const intercityTrips = await request(`/conductor/trips?date=${date}`, { token: intercity.token });
  check('Intercity assigned trip comes from schedule data', intercityTrips.response.status === 200 && intercityTrips.data?.data?.some((trip) => trip.scheduleId === String(intercity.schedule._id)), `HTTP ${intercityTrips.response.status}`);
  const manifest = await request(`/conductor/trips/${intercity.schedule._id}/passengers`, { token: intercity.token });
  check('Intercity passenger manifest is schedule-scoped', manifest.response.status === 200 && manifest.data?.total === 3 && manifest.data?.booked === 0, `HTTP ${manifest.response.status}`);
  const wrongTrip = await request(`/conductor/trips/${local.schedule._id}/status`, { method: 'PATCH', token: intercity.token, body: { status: 'RUNNING' } });
  check('Intercity conductor cannot mutate another conductor trip', wrongTrip.response.status === 404, `HTTP ${wrongTrip.response.status}`);
  const startIntercity = await request(`/conductor/trips/${intercity.schedule._id}/status`, { method: 'PATCH', token: intercity.token, body: { status: 'RUNNING' } });
  check('Intercity trip can start', startIntercity.response.status === 200 && startIntercity.data?.data?.status === 'RUNNING', `HTTP ${startIntercity.response.status}`);
  const endIntercity = await request(`/conductor/trips/${intercity.schedule._id}/status`, { method: 'PATCH', token: intercity.token, body: { status: 'COMPLETED' } });
  check('Intercity trip can complete', endIntercity.response.status === 200 && endIntercity.data?.data?.status === 'COMPLETED', `HTTP ${endIntercity.response.status}`);

  const localTrips = await request(`/conductor/trips?date=${date}`, { token: local.token });
  check('Local assigned trip comes from schedule data', localTrips.response.status === 200 && localTrips.data?.data?.some((trip) => trip.scheduleId === String(local.schedule._id)), `HTTP ${localTrips.response.status}`);
  const startLocal = await request(`/conductor/trips/${local.schedule._id}/status`, { method: 'PATCH', token: local.token, body: { status: 'RUNNING' } });
  check('Local trip can start', startLocal.response.status === 200 && startLocal.data?.data?.status === 'RUNNING', `HTTP ${startLocal.response.status}`);
  const issued = await request('/conductor/local-tickets', { method: 'POST', token: local.token, body: { scheduleId: String(local.schedule._id), from: `${marker}A`, to: `${marker}Mid`, passengerIdentifier: passengers[0].user.email } });
  const ticketNumber = issued.data?.data?.ticketId;
  if (ticketNumber) created.tickets.push(ticketNumber);
  check('Local ticket uses route fare data and persists', issued.response.status === 201 && issued.data?.data?.fare === 10 && Boolean(ticketNumber), `HTTP ${issued.response.status}`);
  const ticketList = await request(`/conductor/local-tickets?date=${date}`, { token: local.token });
  check('Local conductor can list own issued tickets', ticketList.response.status === 200 && ticketList.data?.data?.some((ticket) => ticket.ticketId === ticketNumber), `HTTP ${ticketList.response.status}`);
  const passengerTicketList = await request('/users/local-tickets', { token: ownerToken });
  check('Linked passenger can read their local ticket', passengerTicketList.response.status === 200 && passengerTicketList.data?.data?.some((ticket) => ticket.ticketId === ticketNumber), `HTTP ${passengerTicketList.response.status}`);
  const otherPassengerTicketList = await request('/users/local-tickets', { token: otherToken });
  check('Other passenger cannot read linked local ticket', otherPassengerTicketList.response.status === 200 && !otherPassengerTicketList.data?.data?.some((ticket) => ticket.ticketId === ticketNumber), `HTTP ${otherPassengerTicketList.response.status}`);
  const endLocal = await request(`/conductor/trips/${local.schedule._id}/status`, { method: 'PATCH', token: local.token, body: { status: 'COMPLETED', earlyEndReason: 'Audit completion' } });
  check('Local trip can complete and store reason', endLocal.response.status === 200 && endLocal.data?.data?.status === 'COMPLETED' && endLocal.data?.data?.tracking?.earlyEndReason === 'Audit completion', `HTTP ${endLocal.response.status}`);
  const wrongTypeTickets = await request('/conductor/local-tickets', { token: intercity.token });
  check('Intercity token cannot read local ticket records', wrongTypeTickets.response.status === 403, `HTTP ${wrongTypeTickets.response.status}`);
} finally {
  if (mongoose.connection.readyState === 0 && (process.env.USE_LOCAL_DB === 'true' || process.env.MONGODB_TARGET === 'local')) await connectDB();
  for (const id of created.tickets) await Ticket.deleteOne({ ticketNumber: id });
  if (created.schedules.length) await TrackingSession.deleteMany({ scheduleId: { $in: created.schedules } });
  for (const id of created.schedules) await Schedule.deleteOne({ _id: id });
  for (const id of created.stops) await RouteStop.deleteOne({ _id: id });
  for (const id of created.routes) await Route.deleteOne({ _id: id });
  for (const id of created.buses) await Bus.deleteOne({ _id: id });
  for (const id of created.busTypes) await BusType.deleteOne({ _id: id });
  for (const id of created.conductors) await Conductor.deleteOne({ _id: id });
  for (const id of created.contacts) await EmergencyContact.deleteOne({ _id: id });
  for (const id of created.users) await User.deleteOne({ _id: id });
  if (mongoose.connection.readyState) await mongoose.disconnect();
  console.log(JSON.stringify({ checks, cleanedOnlyCreatedRecords: true }, null, 2));
  if (checks.some((item) => !item.passed)) process.exitCode = 1;
}
