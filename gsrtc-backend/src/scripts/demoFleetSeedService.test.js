import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Bus, BusType, Conductor, Driver, Route, RouteStop, Schedule, Seat, User } from '../models/index.js';
import { buildDemoFleetPlan, rollbackDemoFleetRun, seedDemoFleet } from './demoFleetSeedService.js';
import { DemoFleetSeedJournal } from './demoFleetSeedJournal.js';
import { resolveDemoFleetSeedTarget } from './demoFleetSeedTarget.js';

const fixedNow = new Date('2026-10-13T12:00:00.000Z');
const plan = buildDemoFleetPlan(fixedNow);
assert.equal(plan.drivers.length, 5);
assert.equal(plan.conductors.length, 5);
assert.equal(plan.buses.filter(({ busCategory }) => busCategory === 'LOCAL').length, 5);
assert.equal(plan.buses.filter(({ busCategory }) => busCategory === 'INTERCITY').length, 5);
assert.equal(plan.schedules.length, 5);
assert.ok(plan.schedules.every(({ travelDate }) => travelDate > fixedNow.toISOString().slice(0, 10)));
assert.equal(plan.seats.length, 80);
assert.equal(plan.routes.reduce((count, route) => count + route.stops.length, 0), 15);
assert.deepEqual(plan.schedules.map(({ _id }) => _id), buildDemoFleetPlan(fixedNow).schedules.map(({ _id }) => _id));
console.log('PASS target counts, future dates, complete 40-seat layouts, stops, and stable schedule fixture IDs');

const approvedScratch = `gsrtc_scratch_${'d'.repeat(32)}`;
const targetConfig = {
  NODE_ENV: 'test', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local',
  ALLOW_LOCAL_SCRATCH_DB: 'true', LOCAL_SCRATCH_DATABASE: approvedScratch,
};
assert.throws(() => resolveDemoFleetSeedTarget({}), /explicit USE_LOCAL_DB or MONGODB_TARGET/);
assert.throws(() => resolveDemoFleetSeedTarget({ NODE_ENV: 'development', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local' }), /ALLOW_MAIN_LOCAL_DB|LOCAL_SCRATCH/);
const mainSeedConfig = { NODE_ENV: 'development', USE_LOCAL_DB: 'true', MONGODB_TARGET: 'local', ALLOW_MAIN_LOCAL_DB: 'true', ALLOW_MAIN_DEMO_FLEET_SEED: 'true', LOCAL_MONGODB_URI: 'mongodb://127.0.0.1:27017/gsrtc_tracker' };
assert.throws(() => resolveDemoFleetSeedTarget({ ...mainSeedConfig, ALLOW_MAIN_DEMO_FLEET_SEED: 'false' }), /dedicated development main-database seed opt-in/);
assert.equal(resolveDemoFleetSeedTarget(mainSeedConfig).databaseName, 'gsrtc_tracker');
assert.throws(() => resolveDemoFleetSeedTarget({ NODE_ENV: 'development', USE_LOCAL_DB: 'false', MONGODB_TARGET: 'atlas', MONGODB_URI: 'mongodb+srv:\/\/example.invalid/db' }), /LOCAL_SCRATCH/);
assert.throws(() => resolveDemoFleetSeedTarget({ ...targetConfig, LOCAL_SCRATCH_DATABASE: 'gsrtc_scratch_invalid' }), /unique gsrtc_scratch_/);
assert.throws(() => resolveDemoFleetSeedTarget({ ...targetConfig, NODE_ENV: 'production' }), /development or test/);
assert.equal(resolveDemoFleetSeedTarget(targetConfig).databaseName, approvedScratch);
console.log('PASS seeder target rejects missing, main, remote, malformed, and production configurations before connection');

const ids = {
  user: new mongoose.Types.ObjectId(),
  busType: new mongoose.Types.ObjectId(),
  driver: new mongoose.Types.ObjectId(),
  conductor: new mongoose.Types.ObjectId(),
  bus: new mongoose.Types.ObjectId(),
  route: new mongoose.Types.ObjectId(),
};
const schemaDocs = [
  new User({ email: 'schema@example.test', mobile: '9876543210', passwordHash: 'hash', role: 'CONDUCTOR' }),
  new BusType({ typeName: 'Demo Schema Type', totalSeats: 40, layoutPattern: '2+2' }),
  new Seat({ busTypeId: ids.busType, seatNumber: '1A', rowIndex: 1, columnIndex: 1 }),
  new Driver({ employeeId: 'DEMO2-D-01', fullName: 'Demo Driver', phone: '9876543210', licenseNumber: 'DEMO2-LIC-01' }),
  new Conductor({ userId: ids.user, employeeId: 'DEMO2-C-01', fullName: 'Demo Conductor', phone: '9876543210', conductorType: 'LOCAL' }),
  new Bus({ busNumber: 'DEMO2-L-01', registrationNumber: 'GJDEMO2L01', busName: 'Demo Bus', busTypeId: ids.busType, busCategory: 'LOCAL' }),
  new Route({ routeCode: 'DEMO2-LR-01', routeName: 'Demo Route', source: 'A', destination: 'B', distanceKm: 10, durationMinutes: 30, routeCategory: 'LOCAL' }),
  new RouteStop({ routeId: ids.route, stopName: 'Demo Stop', stopOrder: 1 }),
  new Schedule({ busId: ids.bus, routeId: ids.route, driverId: ids.driver, conductorId: ids.conductor, travelDate: '2026-10-20', departureTime: '09:00', arrivalTime: '09:30', baseFare: 10, totalSeats: 40, availableSeats: 40 }),
];
for (const doc of schemaDocs) await doc.validate();
assert.match(new Conductor({ employeeId: 'NO-USER', fullName: 'Missing User', phone: '9876543210' }).validateSync().message, /userId/);
console.log('PASS seed document shapes validate against existing model schemas and required conductor link');

const journalPersistedStates = [];
const journal = new DemoFleetSeedJournal({ version: 1, databaseName: 'gsrtc_tracker', runId: 'DEMO2-test-run', status: 'new', lastCommitted: false, inserts: [], assignments: [], events: [] }, async (state) => {
  journalPersistedStates.push(JSON.parse(JSON.stringify(state, (_key, value) => value && typeof value.toHexString === 'function' ? value.toHexString() : value)));
});
const journaledId = new mongoose.Types.ObjectId();
await journal.begin();
await journal.recordInsertIntent({ collection: 'User', fixtureKey: { email: 'demo@example.test' }, _id: journaledId, expected: { email: 'demo@example.test', passwordHash: 'MUST_NOT_BE_JOURNALED' } });
await journal.recordInserted({ collection: 'User', fixtureKey: { email: 'demo@example.test' }, _id: journaledId, expected: { email: 'demo@example.test' } });
await journal.recordAssignmentIntent({ collection: 'Bus', fixtureKey: { busNumber: 'DEMO2-L-01' }, busId: 'bus-id', prior: { assignedDriverId: null, assignedConductorId: null }, expected: { assignedDriverId: 'driver-id', assignedConductorId: 'conductor-id' } });
await journal.recordAssignmentApplied({ collection: 'Bus', fixtureKey: { busNumber: 'DEMO2-L-01' }, busId: 'bus-id', prior: { assignedDriverId: null, assignedConductorId: null }, expected: { assignedDriverId: 'driver-id', assignedConductorId: 'conductor-id' } });
assert.equal(journal.ownsInsert('User', { email: 'demo@example.test' }, journaledId), false);
await journal.markState('committed');
assert.equal(journal.ownsInsert('User', { email: 'demo@example.test' }, journaledId), true);
assert.equal(String(journal.getInsertedEntries()[0]._id), String(journaledId));
assert.deepEqual(journal.getAssignmentEntries()[0].prior, { assignedDriverId: null, assignedConductorId: null });
assert.ok(!JSON.stringify(journalPersistedStates).includes('MUST_NOT_BE_JOURNALED'));
console.log('PASS write-ahead journal records actual IDs and assignment before/after values without password hashes');

const valueMatches = (actual, expected) => {
  if (expected && typeof expected === 'object' && !Array.isArray(expected) && typeof expected.toHexString !== 'function') {
    return Object.entries(expected).every(([key, value]) => valueMatches(actual?.[key], value));
  }
  if (Array.isArray(expected)) return Array.isArray(actual) && expected.length === actual.length && expected.every((value, index) => valueMatches(actual[index], value));
  return String(expected?._id ?? expected) === String(actual?._id ?? actual);
};
const stableJson = (value) => JSON.stringify(value, (_key, item) => item && typeof item.toHexString === 'function' ? item.toHexString() : item);
const matches = (row, filter) => {
  if (filter.$or) return filter.$or.some((clause) => matches(row, clause));
  return Object.entries(filter).every(([key, value]) => (
    value && typeof value === 'object' && Object.hasOwn(value, '$ne')
      ? !valueMatches(row?.[key], value.$ne)
      : valueMatches(row?.[key], value)
  ));
};
class MemoryModel {
  constructor(name, control) { this.name = name; this.rows = []; this.sequence = 0; this.control = control; }
  async findOne(filter, _projection, options = {}) {
    options.session?.assertRead?.();
    return this.rows.find((row) => matches(row, filter)) || null;
  }
  async findById(id, _projection, options = {}) {
    options.session?.assertRead?.();
    return this.rows.find((row) => String(row._id) === String(id)) || null;
  }
  async create(documents) {
    const values = Array.isArray(documents) ? documents : [documents];
    const created = values.map((value) => {
      const record = { ...value, _id: value._id || `${this.name}-${++this.sequence}` };
      this.rows.push(record);
      return record;
    });
    if (this.control.failCreate === this.name) { this.control.failCreate = null; throw new Error(`injected ${this.name} write failure`); }
    return Array.isArray(documents) ? created : created[0];
  }
  async updateOne(filter, update) {
    const row = this.rows.find((item) => matches(item, filter));
    if (!row) return { matchedCount: 0, modifiedCount: 0 };
    Object.assign(row, update.$set || {});
    if (this.control.failAssignment && this.name === 'Bus') { this.control.failAssignment = false; throw new Error('injected assignment write failure'); }
    return { matchedCount: 1, modifiedCount: 1 };
  }
  async deleteOne(filter) {
    const index = this.rows.findIndex((row) => matches(row, filter));
    if (index < 0) return { deletedCount: 0 };
    this.rows.splice(index, 1);
    return { deletedCount: 1 };
  }
  async countDocuments(filter = {}) { return this.rows.filter((row) => matches(row, filter)).length; }
  async exists(filter) { return this.rows.find((row) => matches(row, filter)) || null; }
}
class MemoryJournal {
  constructor() { this.status = 'new'; this.lastCommitted = false; this.inserts = []; this.assignments = []; this.current = { inserts: [], assignments: [] }; }
  async begin() { this.status = 'running'; this.current = { inserts: [], assignments: [] }; }
  async recordInsertIntent(entry) {
    if (!this.findInsert(entry.collection, entry.fixtureKey)) this.inserts.push({ ...entry, inserted: false });
  }
  async recordInserted(entry) {
    const row = this.findInsert(entry.collection, entry.fixtureKey);
    row.inserted = true;
    this.current.inserts.push(row);
  }
  async recordAssignmentIntent(entry) {
    if (!this.assignments.some((row) => row.collection === entry.collection && stableJson(row.fixtureKey) === stableJson(entry.fixtureKey))) this.assignments.push({ ...entry, applied: false });
  }
  async recordAssignmentApplied(entry) {
    const row = this.assignments.find((item) => item.collection === entry.collection && stableJson(item.fixtureKey) === stableJson(entry.fixtureKey));
    row.applied = true;
    this.current.assignments.push(row);
  }
  async markState(status) { this.status = status; if (status === 'committed') this.lastCommitted = true; }
  findInsert(collection, key) { return this.inserts.find((row) => row.collection === collection && stableJson(row.fixtureKey) === stableJson(key)) || null; }
  ownsInsert(collection, key, id) { const row = this.findInsert(collection, key); return this.lastCommitted && Boolean(row?.inserted && String(row._id) === String(id)); }
  ownsAssignment(collection, key, id, prior, expected) { const row = this.assignments.find((item) => item.collection === collection && stableJson(item.fixtureKey) === stableJson(key)); return this.lastCommitted && Boolean(row?.applied && String(row.busId) === String(id) && stableJson(row.prior) === stableJson(prior) && stableJson(row.expected) === stableJson(expected)); }
  getInsertedEntries() { return this.current.inserts.map(({ collection, fixtureKey, _id, expected }) => ({ collection, fixtureKey, _id, expected })); }
  getAssignmentEntries() { return this.current.assignments.map(({ collection, fixtureKey, busId, prior, expected }) => ({ collection, fixtureKey, busId, prior, expected })); }
}
const createMemoryState = () => {
  const control = { failCreate: null, failAssignment: false, transactionsAvailable: true };
  const names = ['Bus', 'BusType', 'Booking', 'Conductor', 'Driver', 'Route', 'RouteStop', 'Schedule', 'Seat', 'User'];
  const models = Object.fromEntries(names.map((name) => [name, new MemoryModel(name, control)]));
  models.Booking.exists = models.Booking.exists.bind(models.Booking);
  const sessionFactory = async () => {
    const session = {
      assertRead() { if (!control.transactionsAvailable) throw new Error('Transaction numbers are only allowed on a replica set member or mongos'); },
      async withTransaction(callback) {
      const snapshot = Object.fromEntries(names.map((name) => [name, structuredClone(models[name].rows)]));
      const sequences = Object.fromEntries(names.map((name) => [name, models[name].sequence]));
      try { await callback(session); } catch (error) {
        for (const name of names) { models[name].rows = snapshot[name]; models[name].sequence = sequences[name]; }
        throw error;
      }
      },
      async endSession() {},
    };
    return session;
  };
  return { models, control, sessionFactory };
};
const fixturePasswordProvider = (() => {
  const prompts = [];
  const provider = async ({ employeeId }) => { prompts.push(employeeId); return `Demo-${employeeId}-SafePass1!`; };
  provider.prompts = prompts;
  return provider;
})();
const runSeed = (state, journal, passwordProvider = fixturePasswordProvider, extra = {}) => seedDemoFleet(state.models, { now: fixedNow, passwordProvider, journal, sessionFactory: state.sessionFactory, transactionCapability: async () => true, ...extra });
const initialCounts = (state) => Object.fromEntries(Object.entries(state.models).map(([key, model]) => [key, model.rows.length]));

const unrelated = createMemoryState();
const unrelatedDriver = await unrelated.models.Driver.create([{ employeeId: 'UNRELATED-DRIVER', licenseNumber: 'UNRELATED-LIC' }]);
await unrelated.models.Booking.create(Array.from({ length: 5 }, (_, index) => ({ _id: `existing-booking-${index + 1}`, scheduleId: `unrelated-schedule-${index + 1}`, pnr: `EXIST${index + 1}`, status: 'CONFIRMED' })));
const originalBookings = structuredClone(unrelated.models.Booking.rows);
const duplicateJournal = new MemoryJournal();
const first = await runSeed(unrelated, duplicateJournal);
const afterFirst = initialCounts(unrelated);
const second = await runSeed(unrelated, duplicateJournal);
assert.deepEqual(initialCounts(unrelated), afterFirst);
assert.equal(afterFirst.Driver, 6);
assert.equal(afterFirst.Conductor, 5);
assert.equal(afterFirst.User, 5);
assert.equal(afterFirst.Bus, 10);
assert.equal(afterFirst.Schedule, 5);
assert.equal(afterFirst.Booking, 5);
assert.equal(first.databaseRecords.drivers, 5);
assert.deepEqual(second.databaseRecords, first.databaseRecords);
assert.equal(fixturePasswordProvider.prompts.length, 5);
assert.ok(unrelated.models.Driver.rows.includes(unrelatedDriver[0]));
assert.equal(unrelatedDriver[0].employeeId, 'UNRELATED-DRIVER');
assert.deepEqual(unrelated.models.Booking.rows, originalBookings, 'all five existing bookings remain byte-for-byte unchanged');
console.log('PASS duplicate run is idempotent and does not alter unrelated records');

for (const phase of ['BusType', 'Seat', 'Driver', 'User', 'Conductor', 'Bus', 'Route', 'RouteStop', 'Schedule', 'Assignment']) {
  const state = createMemoryState();
  if (phase === 'Assignment') state.control.failAssignment = true;
  else state.control.failCreate = phase;
  const journal = new MemoryJournal();
  await assert.rejects(runSeed(state, journal), /injected .* write failure/);
  assert.deepEqual(initialCounts(state), Object.fromEntries(Object.keys(state.models).map((name) => [name, 0])), `phase ${phase} rolled back its mock transaction`);
}
console.log('PASS failure at every document and assignment write phase is rolled back atomically');

const txUnavailable = createMemoryState();
let sessionOpened = false;
await assert.rejects(runSeed(txUnavailable, new MemoryJournal(), fixturePasswordProvider, {
  transactionCapability: async () => false,
  sessionFactory: async () => { sessionOpened = true; return txUnavailable.sessionFactory(); },
}), /transactions are unavailable/);
assert.deepEqual(initialCounts(txUnavailable), Object.fromEntries(Object.keys(txUnavailable.models).map((name) => [name, 0])));
assert.equal(sessionOpened, false, 'transaction support is rejected before opening a session or writing');
console.log('PASS unsupported transaction environment fails before opening a session or writing');

const conflictState = createMemoryState();
await conflictState.models.BusType.create([{ typeName: 'DEMO2 LOCAL 40 SEAT', totalSeats: 40, layoutPattern: '2+2', amenities: ['not this run'] }]);
const conflictBefore = initialCounts(conflictState);
await assert.rejects(runSeed(conflictState, new MemoryJournal()), /fixture conflict/);
assert.deepEqual(initialCounts(conflictState), conflictBefore);
assert.deepEqual(conflictState.models.BusType.rows[0].amenities, ['not this run']);
console.log('PASS pre-existing fixture-key row without matching run ownership is a nonmutating conflict');

const rollbackState = createMemoryState();
const rollbackJournal = new MemoryJournal();
const rollbackUnrelatedRoute = (await rollbackState.models.Route.create([{ routeCode: 'UNRELATED-ROUTE', source: 'X', destination: 'Y' }]))[0];
const rollbackExistingBookings = await rollbackState.models.Booking.create(Array.from({ length: 5 }, (_, index) => ({ _id: `keep-booking-${index + 1}`, scheduleId: `keep-schedule-${index + 1}`, pnr: `KEEP${index + 1}`, status: 'CONFIRMED' })));
await runSeed(rollbackState, rollbackJournal);
const rollbackResult = await rollbackDemoFleetRun(rollbackState.models, rollbackJournal);
assert.equal(rollbackResult.rolledBack, true);
assert.deepEqual(initialCounts(rollbackState), { Bus: 0, BusType: 0, Booking: 5, Conductor: 0, Driver: 0, Route: 1, RouteStop: 0, Schedule: 0, Seat: 0, User: 0 });
assert.ok(rollbackState.models.Route.rows.includes(rollbackUnrelatedRoute));
assert.deepEqual(rollbackState.models.Booking.rows, rollbackExistingBookings);
console.log('PASS exact journaled IDs and assignments roll back in reverse dependency order');

const concurrentState = createMemoryState();
const concurrentJournal = new MemoryJournal();
await runSeed(concurrentState, concurrentJournal);
const concurrentBus = concurrentState.models.Bus.rows.find(({ busNumber }) => busNumber === 'DEMO2-L-01');
concurrentBus.assignedDriverId = 'concurrent-user-change';
const concurrentRollback = await rollbackDemoFleetRun(concurrentState.models, concurrentJournal);
assert.equal(concurrentRollback.rolledBack, false);
assert.equal(concurrentBus.assignedDriverId, 'concurrent-user-change');
assert.ok(concurrentState.models.Bus.rows.includes(concurrentBus));
assert.ok(concurrentRollback.conflicts.some(({ reason }) => reason.includes('assignment changed')));
console.log('PASS rollback preserves a concurrently changed bus assignment and its bus record');

console.log('19/19 source-level scenarios passed, including 10 injected write-phase failures (mocks/in-memory only; no database connection).');
