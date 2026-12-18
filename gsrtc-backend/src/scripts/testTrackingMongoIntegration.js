import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { BusLocation } from '../models/BusLocation.js';
import { createTrackingService } from '../tracking/trackingService.js';

const host = '127.0.0.1';
const port = 27017;
const databaseName = `phase8_tracking_${randomUUID().replaceAll('-', '')}`;
assert.notEqual(databaseName, 'gsrtc_tracker');

const uri = `mongodb://${host}:${port}/${databaseName}`;
const ownIds = [];
const checks = [];
const check = async (name, callback) => {
  await callback();
  checks.push(name);
  console.log(`PASS ${name}`);
};

let connected = false;
try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, autoIndex: false });
  connected = true;

  assert.equal(mongoose.connection.host, host, 'connected MongoDB host must be loopback');
  assert.equal(mongoose.connection.port, port, 'connected MongoDB port must be local default');
  assert.equal(mongoose.connection.name, databaseName, 'active database must be this run’s unique scratch DB');
  assert.match(databaseName, /^phase8_tracking_[a-f0-9]{32}$/);
  const existing = await mongoose.connection.db.admin().listDatabases({ nameOnly: true });
  assert.equal(existing.databases.some(({ name }) => name === databaseName), false, 'scratch DB must not exist before any writes');

  await BusLocation.createIndexes();

  const conductorId = new mongoose.Types.ObjectId();
  const otherConductorId = new mongoose.Types.ObjectId();
  const schedules = [0, 1, 2].map((index) => ({
    _id: new mongoose.Types.ObjectId(),
    status: 'RUNNING',
    busId: { _id: new mongoose.Types.ObjectId(), busCategory: 'LOCAL', busNumber: `P8-${index}` },
    routeId: { routeName: `Scratch route ${index}`, source: 'Origin', destination: 'Destination' },
  }));
  const sessions = schedules.slice(0, 2).map((schedule) => ({
    _id: new mongoose.Types.ObjectId(),
    scheduleId: schedule._id,
    busId: schedule.busId._id,
    conductorId,
    status: 'ACTIVE',
  }));
  const scheduleById = new Map(schedules.map((schedule) => [String(schedule._id), schedule]));
  const sessionByScheduleId = new Map(sessions.map((session) => [String(session.scheduleId), session]));
  let clock = new Date();

  const service = createTrackingService({
    resolveAssignedSchedule: async ({ conductor, scheduleId }) => {
      if (String(conductor._id) !== String(conductorId)) return null;
      return scheduleById.get(String(scheduleId)) || null;
    },
    resolveActiveSession: async ({ conductor, schedule }) => {
      const session = sessionByScheduleId.get(String(schedule._id));
      return session && String(session.conductorId) === String(conductor._id) ? session : null;
    },
    saveLocation: async (location) => {
      const saved = await BusLocation.create(location);
      ownIds.push(saved._id);
      return saved;
    },
    listRunningSchedules: async () => schedules,
    findLatestLocation: (schedule) => BusLocation.findOne({
      scheduleId: schedule._id,
      busId: schedule.busId._id,
    }).sort({ timestamp: -1 }).lean(),
    clock: () => clock,
  });

  await check('active assigned LOCAL trip writes and reloads its persisted location', async () => {
    const schedule = schedules[0];
    clock = new Date(Date.now() - 3 * 60 * 1000);
    const saved = await service.updateLocation({
      conductor: { _id: conductorId, conductorType: 'LOCAL' },
      scheduleId: schedule._id,
      latitude: 23.0225,
      longitude: 72.5714,
    });
    const persisted = await BusLocation.findById(ownIds.at(-1)).lean();
    assert.equal(persisted.scheduleId.toString(), schedule._id.toString());
    assert.equal(persisted.busId.toString(), schedule.busId._id.toString());
    assert.equal(saved.locationStatus, 'CURRENT');
  });

  await check('Passenger snapshot reports persisted old location as STALE', async () => {
    clock = new Date();
    const snapshots = await service.listLocalBusLocations();
    const stale = snapshots.find(({ scheduleId }) => scheduleId === String(schedules[0]._id));
    const staleRecord = await BusLocation.findById(ownIds[0]).lean();
    assert.equal(staleRecord.latitude, 23.0225);
    assert.equal(stale.locationStatus, 'STALE');
    assert.notEqual(stale.location, null);
  });

  await check('new persisted update is CURRENT and an empty schedule is UNAVAILABLE', async () => {
    const schedule = schedules[1];
    const saved = await service.updateLocation({
      conductor: { _id: conductorId, conductorType: 'LOCAL' },
      scheduleId: schedule._id,
      latitude: 23.03,
      longitude: 72.58,
    });
    const snapshots = await service.listLocalBusLocations();
    const current = snapshots.find(({ scheduleId }) => scheduleId === String(schedule._id));
    const unavailable = snapshots.find(({ scheduleId }) => scheduleId === String(schedules[2]._id));
    assert.equal(saved.locationStatus, 'CURRENT');
    assert.equal(current.locationStatus, 'CURRENT');
    assert.deepEqual(current.location && [current.location.latitude, current.location.longitude], [23.03, 72.58]);
    assert.equal(unavailable.locationStatus, 'UNAVAILABLE');
    assert.equal(unavailable.location, null);
  });

  await check('a different conductor cannot persist a location for this assignment', async () => {
    const before = await BusLocation.countDocuments();
    await assert.rejects(
      service.updateLocation({
        conductor: { _id: otherConductorId, conductorType: 'LOCAL' },
        scheduleId: schedules[0]._id,
        latitude: 23,
        longitude: 72,
      }),
      { code: 'ASSIGNED_TRIP_NOT_FOUND' },
    );
    assert.equal(await BusLocation.countDocuments(), before);
  });

  console.log(`Scratch database verified: ${databaseName} at ${host}:${port}; only synthetic location records were written.`);
} finally {
  if (connected) {
    if (ownIds.length) await BusLocation.deleteMany({ _id: { $in: ownIds } });
    const remaining = ownIds.length ? await BusLocation.countDocuments({ _id: { $in: ownIds } }) : 0;
    if (remaining !== 0) throw new Error('Scratch tracking cleanup did not remove all run-owned location documents.');
    console.log(`Cleanup verified: ${ownIds.length} run-owned location records removed; database retained.`);
    await mongoose.disconnect();
  }
}

console.log(`\n${checks.length}/${checks.length} tracking MongoDB persistence checks passed.`);
