import assert from 'node:assert/strict';
import test from 'node:test';
import apiClient, { API_BASE_URL } from './apiClient.js';
import { loginUser } from './authUtils.js';
import { loginConductor } from './conductorAuth.js';

const createStorage = () => {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
};

test('Passenger API default points at the backend IPv4 loopback bind address', () => {
  assert.equal(API_BASE_URL, 'http://127.0.0.1:5000/api/v1');
  assert.equal(apiClient.baseUrl, API_BASE_URL);
});

test('Passenger login sends the backend contract and stores its returned session', async () => {
  const previousFetch = globalThis.fetch;
  const previousStorage = globalThis.localStorage;
  const storage = createStorage();
  globalThis.localStorage = storage;
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({
      success: true,
      token: 'mock-token',
      user: { id: 'user-1', role: 'USER' },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const result = await loginUser({ identifier: 'person@example.test', password: 'mock-password' });
    assert.equal(result.ok, true);
    assert.equal(request.url, 'http://127.0.0.1:5000/api/v1/auth/login');
    assert.deepEqual(JSON.parse(request.options.body), { identifier: 'person@example.test', password: 'mock-password' });
    assert.equal(storage.getItem('gsrtc_token'), 'mock-token');
  } finally {
    globalThis.fetch = previousFetch;
    globalThis.localStorage = previousStorage;
  }
});

test('Conductor login uses the same backend host and employeeId contract', async () => {
  const previousFetch = globalThis.fetch;
  const previousStorage = globalThis.localStorage;
  const storage = createStorage();
  globalThis.localStorage = storage;
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({
      success: true,
      token: 'mock-conductor-token',
      conductor: { employeeId: 'EMP-1', conductorType: 'INTERCITY' },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const result = await loginConductor({ employeeId: 'emp-1', password: 'mock-password' });
    assert.equal(result.ok, true);
    assert.equal(request.url, 'http://127.0.0.1:5000/api/v1/auth/conductor/login');
    assert.deepEqual(JSON.parse(request.options.body), { employeeId: 'EMP-1', password: 'mock-password' });
    assert.equal(storage.getItem('gsrtc_conductor_token'), 'mock-conductor-token');
  } finally {
    globalThis.fetch = previousFetch;
    globalThis.localStorage = previousStorage;
  }
});
