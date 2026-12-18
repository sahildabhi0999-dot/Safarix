import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { buildDemoFleetPlan } from './demoFleetSeedService.js';
import { resolveMongoConfig, DEFAULT_LOCAL_MONGODB_URI } from '../config/dbConfig.js';

const exactTarget = 'mongodb://127.0.0.1:27017/gsrtc_tracker';
const env = process.env;
if (env.NODE_ENV !== 'development'
  || env.MONGODB_TARGET !== 'local'
  || env.USE_LOCAL_DB !== 'true'
  || env.ALLOW_MAIN_LOCAL_DB !== 'true'
  || env.LOCAL_MONGODB_URI !== exactTarget
  || env.MONGODB_URI
  || env.LOCAL_SCRATCH_DATABASE
  || env.ALLOW_LOCAL_SCRATCH_DB === 'true'
  || env.ALLOW_MAIN_DEMO_FLEET_SEED === 'true'
  || env.DEMO_REVIEW_MODE === 'true'
  || env.DEMO_PAYMENTS_ENABLED === 'true'
  || env.LOCAL_DEMO_BOOKINGS_ENABLED === 'true') {
  throw new Error('Read-only preflight requires explicit development configuration for exactly 127.0.0.1:27017/gsrtc_tracker, with scratch, remote, and demo flags unset. No connection attempted.');
}
const config = resolveMongoConfig(env);
assert.equal(config.mode, 'LOCAL');
assert.equal(config.uri, exactTarget);
assert.equal(config.databaseName, 'gsrtc_tracker');
assert.equal(DEFAULT_LOCAL_MONGODB_URI, exactTarget);

const plan = buildDemoFleetPlan(new Date());
const fixtureSummary = { target: `${new URL(config.uri).host}/${config.databaseName}`, planDate: plan.schedules[0].travelDate };
let connected = false;
try {
  await mongoose.connect(config.uri, {
    dbName: config.databaseName,
    directConnection: true,
    autoIndex: false,
    serverSelectionTimeoutMS: 5000,
    readPreference: 'primary',
  });
  connected = true;
  const connection = mongoose.connection;
  if (connection.host !== '127.0.0.1'
    || Number(connection.port) !== 27017
    || connection.name !== 'gsrtc_tracker'
    || connection.client?.options?.directConnection !== true) {
    throw new Error('Connected MongoDB identity did not match the explicitly approved target.');
  }

  const db = connection.db;
  const listed = await db.admin().command({ listDatabases: 1, nameOnly: true, filter: { name: 'gsrtc_tracker' } });
  if (!(listed.databases || []).some((row) => row.name === 'gsrtc_tracker')) throw new Error('The exact main database is not present; no writes were attempted.');

  const names = ['bus_types', 'seats', 'drivers', 'users', 'conductors', 'buses', 'routes', 'route_stops', 'schedules', 'bookings', 'booking_seats'];
  const collectionRows = await db.listCollections({ name: { $in: names } }, { nameOnly: true }).toArray();
  const present = new Set(collectionRows.map((row) => row.name));
  const collection = (name) => db.collection(name);
  const collectionCounts = await Promise.all(names.map(async (name) => ({
    collection: name,
    present: present.has(name),
    count: present.has(name) ? await collection(name).countDocuments({}) : 0,
  })));
  const readMany = async (name, filter, projection) => present.has(name)
    ? collection(name).find(filter, { projection }).toArray()
    : [];
  const fixtureObjectIds = plan.schedules.map((row) => new mongoose.Types.ObjectId(row._id));
  const busTypeNames = plan.busTypes.map((row) => row.typeName);
  const driverIds = plan.drivers.map((row) => row.employeeId);
  const conductorIds = plan.conductors.map((row) => row.employeeId);
  const busNumbers = plan.buses.map((row) => row.busNumber);
  const registrations = plan.buses.map((row) => row.registrationNumber);
  const routeCodes = plan.routes.map((row) => row.routeCode);

  const [busTypes, drivers, users, conductors, buses, routes, scheduleIdRows] = await Promise.all([
    readMany('bus_types', { typeName: { $in: busTypeNames } }, { projection: { _id: 1, typeName: 1, totalSeats: 1 } }),
    readMany('drivers', { $or: [{ employeeId: { $in: plan.drivers.map((row) => row.employeeId) } }, { licenseNumber: { $in: plan.drivers.map((row) => row.licenseNumber) } }] }, { projection: { _id: 1, employeeId: 1, licenseNumber: 1 } }),
    readMany('users', { $or: [{ email: { $in: plan.conductors.map((row) => row.email) } }, { mobile: { $in: plan.conductors.map((row) => row.mobile) } }] }, { projection: { _id: 1, email: 1, mobile: 1, role: 1 } }),
    readMany('conductors', { employeeId: { $in: conductorIds } }, { projection: { _id: 1, employeeId: 1, userId: 1 } }),
    readMany('buses', { $or: [{ busNumber: { $in: busNumbers } }, { registrationNumber: { $in: registrations } }] }, { projection: { _id: 1, busNumber: 1, registrationNumber: 1, busCategory: 1, busTypeId: 1, assignedDriverId: 1, assignedConductorId: 1 } }),
    readMany('routes', { routeCode: { $in: routeCodes } }, { projection: { _id: 1, routeCode: 1, routeCategory: 1 } }),
    readMany('schedules', { _id: { $in: fixtureObjectIds } }, { projection: { _id: 1, busId: 1, routeId: 1, driverId: 1, conductorId: 1, travelDate: 1, departureTime: 1, arrivalTime: 1, status: 1 } }),
  ]);

  const busTypeIds = busTypes.map((row) => row._id);
  const driverObjectIds = drivers.map((row) => row._id);
  const conductorObjectIds = conductors.map((row) => row._id);
  const busObjectIds = buses.map((row) => row._id);
  const routeObjectIds = routes.map((row) => row._id);
  const fixtureScheduleIds = fixtureObjectIds;
  const [seatCounts, routeStops, fixtureBookings, expiredHolds, scheduleConflicts, indexes] = await Promise.all([
    Promise.all(busTypes.map(async (type) => ({ typeName: type.typeName, expected: 40, actual: present.has('seats') ? await collection('seats').countDocuments({ busTypeId: type._id }) : 0 }))),
    Promise.all(routes.map(async (route) => ({ routeCode: route.routeCode, actual: present.has('route_stops') ? await collection('route_stops').countDocuments({ routeId: route._id }) : 0 }))),
    present.has('bookings') ? collection('bookings').find({ scheduleId: { $in: fixtureScheduleIds } }, { projection: { _id: 1, scheduleId: 1, status: 1 } }).toArray() : [],
    present.has('booking_seats') ? collection('booking_seats').find({ scheduleId: { $in: fixtureScheduleIds }, status: 'HELD', holdExpiresAt: { $lte: new Date() } }, { projection: { _id: 1, scheduleId: 1, seatNumber: 1, holdExpiresAt: 1 } }).toArray() : [],
    present.has('schedules') ? collection('schedules').find({ travelDate: plan.schedules[0].travelDate, $or: [
      ...(busObjectIds.length ? [{ busId: { $in: busObjectIds } }] : []),
      ...(driverObjectIds.length ? [{ driverId: { $in: driverObjectIds } }] : []),
      ...(conductorObjectIds.length ? [{ conductorId: { $in: conductorObjectIds } }] : []),
      { _id: { $in: fixtureScheduleIds } },
    ] }, { projection: { _id: 1, busId: 1, routeId: 1, driverId: 1, conductorId: 1, travelDate: 1, departureTime: 1, arrivalTime: 1, status: 1 } }).toArray() : [],
    Promise.all(names.map(async (name) => ({ collection: name, present: present.has(name), indexes: present.has(name) ? (await collection(name).listIndexes().toArray()).map(({ name: indexName, key, unique, expireAfterSeconds }) => ({ name: indexName, key, ...(unique === undefined ? {} : { unique }), ...(expireAfterSeconds === undefined ? {} : { expireAfterSeconds }) })) : [] }))),
  ]);

  const byId = new Map(users.map((row) => [String(row._id), row]));
  const driverByEmployeeId = new Map(drivers.map((row) => [row.employeeId, row]));
  const conductorByEmployeeId = new Map(conductors.map((row) => [row.employeeId, row]));
  const plannedCrewByBus = new Map(plan.schedules.map((row) => [row.busKey, row]));
  const matched = {
    busTypes: busTypes.map((row) => ({ id: String(row._id), fixture: row.typeName, seats: seatCounts.find((item) => item.typeName === row.typeName)?.actual, ownedCandidate: Number(row.totalSeats) === 40 })),
    drivers: drivers.map((row) => ({ id: String(row._id), fixture: row.employeeId, license: row.licenseNumber, ownedCandidate: plan.drivers.some((item) => item.employeeId === row.employeeId && item.licenseNumber === row.licenseNumber) })),
    conductorUsers: users.map((row) => ({ id: String(row._id), fixture: plan.conductors.find((item) => item.email === row.email || item.mobile === row.mobile)?.employeeId || 'identity-collision', role: row.role, emailMatch: plan.conductors.some((item) => item.email === row.email), mobileMatch: plan.conductors.some((item) => item.mobile === row.mobile) })),
    conductors: conductors.map((row) => ({ id: String(row._id), fixture: row.employeeId, linkedUserId: String(row.userId), linkedUserRole: byId.get(String(row.userId))?.role || null, ownedCandidate: plan.conductors.some((item) => item.employeeId === row.employeeId) })),
    buses: buses.map((row) => {
      const schedule = plannedCrewByBus.get(row.busNumber);
      const expectedDriver = schedule && driverByEmployeeId.get(schedule.driverKey);
      const expectedConductor = schedule && conductorByEmployeeId.get(schedule.conductorKey);
      const assignmentCollision = Boolean(
        row.assignedDriverId && String(row.assignedDriverId) !== String(expectedDriver?._id)
        || row.assignedConductorId && String(row.assignedConductorId) !== String(expectedConductor?._id),
      );
      return { id: String(row._id), fixture: row.busNumber, registration: row.registrationNumber, category: row.busCategory, assignmentCollision, ownedCandidate: plan.buses.some((item) => item.busNumber === row.busNumber && item.registrationNumber === row.registrationNumber) };
    }),
    routes: routes.map((row) => ({ id: String(row._id), fixture: row.routeCode, stops: routeStops.find((item) => item.routeCode === row.routeCode)?.actual, ownedCandidate: plan.routes.some((item) => item.routeCode === row.routeCode) })),
    schedules: scheduleIdRows.map((row) => ({ id: String(row._id), travelDate: row.travelDate, departureTime: row.departureTime, status: row.status })),
  };
  const ownedConflicts = matched.drivers.filter((row) => !row.ownedCandidate).length
    + matched.conductorUsers.filter((row) => !row.emailMatch || !row.mobileMatch || row.role !== 'CONDUCTOR').length
    + matched.conductors.filter((row) => !row.ownedCandidate || row.linkedUserRole !== 'CONDUCTOR').length
    + matched.buses.filter((row) => !row.ownedCandidate || row.assignmentCollision).length;
  const expectedUniqueIndexes = {
    bus_types: ['typeName_1'],
    seats: ['busTypeId_1_seatNumber_1'],
    drivers: ['employeeId_1', 'licenseNumber_1'],
    users: ['email_1', 'mobile_1'],
    conductors: ['userId_1', 'employeeId_1'],
    buses: ['busNumber_1', 'registrationNumber_1'],
    routes: ['routeCode_1'],
    route_stops: ['routeId_1_stopOrder_1'],
  };
  const missingFixtureUniqueIndexes = Object.entries(expectedUniqueIndexes).flatMap(([name, required]) => {
    const found = new Set(indexes.find((entry) => entry.collection === name)?.indexes.filter((index) => index.unique).map((index) => index.name) || []);
    return required.filter((indexName) => !found.has(indexName)).map((indexName) => ({ collection: name, index: indexName }));
  });

  console.log(JSON.stringify({
    readOnly: true,
    target: fixtureSummary.target,
    connectedIdentity: { host: connection.host, port: Number(connection.port), database: connection.name, directConnection: connection.client?.options?.directConnection === true, autoIndex: false },
    collectionCounts,
    plannedCounts: { drivers: 5, conductorUsers: 5, conductors: 5, localBuses: 5, intercityBuses: 5, busTypes: 2, seats: 80, routes: 5, routeStops: 15, schedules: 5 },
    existingFixtureMatches: matched,
    seatCounts,
    scheduleConflicts: scheduleConflicts.map((row) => ({ id: String(row._id), busId: String(row.busId), driverId: String(row.driverId), conductorId: String(row.conductorId), travelDate: row.travelDate, departureTime: row.departureTime, arrivalTime: row.arrivalTime, status: row.status })),
    fixtureBookings: fixtureBookings.map((row) => ({ id: String(row._id), scheduleId: String(row.scheduleId), status: row.status })),
    expiredHeldSeats: expiredHolds.map((row) => ({ id: String(row._id), scheduleId: String(row.scheduleId), seatNumber: row.seatNumber, holdExpiresAt: row.holdExpiresAt })),
    indexes,
    missingFixtureUniqueIndexes,
    possibleOwnershipConflicts: ownedConflicts,
  }, null, 2));
} finally {
  if (connected) await mongoose.disconnect();
}
