import { createHash, randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { validateAdminPassword } from '../utils/adminBootstrap.js';

export const DEMO_FLEET_PREFIX = 'DEMO2';
const SEAT_COUNT = 40;
const ROLLBACK_ORDER = ['Schedule', 'RouteStop', 'Route', 'Bus', 'Conductor', 'User', 'Driver', 'Seat', 'BusType'];

const objectIdFor = (value) => createHash('sha256').update(value).digest('hex').slice(0, 24);
const futureDate = (now, days) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
const asId = (value) => String(value?._id ?? value);
const stable = (value) => value && typeof value === 'object' && typeof value.toHexString === 'function'
  ? value.toHexString()
  : value instanceof Date ? value.toISOString() : value;
const valueMatches = (actual, expected) => {
  if (expected instanceof Date) return new Date(actual).getTime() === expected.getTime();
  if (expected && typeof expected === 'object' && !Array.isArray(expected) && typeof expected.toHexString !== 'function') {
    return Object.entries(expected).every(([key, value]) => valueMatches(actual?.[key], value));
  }
  if (Array.isArray(expected)) return Array.isArray(actual) && expected.length === actual.length && expected.every((value, index) => valueMatches(actual[index], value));
  return String(stable(actual) ?? '') === String(stable(expected) ?? '');
};
const fixtureKeyText = (key) => JSON.stringify(key, (_name, value) => stable(value));
const passwordHashFingerprint = (passwordHash) => createHash('sha256').update(String(passwordHash)).digest('hex');
const findOne = async (Model, filter, session) => {
  let query = Model.findOne(filter, null, { session });
  if (query?.session && session) query = query.session(session);
  if (query?.lean) query = query.lean();
  return query;
};
const findById = async (Model, id, session) => {
  let query = Model.findById(id, null, { session });
  if (query?.session && session) query = query.session(session);
  if (query?.lean) query = query.lean();
  return query;
};
const makeConflict = (collection, key) => new Error(`DEMO2 fixture conflict in ${collection} for ${fixtureKeyText(key)}; record is not proven to belong to this seed journal with the expected fixture values.`);

export const buildDemoFleetPlan = (now = new Date()) => {
  const busTypes = ['LOCAL', 'INTERCITY'].map((category) => ({
    key: category,
    typeName: `${DEMO_FLEET_PREFIX} ${category} 40 SEAT`,
    totalSeats: SEAT_COUNT,
    layoutPattern: '2+2',
    amenities: ['Demo fixture'],
  }));
  const seats = busTypes.flatMap((busType) => Array.from({ length: SEAT_COUNT }, (_, index) => ({
    busTypeKey: busType.key,
    seatNumber: `${Math.floor(index / 4) + 1}${String.fromCharCode(65 + (index % 4))}`,
    rowIndex: Math.floor(index / 4) + 1,
    columnIndex: (index % 4) + 1,
    deck: 'LOWER',
    seatCategory: 'SEATER',
  })));
  const drivers = Array.from({ length: 5 }, (_, index) => {
    const serial = String(index + 1).padStart(2, '0');
    return {
      employeeId: `${DEMO_FLEET_PREFIX}-D-${serial}`,
      fullName: `Demo Driver ${serial}`,
      phone: `780000${String(1000 + index)}`,
      licenseNumber: `${DEMO_FLEET_PREFIX}-LIC-${serial}`,
      licenseExpiry: new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000),
      experienceYears: 5 + index,
      status: 'ACTIVE',
    };
  });
  const conductors = Array.from({ length: 5 }, (_, index) => {
    const serial = String(index + 1).padStart(2, '0');
    return {
      employeeId: `${DEMO_FLEET_PREFIX}-C-${serial}`,
      fullName: `Demo Conductor ${serial}`,
      phone: `790000${String(1000 + index)}`,
      email: `demo2-conductor-${serial}@example.test`,
      mobile: `790000${String(1000 + index)}`,
      conductorType: index < 3 ? 'LOCAL' : 'INTERCITY',
      status: 'ACTIVE',
    };
  });
  const buses = ['LOCAL', 'INTERCITY'].flatMap((category) => Array.from({ length: 5 }, (_, index) => {
    const serial = String(index + 1).padStart(2, '0');
    return {
      busNumber: `${DEMO_FLEET_PREFIX}-${category === 'LOCAL' ? 'L' : 'I'}-${serial}`,
      registrationNumber: `GJ${DEMO_FLEET_PREFIX}${category === 'LOCAL' ? 'L' : 'I'}${serial}`,
      busName: `Demo ${category} Bus ${serial}`,
      busTypeKey: category,
      busCategory: category,
      status: 'ACTIVE',
      currentCrowdStatus: 'LOW',
    };
  }));
  const routes = Array.from({ length: 5 }, (_, index) => {
    const serial = String(index + 1).padStart(2, '0');
    const category = index < 3 ? 'LOCAL' : 'INTERCITY';
    const source = `Demo ${category} Origin ${serial}`;
    const destination = `Demo ${category} Destination ${serial}`;
    return {
      routeCode: `${DEMO_FLEET_PREFIX}-${category === 'LOCAL' ? 'L' : 'I'}R-${serial}`,
      routeName: `Demo ${category} Route ${serial}`,
      source,
      destination,
      distanceKm: category === 'LOCAL' ? 18 : 120,
      durationMinutes: category === 'LOCAL' ? 45 : 150,
      routeCategory: category,
      status: 'ACTIVE',
      stops: [
        { stopName: source, stopOrder: 1, distanceFromSourceKm: 0, minutesFromPrevStop: 0, fareFromSource: 0 },
        { stopName: `Demo Midpoint ${serial}`, stopOrder: 2, distanceFromSourceKm: category === 'LOCAL' ? 9 : 60, minutesFromPrevStop: category === 'LOCAL' ? 20 : 70, fareFromSource: category === 'LOCAL' ? 20 : 60 },
        { stopName: destination, stopOrder: 3, distanceFromSourceKm: category === 'LOCAL' ? 18 : 120, minutesFromPrevStop: category === 'LOCAL' ? 25 : 80, fareFromSource: category === 'LOCAL' ? 40 : 120 },
      ],
    };
  });
  const schedules = [0, 1, 2, 5, 6].map((busIndex, index) => {
    const category = index < 3 ? 'LOCAL' : 'INTERCITY';
    const serial = String(index + 1).padStart(2, '0');
    return {
      _id: objectIdFor(`${DEMO_FLEET_PREFIX}-SCHEDULE-${serial}`),
      busKey: buses[busIndex].busNumber,
      routeKey: routes[index].routeCode,
      driverKey: drivers[index].employeeId,
      conductorKey: conductors[index].employeeId,
      travelDate: futureDate(now, 7),
      departureTime: `${String(9 + index).padStart(2, '0')}:00`,
      arrivalTime: `${String(10 + index).padStart(2, '0')}:30`,
      baseFare: category === 'LOCAL' ? 40 : 125,
      status: 'SCHEDULED',
    };
  });
  return { busTypes, seats, drivers, conductors, buses, routes, schedules };
};

const insertOwned = async ({ Model, collection, key, lookupFilter, expected, initialValues = expected, session, journal, idFactory, secretCheck = null }) => {
  const existing = await findOne(Model, lookupFilter, session);
  if (existing) {
    const existingEntry = journal.findInsert(collection, key);
    if (!journal.ownsInsert(collection, key, existing._id) || !valueMatches(existing, expected) || (secretCheck && !secretCheck(existing, existingEntry))) {
      throw makeConflict(collection, key);
    }
    return existing;
  }

  let entry = journal.findInsert(collection, key);
  const id = entry?._id || idFactory();
  const document = { _id: id, ...initialValues };
  const journalExpected = Object.fromEntries(Object.entries(expected).filter(([field]) => field !== 'passwordHash'));
  if (expected.passwordHash) journalExpected.passwordHashFingerprint = passwordHashFingerprint(expected.passwordHash);
  if (entry && !valueMatches(entry.expected, journalExpected)) throw makeConflict(collection, key);
  if (!entry) {
    await journal.recordInsertIntent({ collection, fixtureKey: key, _id: id, expected: journalExpected });
  }
  const createdRows = await Model.create([document], { session });
  const created = Array.isArray(createdRows) ? createdRows[0] : createdRows;
  if (!created?._id || asId(created._id) !== asId(id)) throw new Error(`DEMO2 insert did not preserve its journaled _id in ${collection}.`);
  await journal.recordInserted({ collection, fixtureKey: key, _id: created._id, expected: journalExpected });
  return created;
};

const readProbe = async (Model, session) => {
  let query = Model.findOne({ typeName: '__DEMO2_TRANSACTION_CAPABILITY_PROBE__' }, null, { session });
  if (query?.session) query = query.session(session);
  if (query?.lean) query = query.lean();
  await query;
};

const supportsTransactions = async (models) => {
  const admin = models.BusType.db?.db?.admin?.();
  if (!admin?.command) throw new Error('Cannot verify MongoDB transaction support; no seed writes were attempted.');
  const hello = await admin.command({ hello: 1 });
  return Boolean(hello?.setName || hello?.msg === 'isdbgrid');
};

export const rollbackDemoFleetRun = async (models, journal) => {
  const conflicts = [];
  const blockedBusIds = new Set();
  const assignments = journal.getAssignmentEntries().slice().reverse();
  for (const entry of assignments) {
    const current = await findById(models.Bus, entry.busId);
    if (!current) continue;
    if (valueMatches(current, entry.prior)) continue;
    if (!valueMatches(current, entry.expected)) {
      blockedBusIds.add(asId(entry.busId));
      conflicts.push({ collection: 'buses', fixtureKey: entry.fixtureKey, reason: 'assignment changed after this run' });
      continue;
    }
    const result = await models.Bus.updateOne({ _id: entry.busId, ...entry.expected }, { $set: entry.prior });
    if ((result.matchedCount ?? result.n ?? 0) !== 1) {
      const after = await findById(models.Bus, entry.busId);
      if (!after || !valueMatches(after, entry.prior)) {
        blockedBusIds.add(asId(entry.busId));
        conflicts.push({ collection: 'buses', fixtureKey: entry.fixtureKey, reason: 'assignment changed during rollback' });
      }
    }
  }

  const entries = journal.getInsertedEntries().slice().reverse().sort((left, right) => (
    ROLLBACK_ORDER.indexOf(left.collection) - ROLLBACK_ORDER.indexOf(right.collection)
  ));
  for (const entry of entries) {
    if (entry.collection === 'Bus' && blockedBusIds.has(asId(entry._id))) continue;
    const Model = models[entry.collection];
    if (!Model) {
      conflicts.push({ collection: entry.collection, fixtureKey: entry.fixtureKey, reason: 'model unavailable during rollback' });
      continue;
    }
    const current = await findById(Model, entry._id);
    if (!current) continue;
    const expected = entry.expected || {};
    const fixtureExpected = Object.fromEntries(Object.entries(expected).filter(([field]) => field !== 'passwordHashFingerprint'));
    const secretOk = entry.collection !== 'User'
      || Boolean(current.passwordHash && expected.passwordHashFingerprint === passwordHashFingerprint(current.passwordHash));
    if (!valueMatches(current, fixtureExpected) || !secretOk) {
      conflicts.push({ collection: entry.collection, fixtureKey: entry.fixtureKey, reason: 'record changed after this run' });
      continue;
    }
    const dependencyChecks = {
      BusType: [[models.Seat, { busTypeId: entry._id }], [models.Bus, { busTypeId: entry._id }]],
      Driver: [[models.Schedule, { driverId: entry._id }], [models.Bus, { assignedDriverId: entry._id }]],
      User: [[models.Conductor, { userId: entry._id }]],
      Conductor: [[models.Schedule, { conductorId: entry._id }], [models.Bus, { assignedConductorId: entry._id }]],
      Bus: [[models.Schedule, { busId: entry._id }]],
      Route: [[models.Schedule, { routeId: entry._id }], [models.RouteStop, { routeId: entry._id }]],
    }[entry.collection] || [];
    let referenced = false;
    for (const [Dependent, filter] of dependencyChecks) {
      if (Dependent && await Dependent.exists(filter)) { referenced = true; break; }
    }
    if (entry.collection === 'Schedule' && await models.Booking.exists({ scheduleId: entry._id })) referenced = true;
    if (referenced) {
      conflicts.push({ collection: entry.collection, fixtureKey: entry.fixtureKey, reason: 'record has dependent data; left untouched' });
      continue;
    }
    const filter = { _id: entry._id, ...fixtureExpected, ...(entry.collection === 'User' ? { passwordHash: current.passwordHash } : {}) };
    const deleted = await Model.deleteOne(filter);
    if ((deleted.deletedCount ?? deleted.n ?? 0) !== 1) {
      conflicts.push({ collection: entry.collection, fixtureKey: entry.fixtureKey, reason: 'record changed during rollback' });
    }
  }
  return { rolledBack: conflicts.length === 0, conflicts };
};

export const seedDemoFleet = async (models, {
  now = new Date(),
  passwordProvider = null,
  journal,
  sessionFactory = () => models.BusType.db.startSession(),
  idFactory = () => new mongoose.Types.ObjectId(),
  transactionCapability = () => supportsTransactions(models),
} = {}) => {
  if (!journal || typeof journal.begin !== 'function') throw new Error('A durable run-specific DEMO2 write-ahead journal is required.');
  if (typeof sessionFactory !== 'function') throw new Error('A MongoDB session factory is required; untransactional seeding is disabled.');
  if (typeof transactionCapability !== 'function' || !(await transactionCapability())) throw new Error('MongoDB transactions are unavailable; refusing to start DEMO2 writes.');
  const plan = buildDemoFleetPlan(now);
  const result = { databaseRecords: { drivers: 5, conductors: 5, conductorUsers: 5, buses: 10, busTypes: 2, seats: 80, routes: 5, routeStops: 15, schedules: 5 } };
  await journal.begin();
  let session;
  try {
    session = await sessionFactory();
  } catch (error) {
    await journal.markState('rolled-back');
    throw error;
  }
  if (!session || typeof session.withTransaction !== 'function') {
    await journal.markState('rolled-back');
    await session?.endSession?.();
    throw new Error('MongoDB transactions are required; no seed writes were attempted.');
  }
  const passwordCache = new Map();
  let transactionSucceeded = false;
  try {
    await session.withTransaction(async () => {
      await readProbe(models.BusType, session);
      const busTypes = new Map();
      for (const item of plan.busTypes) {
        const expected = { typeName: item.typeName, totalSeats: item.totalSeats, layoutPattern: item.layoutPattern, amenities: item.amenities };
        const record = await insertOwned({ Model: models.BusType, collection: 'BusType', key: { typeName: item.typeName }, lookupFilter: { typeName: item.typeName }, expected, session, journal, idFactory });
        if (Number(record.totalSeats) !== SEAT_COUNT) throw new Error(`Demo bus type ${item.typeName} must have ${SEAT_COUNT} seats.`);
        busTypes.set(item.key, record);
      }

      for (const item of plan.seats) {
        const busType = busTypes.get(item.busTypeKey);
        const key = { busTypeId: busType._id, seatNumber: item.seatNumber };
        const expected = { ...key, rowIndex: item.rowIndex, columnIndex: item.columnIndex, deck: item.deck, seatCategory: item.seatCategory };
        await insertOwned({ Model: models.Seat, collection: 'Seat', key, lookupFilter: key, expected, session, journal, idFactory });
      }
      for (const [key, busType] of busTypes) {
        let countQuery = models.Seat.countDocuments({ busTypeId: busType._id });
        if (countQuery?.session) countQuery = countQuery.session(session);
        const count = await countQuery;
        if (Number(count) !== Number(busType.totalSeats)) throw new Error(`Demo ${key} bus type has ${count}/${busType.totalSeats} seats; refusing to seed schedules.`);
      }

      const drivers = new Map();
      for (const item of plan.drivers) {
        const key = { employeeId: item.employeeId };
        const expected = { ...item };
        const record = await insertOwned({ Model: models.Driver, collection: 'Driver', key, lookupFilter: { $or: [key, { licenseNumber: item.licenseNumber }] }, expected, session, journal, idFactory });
        drivers.set(item.employeeId, record);
      }

      const conductors = new Map();
      for (const item of plan.conductors) {
        const userKey = { email: item.email };
        const userExpected = { email: item.email, mobile: item.mobile, role: 'CONDUCTOR', status: 'ACTIVE' };
        let user = await findOne(models.User, { $or: [{ email: item.email }, { mobile: item.mobile }] }, session);
        if (user) {
          const userEntry = journal.findInsert('User', userKey);
          if (!journal.ownsInsert('User', userKey, user._id)
            || !valueMatches(user, userExpected)
            || !user.passwordHash
            || userEntry?.expected?.passwordHashFingerprint !== passwordHashFingerprint(user.passwordHash)) throw makeConflict('User', userKey);
        } else {
          if (typeof passwordProvider !== 'function') throw new Error(`A hidden initial password is required for new demo conductor ${item.employeeId}.`);
          let password = passwordCache.get(item.email);
          if (!password) {
            password = await passwordProvider(item);
            if (!validateAdminPassword(password)) throw new Error(`Initial password for ${item.employeeId} does not meet the existing account password policy.`);
            if ([...passwordCache.values()].includes(password)) throw new Error('Each demo conductor must have a distinct initial password.');
            passwordCache.set(item.email, password);
          }
          const expected = { ...userExpected, passwordHash: await bcrypt.hash(password, 10) };
          user = await insertOwned({
            Model: models.User,
            collection: 'User',
            key: userKey,
            lookupFilter: { $or: [{ email: item.email }, { mobile: item.mobile }] },
            expected,
            session,
            journal,
            idFactory,
            secretCheck: (record, entry) => Boolean(record.passwordHash && entry?.expected?.passwordHashFingerprint === passwordHashFingerprint(record.passwordHash)),
          });
        }
        const conductor = plan.conductors.find(({ employeeId }) => employeeId === item.employeeId);
        const profileKey = { employeeId: conductor.employeeId };
        const profileExpected = { userId: user._id, employeeId: conductor.employeeId, fullName: conductor.fullName, phone: conductor.phone, conductorType: conductor.conductorType, status: conductor.status };
        const profile = await insertOwned({ Model: models.Conductor, collection: 'Conductor', key: profileKey, lookupFilter: { $or: [profileKey, { userId: user._id }] }, expected: profileExpected, session, journal, idFactory });
        conductors.set(item.employeeId, profile);
      }

      const buses = new Map();
      for (const item of plan.buses) {
        const type = busTypes.get(item.busTypeKey);
        const key = { busNumber: item.busNumber };
        const expected = { ...key, registrationNumber: item.registrationNumber, busName: item.busName, busTypeId: type._id, busCategory: item.busCategory, status: item.status, currentCrowdStatus: item.currentCrowdStatus };
        const bus = await insertOwned({ Model: models.Bus, collection: 'Bus', key, lookupFilter: { $or: [key, { registrationNumber: item.registrationNumber }] }, expected, initialValues: { ...expected, assignedDriverId: null, assignedConductorId: null }, session, journal, idFactory });
        buses.set(item.busNumber, bus);
      }

      const routes = new Map();
      for (const item of plan.routes) {
        const key = { routeCode: item.routeCode };
        const expected = { routeCode: item.routeCode, routeName: item.routeName, source: item.source, destination: item.destination, distanceKm: item.distanceKm, durationMinutes: item.durationMinutes, routeCategory: item.routeCategory, status: item.status };
        const route = await insertOwned({ Model: models.Route, collection: 'Route', key, lookupFilter: key, expected, session, journal, idFactory });
        routes.set(item.routeCode, route);
        for (const stop of item.stops) {
          const stopKey = { routeId: route._id, stopOrder: stop.stopOrder };
          await insertOwned({ Model: models.RouteStop, collection: 'RouteStop', key: stopKey, lookupFilter: stopKey, expected: { ...stopKey, ...stop }, session, journal, idFactory });
        }
      }

      for (const item of plan.schedules) {
        const bus = buses.get(item.busKey);
        const route = routes.get(item.routeKey);
        const driver = drivers.get(item.driverKey);
        const conductor = conductors.get(item.conductorKey);
        const scheduleKey = { _id: new mongoose.Types.ObjectId(item._id) };
        const conflictFilters = [
          { travelDate: item.travelDate, busId: bus._id, _id: { $ne: scheduleKey._id } },
          { travelDate: item.travelDate, driverId: driver._id, _id: { $ne: scheduleKey._id } },
          { travelDate: item.travelDate, conductorId: conductor._id, _id: { $ne: scheduleKey._id } },
        ];
        for (const conflictFilter of conflictFilters) {
          if (await findOne(models.Schedule, conflictFilter, session)) throw makeConflict('Schedule assignment', { schedule: item._id, resource: conflictFilter });
        }
        const scheduleExpected = { ...scheduleKey, busId: bus._id, routeId: route._id, driverId: driver._id, conductorId: conductor._id, travelDate: item.travelDate, departureTime: item.departureTime, arrivalTime: item.arrivalTime, baseFare: item.baseFare, totalSeats: SEAT_COUNT, availableSeats: SEAT_COUNT, status: item.status };
        const existingSchedule = await findOne(models.Schedule, scheduleKey, session);
        if (existingSchedule) {
          if (!journal.ownsInsert('Schedule', scheduleKey, existingSchedule._id) || !valueMatches(existingSchedule, scheduleExpected)) throw makeConflict('Schedule', scheduleKey);
          const bookingQuery = models.Booking.exists({ scheduleId: existingSchedule._id });
          const booked = bookingQuery?.session ? await bookingQuery.session(session) : await bookingQuery;
          if (booked) throw new Error(`DEMO2 schedule ${item._id} has a booking; refusing to modify it.`);
        } else {
          await insertOwned({ Model: models.Schedule, collection: 'Schedule', key: scheduleKey, lookupFilter: scheduleKey, expected: scheduleExpected, session, journal, idFactory: () => scheduleKey._id });
        }

        const fixtureKey = { busNumber: item.busKey };
        const prior = { assignedDriverId: null, assignedConductorId: null };
        const expected = { assignedDriverId: driver._id, assignedConductorId: conductor._id };
        const current = await findById(models.Bus, bus._id, session);
        if (valueMatches(current, expected)) {
          if (!journal.ownsAssignment('Bus', fixtureKey, bus._id, prior, expected)) throw makeConflict('Bus assignment', fixtureKey);
        } else if (!valueMatches(current, prior)) {
          throw makeConflict('Bus assignment', fixtureKey);
        } else {
          await journal.recordAssignmentIntent({ collection: 'Bus', fixtureKey, busId: bus._id, prior, expected });
          const updateQuery = { _id: bus._id, ...prior };
          const updated = await models.Bus.updateOne(updateQuery, { $set: expected }, { session });
          if ((updated.matchedCount ?? updated.n ?? 0) !== 1) throw makeConflict('Bus assignment', fixtureKey);
          await journal.recordAssignmentApplied({ collection: 'Bus', fixtureKey, busId: bus._id, prior, expected });
        }
      }
    }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
    transactionSucceeded = true;
    await journal.markState('committed');
    return result;
  } catch (error) {
    if (transactionSucceeded) {
      const rollback = await rollbackDemoFleetRun(models, journal);
      await journal.markState(rollback.rolledBack ? 'rolled-back' : 'rollback-incomplete');
      if (!rollback.rolledBack) throw new AggregateError([error], 'DEMO2 transaction completion was uncertain and exact-ID rollback found concurrent changes. Manual review is required.');
    } else {
      const rollback = await rollbackDemoFleetRun(models, journal);
      await journal.markState(rollback.rolledBack ? 'rolled-back' : 'rollback-incomplete');
      if (!rollback.rolledBack) throw new AggregateError([error], 'DEMO2 transaction failed and exact-ID rollback found concurrent changes. Manual review is required.');
    }
    throw error;
  } finally {
    await session.endSession?.();
  }
};
