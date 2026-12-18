import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { Booking, BookingPassenger, BookingSeat, Bus, BusType, PaymentAttempt, Route, Schedule, Seat, Ticket, User } from '../models/index.js';
import { localDemoPnr } from '../bookings/bookingCreationService.js';
import { resolveMongoConfig } from '../config/dbConfig.js';

const runToken = randomUUID().replace(/-/g, '').slice(0, 12);
const databaseName = `gsrtc_scratch_${randomUUID().replace(/-/g, '')}`;
const previousEnv = Object.fromEntries(['NODE_ENV', 'DEMO_REVIEW_MODE', 'LOCAL_DEMO_BOOKINGS_ENABLED', 'ALLOW_LOCAL_SCRATCH_DB', 'LOCAL_SCRATCH_DATABASE', 'USE_LOCAL_DB', 'MONGODB_TARGET', 'MONGODB_URI', 'LOCAL_MONGODB_URI', 'JWT_SECRET'].map((key) => [key, process.env[key]]));
const records = { users: [], busTypes: [], buses: [], routes: [], schedules: [], seats: [] };
const knownPnrs = new Set();
const checks = [];
let safeToMutate = false;
let appServer;
let originalBookingSeatFind;

const check = (name, assertion) => {
  try {
    assertion();
    checks.push({ name, passed: true });
    console.log(`PASS ${name}`);
  } catch (error) {
    checks.push({ name, passed: false });
    console.error(`FAIL ${name}`);
    throw error;
  }
};

const closeServer = async () => {
  if (appServer?.listening) await new Promise((resolve) => appServer.close(resolve));
};

const request = async (baseUrl, path, { method = 'GET', token, body, idempotencyKey } = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { response, body: await response.json().catch(() => null) };
};

const addBookingPnr = (userId, key) => knownPnrs.add(localDemoPnr(userId, key));

async function cleanupOwnRecords() {
  if (!safeToMutate) return;
  const bookingIds = knownPnrs.size
    ? await Booking.find({ pnr: { $in: [...knownPnrs] } }).distinct('_id')
    : [];
  if (bookingIds.length) {
    await Promise.all([
      Ticket.deleteMany({ bookingId: { $in: bookingIds } }),
      PaymentAttempt.deleteMany({ bookingId: { $in: bookingIds } }),
      BookingSeat.deleteMany({ bookingId: { $in: bookingIds } }),
      BookingPassenger.deleteMany({ bookingId: { $in: bookingIds } }),
    ]);
    await Booking.deleteMany({ _id: { $in: bookingIds } });
  }
  for (const [key, model] of [
    ['seats', Seat], ['schedules', Schedule], ['routes', Route], ['buses', Bus], ['busTypes', BusType], ['users', User],
  ]) {
    if (records[key].length) await model.deleteMany({ _id: { $in: records[key] } });
  }
  const remainingBookings = knownPnrs.size ? await Booking.countDocuments({ pnr: { $in: [...knownPnrs] } }) : 0;
  const remainingUserFixtures = records.users.length ? await User.countDocuments({ _id: { $in: records.users } }) : 0;
  const remainingFixtures = await Promise.all([
    records.busTypes.length ? BusType.countDocuments({ _id: { $in: records.busTypes } }) : 0,
    records.buses.length ? Bus.countDocuments({ _id: { $in: records.buses } }) : 0,
    records.routes.length ? Route.countDocuments({ _id: { $in: records.routes } }) : 0,
    records.schedules.length ? Schedule.countDocuments({ _id: { $in: records.schedules } }) : 0,
    records.seats.length ? Seat.countDocuments({ _id: { $in: records.seats } }) : 0,
    bookingIds.length ? BookingPassenger.countDocuments({ bookingId: { $in: bookingIds } }) : 0,
    bookingIds.length ? BookingSeat.countDocuments({ bookingId: { $in: bookingIds } }) : 0,
    bookingIds.length ? PaymentAttempt.countDocuments({ bookingId: { $in: bookingIds } }) : 0,
    bookingIds.length ? Ticket.countDocuments({ bookingId: { $in: bookingIds } }) : 0,
  ]);
  if (remainingBookings !== 0 || remainingUserFixtures !== 0 || remainingFixtures.some((count) => count !== 0)) {
    throw new Error('Scratch cleanup verification failed.');
  }
}

try {
  if (!/^gsrtc_scratch_[a-f0-9]{32}$/.test(databaseName)) {
    throw new Error('Scratch database name failed its allowlist check.');
  }

  process.env.NODE_ENV = 'test';
  process.env.DEMO_REVIEW_MODE = 'true';
  process.env.LOCAL_DEMO_BOOKINGS_ENABLED = 'true';
  process.env.ALLOW_LOCAL_SCRATCH_DB = 'true';
  process.env.LOCAL_SCRATCH_DATABASE = databaseName;
  process.env.USE_LOCAL_DB = 'true';
  process.env.MONGODB_TARGET = 'local';
  process.env.JWT_SECRET = `phase4f-scratch-jwt-${runToken}-only-test-key`;

  const target = resolveMongoConfig(process.env);
  if (target.mode !== 'LOCAL_SCRATCH' || target.databaseName !== databaseName || target.uri !== `mongodb://127.0.0.1:27017/${databaseName}`) {
    throw new Error('Shared resolver did not accept the exact loopback scratch target; no connection attempted.');
  }

  await mongoose.connect(target.uri, {
    dbName: databaseName,
    directConnection: true,
    autoIndex: false,
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 5000,
  });

  const connection = mongoose.connection;
  if (
    connection.readyState !== 1 || connection.host !== '127.0.0.1' || connection.port !== 27017
    || connection.name !== databaseName || connection.name === 'gsrtc_tracker'
    || connection.client?.options?.directConnection !== true
  ) {
    throw new Error('Connected MongoDB target did not match the scratch-only allowlist.');
  }

  const databaseList = await connection.db.admin().command({
    listDatabases: 1,
    nameOnly: true,
    filter: { name: databaseName },
  });
  if (databaseList.databases.some((database) => database.name === databaseName)) {
    throw new Error('The generated scratch database already exists; refusing to write or clean it.');
  }
  safeToMutate = true;
  check('preflight verifies a fresh loopback scratch database before any write', () => {
    assert.equal(connection.host, '127.0.0.1');
    assert.equal(connection.port, 27017);
    assert.equal(connection.name, databaseName);
    assert.equal(connection.client.options.directConnection, true);
    assert.equal(databaseList.databases.some((database) => database.name === databaseName), false);
  });
  console.log(`Verified scratch database: ${databaseName} at 127.0.0.1:27017 (absent before writes).`);

  const [{ default: app }, { generateToken }] = await Promise.all([
    import('../server.js'),
    import('../middleware/auth.js'),
  ]);

  await Promise.all([
    User.createIndexes(), BusType.createIndexes(), Bus.createIndexes(), Route.createIndexes(), Schedule.createIndexes(),
    Seat.createIndexes(), Booking.createIndexes(), BookingPassenger.createIndexes(), BookingSeat.createIndexes(),
    PaymentAttempt.createIndexes(), Ticket.createIndexes(),
  ]);
  const seatIndexes = await BookingSeat.collection.indexes();
  check('scratch database has the unique schedule/seat reservation index', () => {
    assert.ok(seatIndexes.some((index) => index.unique === true && index.key.scheduleId === 1 && index.key.seatNumber === 1));
  });

  const suffix = runToken.toUpperCase();
  const userA = await User.create({
    email: `phase4f-${runToken}-a@example.test`, mobile: `6${String(100000000 + Number.parseInt(runToken.slice(0, 7), 16) % 900000000).padStart(9, '0')}`,
    passwordHash: 'scratch-only-not-used-for-login', role: 'USER', status: 'ACTIVE',
  });
  records.users.push(userA._id);
  const userB = await User.create({
    email: `phase4f-${runToken}-b@example.test`, mobile: `7${String(100000000 + Number.parseInt(runToken.slice(5), 16) % 900000000).padStart(9, '0')}`,
    passwordHash: 'scratch-only-not-used-for-login', role: 'USER', status: 'ACTIVE',
  });
  records.users.push(userB._id);

  const busType = await BusType.create({ typeName: `PHASE4F_${suffix}`, totalSeats: 2, layoutPattern: '1+2', amenities: [] });
  records.busTypes.push(busType._id);
  const bus = await Bus.create({
    busNumber: `F${suffix.slice(0, 9)}`, registrationNumber: `F${suffix.slice(0, 9)}R`, busName: `Phase 4F ${suffix}`,
    busTypeId: busType._id, busCategory: 'INTERCITY', status: 'ACTIVE',
  });
  records.buses.push(bus._id);
  const route = await Route.create({
    routeCode: `F${suffix.slice(0, 9)}`, routeName: `Phase 4F ${suffix}`, source: 'Scratch Origin', destination: 'Scratch Destination',
    distanceKm: 120, durationMinutes: 180, routeCategory: 'INTERCITY', status: 'ACTIVE',
  });
  records.routes.push(route._id);
  const travelDate = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const schedule = await Schedule.create({
    busId: bus._id, routeId: route._id, travelDate, departureTime: '23:00', arrivalTime: '02:00',
    baseFare: 125, totalSeats: 2, availableSeats: 2, status: 'SCHEDULED',
  });
  records.schedules.push(schedule._id);
  const seatRows = await Seat.create([
    { busTypeId: busType._id, seatNumber: '1A', rowIndex: 0, columnIndex: 0, deck: 'LOWER', seatCategory: 'SEATER' },
    { busTypeId: busType._id, seatNumber: '1B', rowIndex: 0, columnIndex: 1, deck: 'LOWER', seatCategory: 'SEATER' },
  ]);
  records.seats.push(...seatRows.map((row) => row._id));

  const tokenA = generateToken({ id: String(userA._id), role: 'USER' });
  const tokenB = generateToken({ id: String(userB._id), role: 'USER' });
  appServer = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { appServer.once('listening', resolve); appServer.once('error', reject); });
  const baseUrl = `http://127.0.0.1:${appServer.address().port}`;
  const path = '/api/v1/bookings/local-demo';
  const config = await request(baseUrl, '/api/v1/bookings/config');
  check('booking config enables demo only after verified scratch connection', () => {
    assert.equal(config.response.status, 200);
    assert.equal(config.body.data.localDemoEnabled, true);
  });

  const firstKey = `req_${runToken}_first_booking_0001`;
  addBookingPnr(userA._id, firstKey);
  const firstInput = {
    scheduleId: String(schedule._id),
    seats: [{ seatNumber: '1A', fullName: 'Scratch Passenger A', age: 28, gender: 'Other', mobile: '9876543210', email: `owner-${runToken}@example.test` }],
  };
  let productionConfig;
  let productionAttempt;
  try {
    process.env.NODE_ENV = 'production';
    productionConfig = await request(baseUrl, '/api/v1/bookings/config');
    productionAttempt = await request(baseUrl, path, { method: 'POST', token: tokenA, body: firstInput, idempotencyKey: firstKey });
  } finally {
    process.env.NODE_ENV = 'test';
  }
  const preEnableBookingCount = await Booking.countDocuments({ pnr: localDemoPnr(userA._id, firstKey) });
  check('production rejects demo booking even with the flag and local scratch connection enabled', () => {
    assert.equal(productionConfig.body.data.localDemoEnabled, false);
    assert.equal(productionAttempt.response.status, 404);
    assert.equal(preEnableBookingCount, 0);
  });
  let disabledFlagAttempt;
  try {
    process.env.LOCAL_DEMO_BOOKINGS_ENABLED = 'false';
    disabledFlagAttempt = await request(baseUrl, path, { method: 'POST', token: tokenA, body: firstInput, idempotencyKey: firstKey });
  } finally {
    process.env.LOCAL_DEMO_BOOKINGS_ENABLED = 'true';
  }
  check('disabled flag rejects the route before any booking write', () => {
    assert.equal(disabledFlagAttempt.response.status, 404);
    assert.equal(preEnableBookingCount, 0);
  });
  const anonymous = await request(baseUrl, path, { method: 'POST', body: firstInput, idempotencyKey: firstKey });
  check('booking creation route requires authentication', () => assert.equal(anonymous.response.status, 401));

  const first = await request(baseUrl, path, { method: 'POST', token: tokenA, body: firstInput, idempotencyKey: firstKey });
  const firstId = first.body?.data?.id;
  check('authenticated local-demo booking persists server-priced unpaid booking and seat details', () => {
    assert.equal(first.response.status, 201);
    assert.equal(first.body.data.status, 'PENDING');
    assert.equal(first.body.data.bookingMode, 'LOCAL_DEMO');
    assert.equal(first.body.data.paymentStatus, 'UNPAID');
    assert.equal(first.body.data.totalAmount, 125);
    assert.equal(first.body.data.seats[0], '1A');
    assert.ok(firstId);
  });
  const persisted = await Booking.findById(firstId).lean();
  const persistedSeats = await BookingSeat.find({ bookingId: firstId }).lean();
  const paymentAttemptCount = await PaymentAttempt.countDocuments({ bookingId: firstId });
  const ticketCount = await Ticket.countDocuments({ bookingId: firstId });
  check('persisted status has no payment attempt or ticket', () => {
    assert.equal(persisted.status, 'PENDING');
    assert.equal(persisted.bookingMode, 'LOCAL_DEMO');
    assert.equal(persistedSeats.length, 1);
    assert.equal(persistedSeats[0].status, 'HELD');
    assert.equal(paymentAttemptCount, 0);
    assert.equal(ticketCount, 0);
  });

  const retry = await request(baseUrl, path, { method: 'POST', token: tokenA, body: firstInput, idempotencyKey: firstKey });
  const firstPnrCount = await Booking.countDocuments({ pnr: localDemoPnr(userA._id, firstKey) });
  check('same passenger retry returns the same persisted booking', () => {
    assert.equal(retry.response.status, 200);
    assert.equal(retry.body.data.id, firstId);
    assert.equal(firstPnrCount, 1);
  });

  const unauthenticatedRead = await request(baseUrl, `/api/v1/bookings/${firstId}`);
  const otherOwnerRead = await request(baseUrl, `/api/v1/bookings/${firstId}`, { token: tokenB });
  check('booking detail requires auth and enforces passenger ownership', () => {
    assert.equal(unauthenticatedRead.response.status, 401);
    assert.equal(otherOwnerRead.response.status, 404);
  });

  const expiredAt = new Date(Date.now() - 120_000);
  await Booking.updateOne({ _id: firstId }, { $set: { holdExpiresAt: expiredAt } });
  const firstSeatRow = await BookingSeat.findOne({ bookingId: firstId }).select('_id').lean();
  if (firstSeatRow) await BookingSeat.deleteOne({ _id: firstSeatRow._id }); // Simulate the TTL monitor deleting this run's expired hold.
  const expiredRetry = await request(baseUrl, path, { method: 'POST', token: tokenA, body: firstInput, idempotencyKey: firstKey });
  check('expired idempotent retry remains expired after its TTL seat row disappears', () => {
    assert.equal(expiredRetry.response.status, 409);
    assert.match(expiredRetry.body.message, /hold expired/i);
  });
  assert.equal((await Booking.findById(firstId).lean()).status, 'EXPIRED');

  const rebookKey = `req_${runToken}_rebook_0002`;
  addBookingPnr(userB._id, rebookKey);
  const rebook = await request(baseUrl, path, {
    method: 'POST', token: tokenB, idempotencyKey: rebookKey,
    body: { ...firstInput, seats: [{ ...firstInput.seats[0], fullName: 'Scratch Passenger B', email: `rebook-${runToken}@example.test` }] },
  });
  check('another passenger can claim the seat after the expired hold is removed', () => {
    assert.equal(rebook.response.status, 201);
    assert.equal(rebook.body.data.seats[0], '1A');
  });

  const raceKeyA = `req_${runToken}_race_a_0003`;
  const raceKeyB = `req_${runToken}_race_b_0004`;
  addBookingPnr(userA._id, raceKeyA);
  addBookingPnr(userB._id, raceKeyB);
  const originalFind = BookingSeat.find;
  let releaseReads;
  const readBarrier = new Promise((resolve) => { releaseReads = resolve; });
  let waitingReads = 0;
  BookingSeat.find = function gatedSeatRead(filter, ...args) {
    const query = originalFind.call(this, filter, ...args);
    if (String(filter?.scheduleId) !== String(schedule._id)) return query;
    return {
      select(projection) { query.select(projection); return this; },
      async lean(...leanArgs) {
        const rows = await query.lean(...leanArgs);
        waitingReads += 1;
        if (waitingReads === 2) releaseReads();
        await readBarrier;
        return rows;
      },
    };
  };
  let race;
  try {
    race = await Promise.all([
      request(baseUrl, path, {
        method: 'POST', token: tokenA, idempotencyKey: raceKeyA,
        body: { ...firstInput, seats: [{ ...firstInput.seats[0], seatNumber: '1B', fullName: 'Race Passenger A', email: `race-a-${runToken}@example.test` }] },
      }),
      request(baseUrl, path, {
        method: 'POST', token: tokenB, idempotencyKey: raceKeyB,
        body: { ...firstInput, seats: [{ ...firstInput.seats[0], seatNumber: '1B', fullName: 'Race Passenger B', email: `race-b-${runToken}@example.test` }] },
      }),
    ]);
  } finally {
    BookingSeat.find = originalFind;
  }
  check('overlapping concurrent requests yield one booking and one unique-index conflict', () => {
    assert.deepEqual(race.map((result) => result.response.status).sort(), [201, 409]);
  });
  const raceBookings = await Booking.find({ pnr: { $in: [localDemoPnr(userA._id, raceKeyA), localDemoPnr(userB._id, raceKeyB)] } }).lean();
  const raceSeats = await BookingSeat.find({ scheduleId: schedule._id, seatNumber: '1B' }).lean();
  const racePassengers = await BookingPassenger.find({ fullName: { $in: ['Race Passenger A', 'Race Passenger B'] } }).lean();
  check('losing seat reservation rolls back only its booking/passenger rows', () => {
    assert.equal(raceBookings.length, 1);
    assert.equal(raceSeats.length, 1);
    assert.equal(racePassengers.length, 1);
    assert.equal(String(raceSeats[0].bookingId), String(raceBookings[0]._id));
  });

} catch {
  console.error('Scratch integration test aborted or failed; diagnostic details were suppressed.');
  process.exitCode = 1;
} finally {
  await closeServer().catch(() => {});
  if (originalBookingSeatFind) BookingSeat.find = originalBookingSeatFind;
  try {
    if (safeToMutate) {
      await cleanupOwnRecords();
      console.log('PASS cleanup removed only this run\'s records from the verified scratch database.');
    }
  } catch {
    console.error('Scratch cleanup verification failed; no other database was targeted.');
    process.exitCode = 1;
  }
  await mongoose.disconnect().catch(() => {});
  for (const [key, value] of Object.entries(previousEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

if (!process.exitCode) console.log(`\n${checks.filter((check) => check.passed).length}/${checks.length} scratch MongoDB checks passed; database identity: ${databaseName}.`);
