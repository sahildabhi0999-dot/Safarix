import assert from 'node:assert/strict';
import { createTrackingHandlers } from './trackingController.js';
import { TrackingError } from '../tracking/trackingService.js';

let passed = 0;
const check = (name, fn) => { fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); };
function response() {
  return {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

let updateArgs;
const service = {
  async updateLocation(args) { updateArgs = args; return { busId: 'assigned-bus', scheduleId: args.scheduleId, latitude: args.latitude, longitude: args.longitude, locationStatus: 'CURRENT' }; },
  async listLocalBusLocations() { return [{ scheduleId: 'schedule-1', locationStatus: 'UNAVAILABLE', location: null }]; },
};
const conductor = { _id: 'conductor-1' };
const handlers = createTrackingHandlers({ service, resolveConductor: async () => conductor });
const req = { params: { id: 'schedule-1' }, body: { latitude: 23, longitude: 72, busId: 'attacker-selected-bus' } };
const updateRes = response();
await handlers.updateAssignedTripLocation(req, updateRes);
check('location API returns persisted snapshot using assigned schedule and ignores client bus ID', () => {
  assert.equal(updateRes.statusCode, 201); assert.equal(updateRes.body.data.busId, 'assigned-bus');
  assert.equal(updateArgs.scheduleId, 'schedule-1'); assert.equal(updateArgs.conductor, conductor);
  assert.equal(Object.hasOwn(updateArgs, 'busId'), false);
});

let unauthorizedCalls = 0;
const unauthorizedHandler = createTrackingHandlers({
  service: { ...service, async updateLocation() { unauthorizedCalls += 1; } },
  resolveConductor: async () => null,
});
const unauthorizedRes = response();
await unauthorizedHandler.updateAssignedTripLocation(req, unauthorizedRes);
check('missing active conductor identity is rejected before location persistence', () => { assert.equal(unauthorizedRes.statusCode, 403); assert.equal(unauthorizedCalls, 0); });

const invalidHandler = createTrackingHandlers({
  service: { ...service, async updateLocation() { throw new TrackingError(400, 'INVALID_COORDINATES'); } },
  resolveConductor: async () => conductor,
});
const invalidRes = response();
await invalidHandler.updateAssignedTripLocation({ ...req, body: { latitude: 91, longitude: 72 } }, invalidRes);
check('malformed coordinate API response is a safe 400', () => { assert.equal(invalidRes.statusCode, 400); assert.equal(invalidRes.body.code, 'INVALID_COORDINATES'); });

const listRes = response();
await handlers.listLocalBusLocations({}, listRes);
check('Passenger tracking API returns location freshness snapshots', () => {
  assert.equal(listRes.statusCode, 200); assert.equal(listRes.body.count, 1);
  assert.equal(listRes.body.data[0].locationStatus, 'UNAVAILABLE');
});

process.stdout.write(`\nTracking controller checks: ${passed}/${passed} passed.\n`);
