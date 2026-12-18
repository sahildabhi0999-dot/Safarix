import assert from 'node:assert/strict';
import { buildLocations, keyStopsFor, rankPopularRoutes } from './searchMeta.js';

assert.deepEqual(buildLocations([{ source: 'Surat', destination: 'Ahmedabad' }, { source: 'surat ', destination: 'Vadodara' }], [{ stopName: 'Anand' }, { stopName: '' }]), ['Ahmedabad', 'Anand', 'Surat', 'Vadodara']);
assert.deepEqual(buildLocations(), []);

const routes = new Map([['r1', { source: 'A', destination: 'B', distanceKm: 100, durationMinutes: 120 }], ['r2', { source: 'C', destination: 'D', distanceKm: 50, durationMinutes: 60 }]]);
const schedules = [
  { routeId: 'r1', baseFare: 300, departureTime: '09:00', arrivalTime: '11:00' }, { routeId: 'r1', baseFare: 250, departureTime: '06:00', arrivalTime: '08:10' },
  { routeId: 'r2', baseFare: 100, departureTime: '07:00' }, { routeId: 'gone', baseFare: 1, departureTime: '01:00' },
];
const ranked = rankPopularRoutes(schedules, routes, 6);
assert.equal(ranked.length, 2);
assert.equal(ranked[0].routeId, 'r1');
assert.equal(ranked[0].departures, 2);
assert.equal(ranked[0].startingFare, 250);
assert.equal(ranked[0].firstDeparture, '06:00');
assert.equal(ranked[0].firstArrival, '08:10');
assert.equal(rankPopularRoutes(schedules, routes, 1).length, 1);

assert.deepEqual(keyStopsFor(['a', 'b']), ['a', 'b']);
assert.deepEqual(keyStopsFor(['a', 'b', 'c', 'd', 'e']), ['a', 'c', 'e']);
process.stdout.write('Search meta checks: passed.\n');
