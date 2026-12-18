import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { User, Conductor, Bus } from '../models/index.js';
import { requireRole } from '../middleware/auth.js';
import { createAdminConductor } from './adminRecordsController.js';

const originals = {
  userFindOne: User.findOne,
  userCreate: User.create,
  userDeleteOne: User.deleteOne,
  conductorExists: Conductor.exists,
  conductorCreate: Conductor.create,
  conductorDeleteOne: Conductor.deleteOne,
  busExists: Bus.exists,
};
const users = [];
const conductors = [];
let duplicateEmployee = false;
let existingAccount = null;
let failConductorCreate = false;
let failUserDelete = false;
let failConductorDelete = false;
let busExists = true;

User.findOne = () => ({ select: () => ({ lean: async () => existingAccount }) });
User.create = async (values) => {
  const record = { ...values, _id: new mongoose.Types.ObjectId() };
  users.push(record);
  return record;
};
User.deleteOne = async ({ _id }) => {
  if (failUserDelete) throw new Error('injected user rollback failure');
  const index = users.findIndex((item) => String(item._id) === String(_id));
  if (index >= 0) users.splice(index, 1);
  return { deletedCount: index >= 0 ? 1 : 0 };
};
Conductor.exists = async () => duplicateEmployee ? { _id: new mongoose.Types.ObjectId() } : null;
Conductor.create = async (values) => {
  if (failConductorCreate) throw new Error('injected profile creation failure');
  const record = { ...values, _id: new mongoose.Types.ObjectId(), status: values.status || 'ACTIVE' };
  conductors.push(record);
  return record;
};
Conductor.deleteOne = async ({ userId }) => {
  if (failConductorDelete) throw new Error('injected profile rollback failure');
  const index = conductors.findIndex((item) => String(item.userId) === String(userId));
  if (index >= 0) conductors.splice(index, 1);
  return { deletedCount: index >= 0 ? 1 : 0 };
};
Bus.exists = async () => busExists;

const validBody = {
  employeeId: 'DEMO-C-01',
  fullName: 'Demo Conductor',
  phone: '+91 98765 43210',
  email: 'demo-conductor@example.test',
  password: 'safe-passphrase-123',
  conductorType: 'LOCAL',
};
const invoke = async (body = validBody) => {
  let statusCode = 200;
  let responseBody;
  await createAdminConductor({ body, requestId: 'admin-conductor-test' }, {
    status(code) { statusCode = code; return this; },
    json(value) { responseBody = value; return this; },
    setHeader() {},
  });
  return { statusCode, body: responseBody };
};

try {
  const created = await invoke();
  assert.equal(created.statusCode, 201);
  assert.equal(users.length, 1);
  assert.equal(conductors.length, 1);
  assert.equal(users[0].role, 'CONDUCTOR');
  assert.equal(users[0].mobile, '9876543210');
  assert.equal(await bcrypt.compare(validBody.password, users[0].passwordHash), true);
  assert.notEqual(users[0].passwordHash, validBody.password);
  assert.equal(created.body.data.userId.toString(), users[0]._id.toString());
  assert.equal(JSON.stringify(created.body).includes(validBody.password), false);
  assert.equal(JSON.stringify(created.body).includes('passwordHash'), false);
  console.log('PASS successful conductor account/profile creation hashes and withholds password');

  duplicateEmployee = true;
  const duplicate = await invoke({ ...validBody, employeeId: 'DEMO-C-02' });
  duplicateEmployee = false;
  assert.equal(duplicate.statusCode, 409);
  assert.equal(duplicate.body.field, 'employeeId');
  assert.equal(users.length, 1);
  console.log('PASS duplicate employee ID is rejected without creating a user');

  existingAccount = { email: 'taken@example.test', mobile: '1111111111' };
  const duplicateEmail = await invoke({ ...validBody, employeeId: 'DEMO-C-08', email: 'taken@example.test' });
  existingAccount = { email: 'other@example.test', mobile: '9876543210' };
  const duplicateMobile = await invoke({ ...validBody, employeeId: 'DEMO-C-09', email: 'new@example.test' });
  existingAccount = null;
  assert.equal(duplicateEmail.statusCode, 409);
  assert.equal(duplicateEmail.body.field, 'email');
  assert.equal(duplicateMobile.statusCode, 409);
  assert.equal(duplicateMobile.body.field, 'mobile');
  assert.equal(users.length, 1);
  console.log('PASS duplicate email and mobile are rejected with field-specific errors');

  const invalid = await invoke({ ...validBody, employeeId: '', email: 'invalid', password: 'short', conductorType: 'EXPRESS' });
  assert.equal(invalid.statusCode, 400);
  assert.ok(invalid.body.errors.employeeId && invalid.body.errors.email && invalid.body.errors.password && invalid.body.errors.conductorType);
  assert.equal(users.length, 1);
  console.log('PASS invalid required fields are rejected before persistence');

  // Simulate a duplicate identity race enforced by MongoDB's unique index.
  User.create = async () => { throw Object.assign(new Error('duplicate'), { code: 11000, keyPattern: { email: 1 } }); };
  const duplicateRace = await invoke({ ...validBody, employeeId: 'DEMO-C-04' });
  User.create = async (values) => {
    const record = { ...values, _id: new mongoose.Types.ObjectId() };
    users.push(record);
    return record;
  };
  assert.equal(duplicateRace.statusCode, 409);
  console.log('PASS duplicate account index conflicts return a useful conflict response');

  failConductorCreate = true;
  const beforeRollback = users.length;
  const profilesBeforeRollback = conductors.length;
  const failedPair = await invoke({ ...validBody, employeeId: 'DEMO-C-05', email: 'rollback@example.test', phone: '9876543211' });
  failConductorCreate = false;
  assert.equal(failedPair.statusCode, 500);
  assert.equal(users.length, beforeRollback);
  assert.equal(conductors.length, profilesBeforeRollback);
  console.log('PASS profile creation failure rolls back the just-created linked account');

  failUserDelete = true;
  failConductorCreate = true;
  const beforeFailedRollbackUsers = users.length;
  const failedRollback = await invoke({ ...validBody, employeeId: 'DEMO-C-10', email: 'rollback-failure@example.test' });
  failConductorCreate = false;
  failUserDelete = false;
  assert.equal(failedRollback.statusCode, 500);
  assert.equal(failedRollback.body.code, 'INTERNAL_SERVER_ERROR');
  assert.equal(failedRollback.body.requestId, 'admin-conductor-test');
  assert.equal(users.length, beforeFailedRollbackUsers + 1);
  assert.equal(conductors.length, profilesBeforeRollback);
  assert.equal(JSON.stringify(failedRollback.body).includes(validBody.password), false);
  assert.equal(JSON.stringify(failedRollback.body).includes('passwordHash'), false);
  assert.equal(JSON.stringify(failedRollback.body).includes('injected user rollback failure'), false);
  users.splice(users.findIndex((item) => item.email === 'rollback-failure@example.test'), 1);
  console.log('PASS rollback failure leaves an observable orphan for support and returns only a safe request-ID diagnostic');

  failConductorDelete = true;
  failConductorCreate = true;
  const beforeProfileRollbackFailureUsers = users.length;
  const profileRollbackFailure = await invoke({ ...validBody, employeeId: 'DEMO-C-11', email: 'profile-rollback-failure@example.test' });
  failConductorCreate = false;
  failConductorDelete = false;
  assert.equal(profileRollbackFailure.statusCode, 500);
  assert.equal(users.length, beforeProfileRollbackFailureUsers);
  assert.equal(JSON.stringify(profileRollbackFailure.body).includes(validBody.password), false);
  assert.equal(JSON.stringify(profileRollbackFailure.body).includes('passwordHash'), false);
  assert.equal(conductors.length, profilesBeforeRollback);
  console.log('PASS profile rollback failure still attempts account cleanup without exposing credentials');

  const missingBus = await invoke({ ...validBody, employeeId: 'DEMO-C-06', assignedBusId: new mongoose.Types.ObjectId().toString() });
  busExists = false;
  const rejectedBus = await invoke({ ...validBody, employeeId: 'DEMO-C-07', assignedBusId: new mongoose.Types.ObjectId().toString() });
  busExists = true;
  assert.equal(missingBus.statusCode, 201);
  assert.equal(rejectedBus.statusCode, 400);
  console.log('PASS missing assigned bus is rejected');

  let adminNext = false;
  const adminRes = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  requireRole('ADMIN')({ user: { role: 'CONDUCTOR' } }, adminRes, () => { adminNext = true; });
  assert.equal(adminRes.code, 403);
  assert.equal(adminNext, false);
  requireRole('ADMIN')({ user: { role: 'ADMIN' } }, {}, () => { adminNext = true; });
  assert.equal(adminNext, true);
  console.log('PASS Admin role gate rejects non-admin and allows Admin');
} finally {
  User.findOne = originals.userFindOne;
  User.create = originals.userCreate;
  User.deleteOne = originals.userDeleteOne;
  Conductor.exists = originals.conductorExists;
  Conductor.create = originals.conductorCreate;
  Conductor.deleteOne = originals.conductorDeleteOne;
  Bus.exists = originals.busExists;
}

console.log('10/10 conductor creation checks passed (mock persistence; no database/API).');
