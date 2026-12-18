import assert from 'node:assert/strict';
import { createTrackingService, getLocationFreshness, TrackingError } from './trackingService.js';

let passed = 0;
const check = (name, fn) => { fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); };
const now = new Date('2026-10-12T12:00:00.000Z');
const conductor = { _id: 'conductor-1' };
const schedule = { _id: 'schedule-1', status: 'RUNNING', busId: { _id: 'bus-1', busCategory: 'LOCAL', busNumber: 'LOCAL-101' }, routeId: { _id: 'route-1', routeName: 'L1', source: 'Ahmedabad', destination: 'Isanpur' } };
const session = { _id: 'session-1', scheduleId: 'schedule-1', busId: 'bus-1', conductorId: 'conductor-1' };
const saved = [];
const service = (overrides = {}) => createTrackingService({
  resolveAssignedSchedule: async () => schedule,
  resolveActiveSession: async () => session,
  saveLocation: async (record) => { saved.push(record); return record; },
  listRunningSchedules: async () => [schedule],
  findLatestLocation: async () => null,
  clock: () => now,
  ...overrides,
});

const update = await service().updateLocation({ conductor, scheduleId: 'schedule-1', latitude: 23.0225, longitude: 72.5714, speedKmh: 42.36 });
check('valid location persists server-associated bus, schedule, active session, speed, and server timestamp', () => {
  assert.equal(update.busId, 'bus-1'); assert.equal(update.scheduleId, 'schedule-1');
  assert.equal(saved.at(-1).trackingSessionId, 'session-1'); assert.equal(saved.at(-1).timestamp, now);
  assert.equal(saved.at(-1).latitude, 23.0225); assert.equal(saved.at(-1).longitude, 72.5714);
  assert.equal(saved.at(-1).speedKmh, 42.4); assert.equal(update.speedKmh, 42.4);
});

for (const [latitude, longitude, label] of [
  ['23.02', 72.57, 'string latitude'], [23.02, '72.57', 'string longitude'], [91, 0, 'latitude above range'], [-91, 0, 'latitude below range'], [0, 181, 'longitude above range'], [0, -181, 'longitude below range'], [Number.NaN, 0, 'non-finite coordinate'], [null, 72, 'missing coordinate'],
]) {
  let error;
  try { await service().updateLocation({ conductor, scheduleId: 'schedule-1', latitude, longitude }); } catch (caught) { error = caught; }
  check(`rejects ${label} before persistence`, () => { assert.ok(error instanceof TrackingError); assert.equal(error.status, 400); });
}

let unauthorizedError;
try {
  await service({ resolveAssignedSchedule: async () => null }).updateLocation({ conductor, scheduleId: 'schedule-other', latitude: 23, longitude: 72 });
} catch (caught) { unauthorizedError = caught; }
check('unassigned or unauthorized schedule is rejected without location persistence', () => {
  assert.equal(unauthorizedError?.status, 404);
});

let associationError;
try {
  await service({ resolveAssignedSchedule: async () => ({ ...schedule, _id: 'another-schedule' }) })
    .updateLocation({ conductor, scheduleId: 'schedule-1', latitude: 23, longitude: 72 });
} catch (caught) { associationError = caught; }
check('schedule mismatch is rejected instead of trusting a client bus identifier', () => assert.equal(associationError?.code, 'ACTIVE_ASSIGNED_TRIP_REQUIRED'));

let inactiveError;
try {
  await service({ resolveAssignedSchedule: async () => ({ ...schedule, status: 'COMPLETED' }) })
    .updateLocation({ conductor, scheduleId: 'schedule-1', latitude: 23, longitude: 72 });
} catch (caught) { inactiveError = caught; }
check('location update is rejected after assigned schedule is no longer running', () => assert.equal(inactiveError?.code, 'ACTIVE_ASSIGNED_TRIP_REQUIRED'));

let sessionError;
try {
  await service({ resolveActiveSession: async () => null }).updateLocation({ conductor, scheduleId: 'schedule-1', latitude: 23, longitude: 72 });
} catch (caught) { sessionError = caught; }
check('running schedule without its active owned tracking session cannot receive a location', () => assert.equal(sessionError?.code, 'ACTIVE_TRACKING_SESSION_REQUIRED'));

let wrongOwnerSessionError;
try {
  await service({ resolveActiveSession: async () => ({ ...session, conductorId: 'conductor-other' }) })
    .updateLocation({ conductor, scheduleId: 'schedule-1', latitude: 23, longitude: 72 });
} catch (caught) { wrongOwnerSessionError = caught; }
check('tracking session associated with another conductor is rejected', () => assert.equal(wrongOwnerSessionError?.code, 'ACTIVE_TRACKING_SESSION_REQUIRED'));

check('freshness distinguishes current, stale, and unavailable locations', () => {
  assert.equal(getLocationFreshness({ timestamp: new Date(now.getTime() - 10_000) }, now), 'CURRENT');
  assert.equal(getLocationFreshness({ timestamp: new Date(now.getTime() - 3 * 60_000) }, now), 'STALE');
  assert.equal(getLocationFreshness(null, now), 'UNAVAILABLE');
});

const listService = service({
  listRunningSchedules: async () => [schedule, { ...schedule, _id: 'intercity-1', busId: { ...schedule.busId, busCategory: 'INTERCITY' } }, { ...schedule, _id: 'scheduled-1', status: 'SCHEDULED' }],
  findLatestLocation: async (item) => item._id === 'schedule-1' ? { scheduleId: 'schedule-1', busId: 'bus-1', latitude: 23.1, longitude: 72.6, timestamp: new Date(now.getTime() - 3 * 60_000) } : null,
});
const snapshots = await listService.listLocalBusLocations();
check('Passenger snapshot associates latest coordinates to the running local schedule and reports stale data', () => {
  assert.equal(snapshots.length, 1); assert.equal(snapshots[0].scheduleId, 'schedule-1');
  assert.equal(snapshots[0].locationStatus, 'STALE'); assert.equal(snapshots[0].location.latitude, 23.1);
});

const mismatchedLocationService = service({
  findLatestLocation: async () => ({ scheduleId: 'other-schedule', busId: 'other-bus', latitude: 23, longitude: 72, timestamp: now }),
});
const unavailable = await mismatchedLocationService.listLocalBusLocations();
check('missing or mismatched bus/schedule location is unavailable', () => { assert.equal(unavailable[0].locationStatus, 'UNAVAILABLE'); assert.equal(unavailable[0].location, null); });

process.stdout.write(`\nTracking service checks: ${passed}/${passed} passed.\n`);
