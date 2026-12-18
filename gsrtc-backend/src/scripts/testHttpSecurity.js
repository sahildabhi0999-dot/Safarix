import assert from 'node:assert/strict';
import express from 'express';
import cors from 'cors';
import { createServer } from 'node:http';
import {
  createCorsOptions,
  ensureRequestId,
  logInternalError,
  requestIdMiddleware,
  safeErrorHandler,
  securityHeadersMiddleware,
  sendInternalServerError,
} from '../middleware/httpSecurity.js';

const checks = [];
const check = async (name, callback) => {
  await callback();
  checks.push(name);
  console.log(`PASS ${name}`);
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

const buildApp = () => {
  const app = express();
  app.use(requestIdMiddleware);
  app.use(securityHeadersMiddleware);
  app.use(cors(createCorsOptions({ NODE_ENV: 'development' })));
  app.use(express.json());
  app.get('/failure', (req, res) => sendInternalServerError(
    req,
    res,
    new Error('synthetic internal detail with private-token-marker'),
    'test.failure',
    { error: (...values) => console.error(...values) },
  ));
  app.get('/throw', () => { throw new Error('synthetic thrown secret-marker'); });
  app.get('/ok', (req, res) => res.status(204).end());
  app.post('/echo', (req, res) => res.json(req.body));
  app.use(safeErrorHandler);
  return app;
};

let server;
try {
  await check('unexpected controller errors return safe 500 with request ID and safe logs', async () => {
    const app = buildApp();
    const started = await startServer(app);
    server = started.server;
    const response = await fetch(`${started.baseUrl}/failure`);
    const body = await response.json();
    assert.equal(response.status, 500);
    assert.equal(body.code, 'INTERNAL_SERVER_ERROR');
    assert.equal(body.message, 'An unexpected error occurred.');
    assert.equal(body.requestId, response.headers.get('x-request-id'));
    assert.ok(body.requestId.length > 20);
    assert.doesNotMatch(JSON.stringify(body), /private-token-marker|synthetic internal detail/);
  });

  await check('global error middleware hides thrown error details and assigns request ID', async () => {
    const app = buildApp();
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    const started = await startServer(app);
    server = started.server;
    const response = await fetch(`${started.baseUrl}/throw`);
    const body = await response.json();
    assert.equal(response.status, 500);
    assert.equal(body.requestId, response.headers.get('x-request-id'));
    assert.doesNotMatch(JSON.stringify(body), /synthetic thrown secret-marker/);
  });

  await check('malformed JSON keeps its safe client-error status and request ID', async () => {
    const app = buildApp();
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    const started = await startServer(app);
    server = started.server;
    const response = await fetch(`${started.baseUrl}/echo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"incomplete":',
    });
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(body.message, 'Request body is not valid JSON.');
    assert.equal(body.requestId, response.headers.get('x-request-id'));
  });

  await check('CORS allows configured development origins and denies unknown origins', async () => {
    const app = buildApp();
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    const started = await startServer(app);
    server = started.server;
    const passenger = await fetch(`${started.baseUrl}/missing`, { headers: { Origin: 'http://localhost:5173' } });
    const admin = await fetch(`${started.baseUrl}/missing`, { headers: { Origin: 'http://127.0.0.1:5174' } });
    const oldAdminPort = await fetch(`${started.baseUrl}/missing`, { headers: { Origin: 'http://127.0.0.1:3000' } });
    const disallowed = await fetch(`${started.baseUrl}/missing`, { headers: { Origin: 'https://unlisted.example.test' } });
    assert.equal(passenger.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    assert.equal(admin.headers.get('access-control-allow-origin'), 'http://127.0.0.1:5174');
    assert.equal(oldAdminPort.headers.get('access-control-allow-origin'), null);
    assert.equal(disallowed.headers.get('access-control-allow-origin'), null);
    assert.equal(disallowed.headers.get('access-control-allow-credentials'), null);
  });

  await check('production CORS requires explicit origins and never enables credentials', () => {
    const noOrigins = createCorsOptions({ NODE_ENV: 'production' });
    const configured = createCorsOptions({
      NODE_ENV: 'production',
      CORS_ALLOWED_ORIGINS: 'https://passenger.example.test,https://admin.example.test,*,https://bad.example.test/path',
    });
    const invokeOrigin = (options, origin) => new Promise((resolve, reject) => {
      options.origin(origin, (error, allowed) => error ? reject(error) : resolve(allowed));
    });
    return Promise.all([
      invokeOrigin(noOrigins, 'https://passenger.example.test').then((allowed) => assert.equal(allowed, false)),
      invokeOrigin(configured, 'https://passenger.example.test').then((allowed) => assert.equal(allowed, true)),
      invokeOrigin(configured, 'https://other.example.test').then((allowed) => assert.equal(allowed, false)),
    ]).then(() => {
      assert.equal(configured.credentials, false);
      assert.deepEqual(configured.exposedHeaders, ['X-Request-ID']);
    });
  });

  await check('security headers are present without enabling a restrictive CSP', async () => {
    const app = buildApp();
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    const started = await startServer(app);
    server = started.server;
    const response = await fetch(`${started.baseUrl}/ok`);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('x-frame-options'), 'DENY');
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(response.headers.get('x-dns-prefetch-control'), 'off');
    assert.equal(response.headers.get('content-security-policy'), null);
  });

  await check('error logger records useful diagnostics with passwords, hashes, tokens, cookies, and personal data redacted', () => {
    let output = '';
    const privateValues = [
      'pw-marker-927', 'hash-marker-184', 'token-marker-635', 'cookie-marker-812',
      'person@example.test', '9876543210',
    ];
    const req = {
      requestId: 'safe-request-id',
      body: {
        password: privateValues[0], passwordHash: privateValues[1], token: privateValues[2],
        email: privateValues[4], mobile: privateValues[5],
      },
      headers: { cookie: privateValues[3] },
    };
    const error = new Error(`query failed email=${privateValues[4]} password=${privateValues[0]} hash=${privateValues[1]} token=${privateValues[2]} cookie=${privateValues[3]} mobile=${privateValues[5]}`);
    error.stack = `${error.name}: ${error.message}\n    at mockedFailure (server.js:12:4) person=${privateValues[4]}`;
    logInternalError(req, error, 'test.failure', {
      error(...values) { output += values.join(' '); },
    });
    assert.match(output, /"errorName":"Error"/);
    assert.match(output, /"errorMessage":"query failed/);
    assert.match(output, /"errorStack":"Error:/);
    assert.match(output, /mockedFailure \(server\.js:12:4\)/);
    for (const privateValue of privateValues) assert.equal(output.includes(privateValue), false);
    assert.match(output, /email=\[REDACTED\]/);
    assert.match(output, /mobile=\[REDACTED\]/);
    let status = 200;
    let body;
    const res = {
      headersSent: false,
      setHeader() {},
      status(value) { status = value; return this; },
      json(value) { body = value; return this; },
    };
    assert.doesNotThrow(() => sendInternalServerError(req, res, new Error('token-marker'), 'test.failure', { error() { throw new Error('logger failure'); } }));
    assert.equal(status, 500);
    assert.equal(body.requestId, 'safe-request-id');
    assert.equal(body.message, 'An unexpected error occurred.');
    assert.doesNotMatch(JSON.stringify(body), /token-marker|mockedFailure|query failed/);
  });
} finally {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
}

console.log(`\n${checks.length}/${checks.length} HTTP security checks passed (loopback only; no database or external services).`);
