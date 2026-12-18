import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import bcrypt from 'bcryptjs';
import { User, PassengerProfile, Conductor } from '../models/index.js';
import { adminLogin, login, conductorLogin, register } from '../controllers/authController.js';
import authRoutes from '../routes/authRoutes.js';
import {
  createLoginRateLimiter,
  DEFAULT_LOGIN_RATE_LIMIT_MAX,
  DEFAULT_LOGIN_RATE_LIMIT_WINDOW_MS,
  loginRateLimit,
  resolveLoginRateLimitConfig,
} from '../middleware/loginRateLimit.js';

const envKeys = ['NODE_ENV', 'JWT_SECRET', 'AUTH_LOGIN_RATE_LIMIT_WINDOW_MS', 'AUTH_LOGIN_RATE_LIMIT_MAX'];
const previousEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'login-security-unit-test-secret-a96d20f1';
process.env.AUTH_LOGIN_RATE_LIMIT_WINDOW_MS = '60000';
process.env.AUTH_LOGIN_RATE_LIMIT_MAX = '2';

const originalUserFindOne = User.findOne;
const originalUserFindById = User.findById;
const originalPassengerProfileFindOne = PassengerProfile.findOne;
const originalConductorFindOne = Conductor.findOne;
let passengerLookup = null;
let userLookup = null;
let passengerProfile = null;
let conductorLookup = null;
let userFindOneCalls = 0;
let conductorFindOneCalls = 0;
let userCreateCalls = 0;
let profileCreateCalls = 0;
User.findOne = async () => { userFindOneCalls += 1; return passengerLookup; };
User.findById = async () => userLookup;
PassengerProfile.findOne = async () => passengerProfile;
Conductor.findOne = async () => { conductorFindOneCalls += 1; return conductorLookup; };
const originalUserCreate = User.create;
const originalProfileCreate = PassengerProfile.create;
let createdUserInput = null;
User.create = async (input) => {
  userCreateCalls += 1;
  createdUserInput = input;
  return { ...input, _id: '507f1f77bcf86cd799439055' };
};
PassengerProfile.create = async (input) => {
  profileCreateCalls += 1;
  return { ...input, _id: '507f1f77bcf86cd799439066' };
};

const checks = [];
const check = async (name, callback) => {
  await callback();
  checks.push(name);
  console.log(`PASS ${name}`);
};

const invokeController = async (controller, body) => {
  let status = 200;
  let response;
  const req = { body };
  const res = {
    status(value) { status = value; return this; },
    json(value) { response = value; return this; },
    setHeader() {},
  };
  await controller(req, res);
  return { status, response };
};

const invokeLimiter = async (limiter, ip, path = '/') => {
  let status = 200;
  let body;
  const headers = {};
  let nextCalls = 0;
  const req = { ip, path };
  const res = {
    set(name, value) { headers[name] = value; return this; },
    status(value) { status = value; return this; },
    json(value) { body = value; return this; },
  };
  limiter(req, res, () => { nextCalls += 1; });
  return { status, body, headers, nextCalls };
};

const startServer = async (app) => {
  const server = createServer(app);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
};

const postJson = async (baseUrl, path, ip, body) => fetch(`${baseUrl}${path}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
  body: JSON.stringify(body),
});

let server;
try {
  await check('rate limit configuration uses defaults and accepts bounded overrides', () => {
    assert.deepEqual(resolveLoginRateLimitConfig({}), {
      windowMs: DEFAULT_LOGIN_RATE_LIMIT_WINDOW_MS,
      maxRequests: DEFAULT_LOGIN_RATE_LIMIT_MAX,
    });
    assert.deepEqual(resolveLoginRateLimitConfig({ AUTH_LOGIN_RATE_LIMIT_WINDOW_MS: '60000', AUTH_LOGIN_RATE_LIMIT_MAX: '3' }), {
      windowMs: 60000,
      maxRequests: 3,
    });
    assert.deepEqual(resolveLoginRateLimitConfig({ AUTH_LOGIN_RATE_LIMIT_WINDOW_MS: '-1', AUTH_LOGIN_RATE_LIMIT_MAX: '0' }), {
      windowMs: DEFAULT_LOGIN_RATE_LIMIT_WINDOW_MS,
      maxRequests: DEFAULT_LOGIN_RATE_LIMIT_MAX,
    });
  });

  await check('rate limiter returns 429 with Retry-After and resets after the window', async () => {
    let now = 1000;
    const limiter = createLoginRateLimiter({ getConfig: () => ({ windowMs: 5000, maxRequests: 2 }), now: () => now });
    assert.equal((await invokeLimiter(limiter, '192.0.2.1')).nextCalls, 1);
    assert.equal((await invokeLimiter(limiter, '192.0.2.1')).nextCalls, 1);
    const limited = await invokeLimiter(limiter, '192.0.2.1');
    assert.equal(limited.status, 429);
    assert.equal(limited.headers['Retry-After'], '5');
    assert.equal(limited.body.code, 'LOGIN_RATE_LIMITED');
    assert.equal(limited.nextCalls, 0);
    now += 5000;
    assert.equal((await invokeLimiter(limiter, '192.0.2.1')).nextCalls, 1);
  });

  await check('rate limiter isolates IP buckets and shares a bucket across paths', async () => {
    const limiter = createLoginRateLimiter({ getConfig: () => ({ windowMs: 10000, maxRequests: 1 }), now: () => 1000 });
    assert.equal((await invokeLimiter(limiter, '192.0.2.2', '/auth/login')).status, 200);
    assert.equal((await invokeLimiter(limiter, '192.0.2.2', '/conductor/login')).status, 429);
    assert.equal((await invokeLimiter(limiter, '192.0.2.3', '/auth/login')).status, 200);
  });

  await check('all login routes put the same limiter before the controller', () => {
    const postLoginRoutes = authRoutes.stack
      .filter((layer) => layer.route && layer.route.methods.post)
      .filter((layer) => ['/login', '/conductor/login', '/admin/login'].includes(layer.route.path));
    assert.equal(postLoginRoutes.length, 3);
    for (const layer of postLoginRoutes) {
      assert.equal(layer.route.stack[0].handle, loginRateLimit);
      assert.equal(layer.route.stack.length, 2);
    }
  });

  const testPassword = 'Login-Test-Password-42!';
  const anotherPassword = 'Other-Test-Password-77!';
  const testHash = await bcrypt.hash(testPassword, 10);
  const anotherHash = await bcrypt.hash(anotherPassword, 10);
  const activePassenger = {
    _id: '507f1f77bcf86cd799439011', email: 'passenger@example.test', mobile: '9876543210',
    passwordHash: anotherHash, role: 'USER', status: 'ACTIVE', async save() {},
  };

  await check('passenger nonexistent and incorrect-password failures are indistinguishable', async () => {
    passengerLookup = null;
    const missing = await invokeController(login, { identifier: 'missing@example.test', password: testPassword });
    passengerLookup = activePassenger;
    const incorrect = await invokeController(login, { identifier: 'passenger@example.test', password: testPassword });
    assert.equal(missing.status, 401);
    assert.deepEqual(missing.response, { success: false, message: 'Invalid credentials.' });
    assert.deepEqual(incorrect, missing);
  });

  await check('successful passenger login keeps the response contract', async () => {
    activePassenger.passwordHash = testHash;
    passengerLookup = activePassenger;
    passengerProfile = { fullName: 'Test Passenger', dob: null, gender: 'Other' };
    const result = await invokeController(login, { identifier: 'PASSENGER@example.test', password: testPassword });
    assert.equal(result.status, 200);
    assert.equal(result.response.success, true);
    assert.equal(typeof result.response.token, 'string');
    assert.equal(result.response.user.id, activePassenger._id);
    assert.equal(result.response.user.role, 'USER');
  });

  const activeConductor = {
    _id: '507f1f77bcf86cd799439022', userId: '507f1f77bcf86cd799439033',
    employeeId: 'EMP-100', fullName: 'Test Conductor', phone: '9876543210',
    conductorType: 'INTERCITY', assignedBusId: null, status: 'ACTIVE',
  };
  const conductorUser = {
    _id: activeConductor.userId, email: 'conductor@example.test', mobile: '9876543210',
    passwordHash: anotherHash, role: 'CONDUCTOR', status: 'ACTIVE', async save() {},
  };

  await check('conductor nonexistent and incorrect-password failures are indistinguishable', async () => {
    conductorLookup = null;
    const missing = await invokeController(conductorLogin, { employeeId: 'MISSING', password: testPassword });
    conductorLookup = activeConductor;
    userLookup = conductorUser;
    const incorrect = await invokeController(conductorLogin, { employeeId: 'EMP-100', password: testPassword });
    assert.equal(missing.status, 401);
    assert.deepEqual(missing.response, { success: false, message: 'Invalid credentials.' });
    assert.deepEqual(incorrect, missing);
  });

  await check('successful conductor login keeps the response contract', async () => {
    conductorLookup = activeConductor;
    userLookup = { ...conductorUser, passwordHash: testHash };
    const result = await invokeController(conductorLogin, { employeeId: 'emp-100', password: testPassword });
    assert.equal(result.status, 200);
    assert.equal(result.response.success, true);
    assert.equal(typeof result.response.token, 'string');
    assert.equal(result.response.conductor.employeeId, 'EMP-100');
  });

  await check('Admin login accepts the Admin UI username payload and returns an ADMIN session', async () => {
    const adminUser = {
      _id: '507f1f77bcf86cd799439044', email: 'admin@example.test', mobile: '9876501234',
      passwordHash: testHash, role: 'ADMIN', status: 'ACTIVE', async save() {},
    };
    passengerLookup = adminUser;
    const result = await invokeController(adminLogin, { username: 'ADMIN@example.test', password: testPassword });
    assert.equal(result.status, 200);
    assert.equal(result.response.success, true);
    assert.equal(typeof result.response.token, 'string');
    assert.equal(result.response.user.role, 'ADMIN');
  });

  await check('Admin nonexistent accounts and wrong passwords return credential errors, not internal errors', async () => {
    const previousPassengerLookup = passengerLookup;
    try {
      passengerLookup = null;
      const missing = await invokeController(adminLogin, { username: 'missing@example.test', password: testPassword });
      passengerLookup = {
        _id: '507f1f77bcf86cd799439077', email: 'admin@example.test', mobile: '9876501234',
        passwordHash: anotherHash, role: 'ADMIN', status: 'ACTIVE', async save() {},
      };
      const wrongPassword = await invokeController(adminLogin, { username: 'admin@example.test', password: testPassword });
      assert.equal(missing.status, 401);
      assert.equal(wrongPassword.status, 401);
      assert.deepEqual(missing.response, { success: false, message: 'Invalid admin credentials or account not found.' });
      assert.deepEqual(wrongPassword.response, { success: false, message: 'Invalid admin credentials.' });
    } finally {
      passengerLookup = previousPassengerLookup;
    }
  });

  await check('Passenger registration hashes the password and returns the expected session contract', async () => {
    const previousPassengerLookup = passengerLookup;
    passengerLookup = null;
    try {
      const result = await invokeController(register, {
        fullName: 'New Passenger', mobile: '9876543210', email: 'new@example.test', password: testPassword,
        dob: '', gender: 'Other',
      });
      assert.equal(result.status, 201);
      assert.equal(result.response.success, true);
      assert.equal(typeof result.response.token, 'string');
      assert.equal(result.response.user.role, 'USER');
      assert.notEqual(createdUserInput.passwordHash, testPassword);
      assert.equal(await bcrypt.compare(testPassword, createdUserInput.passwordHash), true);
    } finally {
      passengerLookup = previousPassengerLookup;
    }
  });

  await check('invalid JWT configuration fails before auth database reads or registration writes', async () => {
    const previousSecret = process.env.JWT_SECRET;
    const before = { userFindOneCalls, conductorFindOneCalls, userCreateCalls, profileCreateCalls };
    try {
      delete process.env.JWT_SECRET;
      const registration = await invokeController(register, {
        fullName: 'Test Passenger', mobile: '9876543210', email: 'new@example.test', password: testPassword,
      });
      const passengerLogin = await invokeController(login, { identifier: 'person@example.test', password: testPassword });
      const admin = await invokeController(adminLogin, { username: 'admin@example.test', password: testPassword });
      const conductor = await invokeController(conductorLogin, { employeeId: 'EMP-100', password: testPassword });
      assert.deepEqual([registration.status, passengerLogin.status, admin.status, conductor.status], [500, 500, 500, 500]);
      assert.deepEqual({ userFindOneCalls, conductorFindOneCalls, userCreateCalls, profileCreateCalls }, before);
    } finally {
      if (previousSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = previousSecret;
    }
  });

  await check('production router aliases share rate limits for passenger, conductor, and Admin logins', async () => {
    const { default: app } = await import('../server.js');
    const routerMounts = app._router.stack
      .filter((layer) => layer.name === 'router')
      .map((layer) => layer.regexp.toString());
    assert.equal(routerMounts.filter((path) => path.includes('api\\/v1\\/auth')).length, 1);
    assert.equal(routerMounts.filter((path) => path.includes('api\\/v1\\/conductor')).length, 2);

    passengerLookup = null;
    conductorLookup = null;
    userLookup = null;
    app.set('trust proxy', 'loopback');
    const started = await startServer(app);
    server = started.server;

    const passengerBody = { identifier: 'missing@example.test', password: testPassword };
    const passengerFirst = await postJson(started.baseUrl, '/api/v1/auth/login', '198.51.100.10', passengerBody);
    const passengerAlias = await postJson(started.baseUrl, '/api/v1/conductor/login', '198.51.100.10', passengerBody);
    const passengerBlocked = await postJson(started.baseUrl, '/api/v1/auth/login', '198.51.100.10', passengerBody);
    assert.equal(passengerFirst.status, 401);
    assert.equal(passengerAlias.status, 401);
    assert.equal(passengerBlocked.status, 429);

    const conductorBody = { employeeId: 'MISSING', password: testPassword };
    const conductorFirst = await postJson(started.baseUrl, '/api/v1/auth/conductor/login', '198.51.100.11', conductorBody);
    const conductorAlias = await postJson(started.baseUrl, '/api/v1/conductor/conductor/login', '198.51.100.11', conductorBody);
    const conductorBlocked = await postJson(started.baseUrl, '/api/v1/auth/conductor/login', '198.51.100.11', conductorBody);
    assert.equal(conductorFirst.status, 401);
    assert.equal(conductorAlias.status, 401);
    assert.equal(conductorBlocked.status, 429);

    const adminBody = { username: 'missing', password: testPassword };
    const adminFirst = await postJson(started.baseUrl, '/api/v1/auth/admin/login', '198.51.100.12', adminBody);
    const adminAlias = await postJson(started.baseUrl, '/api/v1/conductor/admin/login', '198.51.100.12', adminBody);
    const adminBlocked = await postJson(started.baseUrl, '/api/v1/auth/admin/login', '198.51.100.12', adminBody);
    assert.equal(adminFirst.status, 401);
    assert.equal(adminAlias.status, 401);
    assert.equal(adminBlocked.status, 429);
  });
} finally {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  User.findOne = originalUserFindOne;
  User.findById = originalUserFindById;
  PassengerProfile.findOne = originalPassengerProfileFindOne;
  Conductor.findOne = originalConductorFindOne;
  User.create = originalUserCreate;
  PassengerProfile.create = originalProfileCreate;
  for (const key of envKeys) {
    if (previousEnv[key] === undefined) delete process.env[key];
    else process.env[key] = previousEnv[key];
  }
  loginRateLimit.reset();
}

console.log(`\n${checks.length}/${checks.length} login security checks passed (mocked model methods; HTTP tests bound to loopback only).`);
