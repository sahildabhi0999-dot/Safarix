import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { User, PassengerProfile } from '../models/index.js';
import { register } from './authController.js';
import { isValidRegistrationPassword } from '../utils/registrationPasswordPolicy.js';

const testSecret = 'registration-password-test-secret-7d58c112';
const previousSecret = process.env.JWT_SECRET;
process.env.JWT_SECRET = testSecret;

const originalFindOne = User.findOne;
const originalCreateUser = User.create;
const originalCreateProfile = PassengerProfile.create;
const createdUsers = [];
let findOneCalls = 0;
let createdProfiles = 0;

User.findOne = async () => {
  findOneCalls += 1;
  return null;
};
User.create = async (values) => {
  createdUsers.push(values);
  return {
    _id: new mongoose.Types.ObjectId(),
    email: values.email,
    mobile: values.mobile,
    role: values.role,
  };
};
PassengerProfile.create = async (values) => {
  createdProfiles += 1;
  return { ...values, _id: new mongoose.Types.ObjectId(), gender: values.gender };
};

const invokeRegister = async (body) => {
  let status = 200;
  let response;
  const req = { body };
  const res = {
    status(value) { status = value; return this; },
    json(value) { response = value; return this; },
  };
  await register(req, res);
  return { status, response };
};

const validDetails = {
  fullName: 'Test Passenger',
  mobile: '9876543210',
  email: 'registration-policy@example.test',
};
const checks = [];
const check = async (name, callback) => {
  await callback();
  checks.push(name);
  console.log(`PASS ${name}`);
};

try {
  await check('policy accepts at least eight Unicode characters without trimming', () => {
    assert.equal(isValidRegistrationPassword('12345678'), true);
    assert.equal(isValidRegistrationPassword(' pass   '), true);
    assert.equal(isValidRegistrationPassword('😀😀😀😀😀😀😀😀'), true);
    assert.equal(isValidRegistrationPassword('😀😀😀😀😀😀😀'), false);
  });

  for (const [name, password] of [
    ['missing', undefined],
    ['empty', ''],
    ['too short', '1234567'],
  ]) {
    await check(`registration rejects ${name} password without creating records`, async () => {
      const userCountBefore = createdUsers.length;
      const profileCountBefore = createdProfiles;
      const findCountBefore = findOneCalls;
      const body = { ...validDetails };
      if (password !== undefined) body.password = password;

      const result = await invokeRegister(body);

      assert.equal(result.status, 400);
      assert.deepEqual(result.response, {
        success: false,
        field: 'password',
        message: 'Password must be at least 8 characters long.',
      });
      assert.equal(createdUsers.length, userCountBefore);
      assert.equal(createdProfiles, profileCountBefore);
      assert.equal(findOneCalls, findCountBefore);
    });
  }

  await check('registration hashes and accepts a valid password unchanged', async () => {
    const userCountBefore = createdUsers.length;
    const password = ' passphrase ';
    const result = await invokeRegister({ ...validDetails, password });

    assert.equal(result.status, 201);
    assert.equal(result.response.success, true);
    assert.equal(typeof result.response.token, 'string');
    assert.equal(createdUsers.length, userCountBefore + 1);
    const savedHash = createdUsers.at(-1).passwordHash;
    assert.notEqual(savedHash, password);
    assert.equal(await (await import('bcryptjs')).default.compare(password, savedHash), true);
    assert.equal(createdProfiles, userCountBefore + 1);
  });
} finally {
  User.findOne = originalFindOne;
  User.create = originalCreateUser;
  PassengerProfile.create = originalCreateProfile;
  if (previousSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = previousSecret;
}

console.log(`\n${checks.length}/${checks.length} registration password policy checks passed (mocked persistence; no database/API).`);
