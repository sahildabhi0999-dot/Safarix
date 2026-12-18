import assert from 'node:assert/strict';
import { applyLocalNetwork } from './localNetworkUtils.js';
import { LOCAL_ROUTES, findRoutesBetween, getAllLocalStopNames, getRouteSummary } from '../data/localRoutes.js';
import { LOCAL_BUSES, getLocalBusesForRoute } from '../data/localBuses.js';

assert.equal(LOCAL_ROUTES.length, 0, 'no hardcoded local routes');
assert.equal(LOCAL_BUSES.length, 0, 'no hardcoded local buses');

const stops = (...names) => names.map((name, i) => ({ stopId: `S${i}`, name, minutesFromPrev: i ? 5 : 0 }));
const result = applyLocalNetwork({
  routes: [
    { routeId: 'L1', origin: 'A', destination: 'C', keyStops: ['A', 'B', 'C'], stops: stops('A', 'B', 'C') },
    { routeId: 'BAD', stops: stops('only-one') },
  ],
  buses: [{ busId: 'B1', routeId: 'L1', busNumber: 'B1' }, { busId: 'B2', routeId: 'BAD', busNumber: 'B2' }, { busId: 'B3', routeId: 'GONE', busNumber: 'B3' }],
}, LOCAL_ROUTES, LOCAL_BUSES);

assert.deepEqual(result, { routes: 1, buses: 1 });
assert.equal(getRouteSummary(LOCAL_ROUTES[0]), 'A \u2192 B \u2192 C');
assert.deepEqual(getAllLocalStopNames(), ['A', 'B', 'C']);
assert.equal(findRoutesBetween('A', 'C').length, 1);
assert.equal(findRoutesBetween('C', 'A').length, 0);
assert.equal(getLocalBusesForRoute('L1')[0].initialStopIndex, 0);

applyLocalNetwork(null, LOCAL_ROUTES, LOCAL_BUSES);
assert.equal(LOCAL_ROUTES.length, 0);
process.stdout.write('Local network checks: passed.\n');
