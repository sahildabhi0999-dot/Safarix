import assert from 'node:assert/strict';
import { findLocalBusLocation } from './trackingApi.js';

const snapshot = { busNumber: 'LOCAL-101', locationStatus: 'CURRENT', location: { latitude: 23.0225, longitude: 72.5714, timestamp: '2026-10-12T12:00:00.000Z' } };
assert.equal(findLocalBusLocation([snapshot], 'local-101'), snapshot);
assert.equal(findLocalBusLocation([{ ...snapshot, locationStatus: 'STALE' }], 'LOCAL-101').locationStatus, 'STALE');
assert.equal(findLocalBusLocation([{ busNumber: 'LOCAL-101', locationStatus: 'UNAVAILABLE', location: null }], 'LOCAL-101').location, null);
assert.equal(findLocalBusLocation([snapshot], 'LOCAL-999'), null);
assert.equal(findLocalBusLocation([snapshot], ''), null);
process.stdout.write('Passenger tracking API utility checks: 5/5 passed.\n');
