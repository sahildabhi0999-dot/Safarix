import assert from 'node:assert/strict';
import { describeRefund, hasDeparted, isCancellableStatus, isValidResetPassword } from './cancellationUtils.js';

assert.equal(isCancellableStatus('CONFIRMED'), true);
assert.equal(isCancellableStatus('PENDING'), true);
assert.equal(isCancellableStatus('CANCELLED'), false);
assert.equal(isCancellableStatus('EXPIRED'), false);

assert.match(describeRefund({ amount: 450, status: 'PROCESSED' }), /₹450 is processed/);
assert.match(describeRefund({ amount: 450, status: 'PENDING' }), /pending/);
assert.match(describeRefund({ amount: 450, status: 'FAILED' }), /retry/);
assert.match(describeRefund(null), /No refund/);
assert.match(describeRefund({ amount: 0, status: 'PROCESSED' }), /No refund/);

const now = new Date('2026-10-10T12:00:00');
assert.equal(hasDeparted({ journeyDate: '2026-10-10', departureTime: '09:00' }, now), true);
assert.equal(hasDeparted({ journeyDate: '2026-10-10', departureTime: '18:00' }, now), false);
assert.equal(hasDeparted({ journeyDate: '2026-10-10', departureTime: '09:00' }, now, 12), false);
assert.equal(hasDeparted({}, now), false);

assert.ok(isValidResetPassword('short', 'short'));
assert.ok(isValidResetPassword('longenough1', 'different1'));
assert.equal(isValidResetPassword('longenough1', 'longenough1'), '');

process.stdout.write('Cancellation utility checks: 15/15 passed.\n');
