import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import jwt from 'jsonwebtoken';
import { createVerifyToken, generateToken } from '../middleware/auth.js';
import { hasConductorUserRole } from '../utils/roleGuards.js';
import { assertJwtSecretConfigured, getJwtSecret, isSecureJwtSecret } from '../utils/jwtSecret.js';
import { loadBackendEnvironment } from '../config/runtimeEnv.js';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  AdminBootstrapError,
  assertExpectedDatabaseName,
  assertIdentityAvailable,
  assertLoopbackConnection,
  assertNoExistingAdmin,
  normalizeAdminEmail,
  normalizeAdminMobile,
  readHiddenLine,
  validateAdminEmail,
  validateAdminMobile,
  validateAdminPassword,
  validateLocalMongoUri,
} from '../utils/adminBootstrap.js';

const checks = [];
const check = async (name, callback) => {
  await callback();
  checks.push(name);
  console.log(`PASS ${name}`);
};
const goodSecret = 'local-unit-test-key-39f7c1a2e85b4d06';
const sign = (id, role, secret = goodSecret) => jwt.sign({ id, role }, secret, { expiresIn: '5m' });

await check('JWT configuration rejects missing, short, placeholder, and repetitive secrets', () => {
  assert.equal(isSecureJwtSecret(''), false);
  assert.equal(isSecureJwtSecret('short'), false);
  assert.equal(isSecureJwtSecret('replace-me-please-this-is-not-a-real-secret'), false);
  assert.equal(isSecureJwtSecret('a'.repeat(48)), false);
  assert.throws(() => getJwtSecret(''), /JWT_SECRET is missing or insecure/);
  assert.throws(() => getJwtSecret('short'), /JWT_SECRET is missing or insecure/);
  assert.equal(getJwtSecret(goodSecret), goodSecret);
});

await check('backend can preflight JWT configuration before opening MongoDB', () => {
  assert.throws(() => assertJwtSecretConfigured({}), /JWT_SECRET is missing or insecure/);
  assert.throws(() => assertJwtSecretConfigured({ JWT_SECRET: 'short' }), /JWT_SECRET is missing or insecure/);
  assert.equal(assertJwtSecretConfigured({ JWT_SECRET: goodSecret }), true);
});

await check('runtime dotenv loading populates the target environment before JWT validation', async () => {
  const fixtureDirectory = await mkdtemp(join(tmpdir(), 'gsrtc-runtime-env-test-'));
  const fixturePath = join(fixtureDirectory, 'runtime-env.fixture');
  const fixtureSecret = 'fixture-only-jwt-secret-2fd983b80ec74e09';
  const targetEnv = {};
  try {
    await writeFile(fixturePath, `JWT_SECRET=${fixtureSecret}\n`, { encoding: 'utf8', flag: 'wx' });
    const result = loadBackendEnvironment({ env: targetEnv, envPath: fixturePath });
    assert.equal(result.loaded, true);
    assert.equal(targetEnv.JWT_SECRET, fixtureSecret);
    assert.equal(assertJwtSecretConfigured(targetEnv), true);

    const inheritedSecret = 'preexisting-process-jwt-secret-0e294cbd8c732ecb';
    const inheritedEnv = { JWT_SECRET: inheritedSecret };
    loadBackendEnvironment({ env: inheritedEnv, envPath: fixturePath });
    assert.equal(inheritedEnv.JWT_SECRET, inheritedSecret);
    assert.equal(assertJwtSecretConfigured(inheritedEnv), true);
  } finally {
    await rm(fixtureDirectory, { recursive: true, force: true });
  }
});

await check('generateToken fails closed when JWT_SECRET is absent or insecure', () => {
  const previous = process.env.JWT_SECRET;
  try {
    delete process.env.JWT_SECRET;
    assert.throws(() => generateToken({ id: 'user-1', role: 'USER' }), /JWT_SECRET is missing or insecure/);
    process.env.JWT_SECRET = 'insecure';
    assert.throws(() => generateToken({ id: 'user-1', role: 'USER' }), /JWT_SECRET is missing or insecure/);
    process.env.JWT_SECRET = goodSecret;
    assert.equal(typeof generateToken({ id: 'user-1', role: 'USER' }), 'string');
  } finally {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  }
});

const invoke = async (middleware, token) => {
  const req = { headers: token ? { authorization: `Bearer ${token}` } : {} };
  let status = 200;
  let body = null;
  let nextCount = 0;
  const res = {
    status(value) { status = value; return this; },
    json(value) { body = value; return this; },
  };
  await middleware(req, res, () => { nextCount += 1; });
  return { req, status, body, nextCount };
};

await check('middleware rejects a deleted account', async () => {
  const result = await invoke(createVerifyToken({ findUserById: async () => null, secretProvider: () => goodSecret }), sign('user-1', 'USER'));
  assert.equal(result.status, 401);
  assert.equal(result.nextCount, 0);
});

await check('middleware rejects an inactive account', async () => {
  const result = await invoke(createVerifyToken({ findUserById: async () => ({ status: 'INACTIVE', role: 'USER' }), secretProvider: () => goodSecret }), sign('user-1', 'USER'));
  assert.equal(result.status, 401);
  assert.equal(result.nextCount, 0);
});

await check('middleware rejects a token after the account role changes', async () => {
  const result = await invoke(createVerifyToken({ findUserById: async () => ({ status: 'ACTIVE', role: 'USER' }), secretProvider: () => goodSecret }), sign('user-1', 'ADMIN'));
  assert.equal(result.status, 401);
  assert.equal(result.nextCount, 0);
});

await check('middleware accepts an active account whose database role matches its token', async () => {
  const result = await invoke(createVerifyToken({ findUserById: async () => ({ status: 'ACTIVE', role: 'ADMIN' }), secretProvider: () => goodSecret }), sign('user-1', 'ADMIN'));
  assert.equal(result.status, 200);
  assert.equal(result.nextCount, 1);
  assert.equal(result.req.user.role, 'ADMIN');
});

await check('middleware returns unavailable when the user store cannot be checked', async () => {
  const result = await invoke(createVerifyToken({ findUserById: async () => { throw new Error('synthetic database error'); }, secretProvider: () => goodSecret }), sign('user-1', 'USER'));
  assert.equal(result.status, 503);
  assert.equal(result.nextCount, 0);
  assert.doesNotMatch(JSON.stringify(result.body), /synthetic database error/);
});

await check('middleware fails closed when JWT configuration is insecure', async () => {
  const result = await invoke(createVerifyToken({ findUserById: async () => ({ status: 'ACTIVE', role: 'USER' }), secretProvider: () => getJwtSecret('weak') }), sign('user-1', 'USER'));
  assert.equal(result.status, 503);
  assert.equal(result.nextCount, 0);
});

await check('Conductor login role-link guard rejects non-CONDUCTOR users', () => {
  assert.equal(hasConductorUserRole({ role: 'USER' }), false);
  assert.equal(hasConductorUserRole({ role: 'ADMIN' }), false);
  assert.equal(hasConductorUserRole({ role: 'CONDUCTOR' }), true);
});

await check('bootstrap URI guard accepts only one loopback host and the exact database', () => {
  assert.deepEqual(validateLocalMongoUri('mongodb://127.0.0.1:27017/gsrtc_tracker'), { databaseName: 'gsrtc_tracker', hostname: '127.0.0.1', port: 27017 });
  assert.equal(validateLocalMongoUri('mongodb://localhost/gsrtc_tracker').hostname, 'localhost');
  assert.equal(validateLocalMongoUri('mongodb://[::1]:27017/gsrtc_tracker').hostname, '::1');
  assert.throws(() => validateLocalMongoUri('mongodb://db.example.invalid/gsrtc_tracker'), AdminBootstrapError);
  assert.throws(() => validateLocalMongoUri('mongodb+srv://cluster.example.invalid/gsrtc_tracker'), AdminBootstrapError);
  assert.throws(() => validateLocalMongoUri('mongodb://127.0.0.1:27017,localhost:27018/gsrtc_tracker'), AdminBootstrapError);
  assert.throws(() => validateLocalMongoUri('mongodb://127.0.0.1:27017/other_db'), /exactly gsrtc_tracker/);
});

await check('bootstrap rechecks connected database and loopback host', () => {
  assert.doesNotThrow(() => assertLoopbackConnection({ host: '127.0.0.1', name: 'gsrtc_tracker' }));
  assert.throws(() => assertLoopbackConnection({ host: '192.0.2.10', name: 'gsrtc_tracker' }), /not loopback/);
  assert.throws(() => assertExpectedDatabaseName('other_db'), /exactly gsrtc_tracker/);
});

await check('bootstrap rejects an existing Admin and duplicate email/mobile without mutation', () => {
  assert.doesNotThrow(() => assertNoExistingAdmin(0));
  assert.throws(() => assertNoExistingAdmin(1), /already exists/);
  assert.throws(() => assertIdentityAvailable({ _id: 'existing-user' }), /already used/);
  assert.doesNotThrow(() => assertIdentityAvailable(null));
});

await check('bootstrap normalizes and validates identity and password input', () => {
  assert.equal(normalizeAdminEmail('  ADMIN@Example.COM '), 'admin@example.com');
  assert.equal(validateAdminEmail('admin@example.com'), true);
  assert.equal(validateAdminEmail('invalid'), false);
  assert.equal(normalizeAdminMobile('+91 98765 43210'), '9876543210');
  assert.equal(validateAdminMobile('9876543210'), true);
  assert.equal(validateAdminMobile('1234567890'), false);
  assert.equal(validateAdminPassword('Secure-Local-Admin-42!'), true);
  assert.equal(validateAdminPassword('short'), false);
});

await check('hidden password input uses raw mode and never echoes entered characters', async () => {
  class FakeTTY extends EventEmitter {
    isTTY = true;
    rawModes = [];
    setRawMode(value) { this.rawModes.push(value); }
    setEncoding() {}
    resume() {}
    pause() {}
  }
  const input = new FakeTTY();
  let printed = '';
  const output = { write(value) { printed += value; } };
  const prompt = readHiddenLine({ input, output, prompt: 'Hidden: ' });
  input.emit('data', 'Secure-Local-Admin-42!');
  input.emit('data', '\r');
  const value = await prompt;
  assert.equal(value, 'Secure-Local-Admin-42!');
  assert.equal(printed, 'Hidden: \n');
  assert.deepEqual(input.rawModes, [true, false]);
  assert.doesNotMatch(printed, /Secure-Local-Admin/);
});

console.log(`\n${checks.length}/${checks.length} authentication/bootstrap unit checks passed (mocked account lookup; no database or API).`);

