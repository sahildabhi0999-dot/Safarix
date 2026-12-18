import assert from 'node:assert/strict';
import test from 'node:test';
import apiClient, { API_BASE_URL } from './apiClient.js';

test('Admin API default matches the backend IPv4 loopback bind address', () => {
  assert.equal(API_BASE_URL, 'http://127.0.0.1:5000/api/v1');
  assert.equal(apiClient.baseUrl, API_BASE_URL);
});

test('Admin API sends bearer token and the expected login route payload', async () => {
  const previousFetch = globalThis.fetch;
  const previousStorage = globalThis.localStorage;
  const values = new Map([['safarix_token', 'existing-admin-token']]);
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({ success: true, token: 'admin-session', user: { role: 'ADMIN' } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  try {
    const response = await apiClient.post('/auth/admin/login', { username: 'admin@example.test', password: 'mock-password' });
    assert.equal(response.user.role, 'ADMIN');
    assert.equal(request.url, 'http://127.0.0.1:5000/api/v1/auth/admin/login');
    assert.equal(request.options.headers.Authorization, 'Bearer existing-admin-token');
    assert.deepEqual(JSON.parse(request.options.body), { username: 'admin@example.test', password: 'mock-password' });
  } finally {
    globalThis.fetch = previousFetch;
    globalThis.localStorage = previousStorage;
  }
});
