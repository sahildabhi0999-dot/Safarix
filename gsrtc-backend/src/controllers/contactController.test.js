import assert from 'node:assert/strict';
import { validateContactPayload } from '../utils/contactValidation.js';

const ok = { name: 'Asha Patel', email: 'Asha@Example.com', phone: '+91 98765 43210', subject: 'Refund query', message: 'Please share my refund status.' };
assert.equal(validateContactPayload(ok).data.email, 'asha@example.com');
assert.ok(validateContactPayload({ ...ok, name: '' }).error);
assert.ok(validateContactPayload({ ...ok, email: 'nope' }).error);
assert.ok(validateContactPayload({ ...ok, phone: 'abc' }).error);
assert.equal(validateContactPayload({ ...ok, phone: '' }).data.phone, '');
assert.ok(validateContactPayload({ ...ok, message: 'short' }).error);
assert.ok(validateContactPayload({ ...ok, message: 'x'.repeat(2001) }).error);
assert.ok(validateContactPayload({ ...ok, subject: 123 }).error);
console.log('8/8 passed');
