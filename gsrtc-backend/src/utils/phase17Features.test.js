import assert from 'node:assert/strict';
import { buildCrowdReading, crowdLevelFor } from './crowdLevel.js';
import { validateGroupRequest } from './groupRequestValidation.js';
import { locationFreshness } from './liveStatus.js';
import { createPasswordResetService, hashResetToken } from './passwordResetService.js';

let n = 0; const ok = (name, fn) => Promise.resolve(fn()).then(() => { n += 1; console.log(`ok - ${name}`); });

await ok('crowd levels', () => {
  assert.deepEqual([0, 39, 40, 69, 70, 99, 100].map(crowdLevelFor), ['LOW', 'LOW', 'MEDIUM', 'MEDIUM', 'HIGH', 'HIGH', 'FULL']);
  assert.equal(buildCrowdReading(28, 56).occupancyPercentage, 50);
  assert.equal(buildCrowdReading(80, 56).crowdLevel, 'FULL');
  assert.ok(buildCrowdReading(-1, 56).error);
  assert.ok(buildCrowdReading(5, 0).error);
});

const NOW = new Date('2026-10-10T10:00:00');
const group = { organization: 'ABC College', contactPerson: 'Ravi', phone: '9876543210', email: 'r@abc.edu', passengerCount: 45, travelDate: '2026-11-01', requestedBuses: 1 };
await ok('group request validation', () => {
  assert.ok(validateGroupRequest(group, NOW).data);
  assert.ok(validateGroupRequest({ ...group, passengerCount: 3 }, NOW).error);
  assert.ok(validateGroupRequest({ ...group, travelDate: '2026-10-01' }, NOW).error);
  assert.ok(validateGroupRequest({ ...group, email: 'x' }, NOW).error);
});

const makeStore = () => {
  const user = { _id: 'u1', email: 'a@b.com', hash: null, expires: null, password: 'old' };
  return {
    user,
    findActiveUserByEmail: async (e) => (e === 'a@b.com' ? user : null),
    saveResetToken: async (_id, hash, expires) => { user.hash = hash; user.expires = expires; },
    findUserByResetHash: async (hash, now) => (user.hash === hash && user.expires > now ? user : null),
    setPassword: async (_id, ph) => { user.password = ph; user.hash = null; user.expires = null; },
  };
};
const svc = (store, now) => createPasswordResetService(store, { hashPassword: async (p) => `h:${p}`, now: () => now, makeToken: () => 't'.repeat(40) });

await ok('password reset happy path, single use', async () => {
  const store = makeStore(); const s = svc(store, NOW);
  const { token } = await s.requestReset('A@B.com');
  assert.equal(store.user.hash, hashResetToken(token));
  await s.resetPassword(token, 'newpassword1');
  assert.equal(store.user.password, 'h:newpassword1');
  await assert.rejects(s.resetPassword(token, 'another-pass1'), { status: 400 });
});
await ok('unknown email gives no token and no error', async () => {
  assert.equal((await svc(makeStore(), NOW).requestReset('none@x.com')).token, null);
});
await ok('expired token and weak password rejected', async () => {
  const store = makeStore(); const { token } = await svc(store, NOW).requestReset('a@b.com');
  await assert.rejects(svc(store, new Date(NOW.getTime() + 31 * 60 * 1000)).resetPassword(token, 'newpassword1'), { status: 400 });
  await assert.rejects(svc(store, NOW).resetPassword(token, 'short'), { status: 400 });
});
await ok('location freshness windows', () => {
  const t = (ms) => new Date(NOW.getTime() - ms);
  assert.equal(locationFreshness(t(30_000), NOW), 'LIVE');
  assert.equal(locationFreshness(t(5 * 60_000), NOW), 'DELAYED_SIGNAL');
  assert.equal(locationFreshness(t(20 * 60_000), NOW), 'OFFLINE');
  assert.equal(locationFreshness(null, NOW), 'UNAVAILABLE');
});
console.log(`${n}/6 passed`);
